package com.douglas565.scrcpywifi.net

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import java.util.ArrayDeque

/**
 * Descobre `_adb-tls-connect._tcp` e `_adb-tls-pairing._tcp` via NsdManager, resolve
 * os serviços em fila (um por vez) e publica no WirelessDebugStore sob [sourceId].
 * Trata FAILURE_ALREADY_ACTIVE reiniciando a descoberta e sempre para ao [stop].
 */
class AdbNsdDiscovery(
    context: Context,
    private val sourceId: String,
    private val onError: (String) -> Unit = {},
) {
    private val appContext = context.applicationContext
    private val nsd: NsdManager? = appContext.getSystemService(NsdManager::class.java)
    private val handler = Handler(Looper.getMainLooper())
    private val lock = Any()
    private val queue = ArrayDeque<Pending>()
    private var resolving = false
    private var current: Pending? = null
    private val listeners = LinkedHashMap<String, NsdManager.DiscoveryListener>()
    private var active = false
    private var info = WirelessDebugInfo()

    private data class Pending(val kind: NsdKind, val service: NsdServiceInfo)

    private val resolveListener = object : NsdManager.ResolveListener {
        override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
            Log.w(TAG, "Falha ao resolver ${serviceInfo.serviceName}: $errorCode")
            finishResolve()
        }

        override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
            val pending = current
            val host = hostOf(serviceInfo)
            val port = serviceInfo.port
            if (pending != null && host != null && port in 1..65535 && active) {
                val now = System.currentTimeMillis()
                synchronized(lock) {
                    info = when (pending.kind) {
                        NsdKind.CONNECT -> info.withConnect(serviceInfo.serviceName, host, port, now)
                        NsdKind.PAIRING -> info.withPairing(serviceInfo.serviceName, host, port, now)
                        NsdKind.OTHER -> info
                    }
                    WirelessDebugStore.update(sourceId, info)
                }
            }
            finishResolve()
        }
    }

    fun start() {
        if (active) return
        if (nsd == null) {
            onError("nsd_unavailable")
            return
        }
        active = true
        synchronized(lock) {
            queue.clear()
            resolving = false
            current = null
            info = WirelessDebugInfo()
        }
        WirelessDebugStore.remove(sourceId)
        startType(NsdServiceTypes.CONNECT_TYPE, NsdKind.CONNECT)
        startType(NsdServiceTypes.PAIRING_TYPE, NsdKind.PAIRING)
    }

    private fun startType(type: String, kind: NsdKind) {
        val manager = nsd ?: return
        if (!active) return
        val listener = createListener(kind)
        listeners[type] = listener
        try {
            manager.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, listener)
        } catch (e: Exception) {
            Log.w(TAG, "Exceção ao iniciar descoberta $type: ${e.javaClass.simpleName}")
            onError("nsd_start_exception")
        }
    }

    private fun createListener(kind: NsdKind): NsdManager.DiscoveryListener =
        object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(regType: String) {
                Log.d(TAG, "Descoberta iniciada: $regType")
            }

            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                enqueue(Pending(kind, serviceInfo))
            }

            override fun onServiceLost(serviceInfo: NsdServiceInfo) {
                val now = System.currentTimeMillis()
                synchronized(lock) {
                    info = if (kind == NsdKind.CONNECT) {
                        info.withoutConnectIf(serviceInfo.serviceName, now)
                    } else {
                        info.withoutPairingIf(serviceInfo.serviceName, now)
                    }
                    if (active) WirelessDebugStore.update(sourceId, info)
                }
            }

            override fun onDiscoveryStopped(serviceType: String) {
                Log.d(TAG, "Descoberta parada: $serviceType")
            }

            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                Log.w(TAG, "Falha ao iniciar descoberta $serviceType: $errorCode")
                if (errorCode == NsdManager.FAILURE_ALREADY_ACTIVE) {
                    restartType(serviceType, kind)
                } else {
                    onError("nsd_start_$errorCode")
                }
            }

            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {
                Log.w(TAG, "Falha ao parar descoberta $serviceType: $errorCode")
            }
        }

    private fun restartType(type: String, kind: NsdKind) {
        val listener = listeners.remove(type)
        if (listener != null) runCatching { nsd?.stopServiceDiscovery(listener) }
        handler.postDelayed({ if (active) startType(type, kind) }, RESTART_DELAY_MS)
    }

    private fun enqueue(pending: Pending) {
        synchronized(lock) {
            if (queue.size >= MAX_QUEUE) return
            queue.addLast(pending)
        }
        processNext()
    }

    private fun processNext() {
        val manager = nsd ?: return
        val next: Pending
        synchronized(lock) {
            if (resolving || queue.isEmpty() || !active) return
            next = queue.removeFirst()
            resolving = true
            current = next
        }
        try {
            @Suppress("DEPRECATION")
            manager.resolveService(next.service, resolveListener)
        } catch (e: Exception) {
            Log.w(TAG, "Exceção ao resolver serviço: ${e.javaClass.simpleName}")
            finishResolve()
        }
    }

    private fun finishResolve() {
        synchronized(lock) {
            resolving = false
            current = null
        }
        processNext()
    }

    fun stop() {
        active = false
        handler.removeCallbacksAndMessages(null)
        val copy = listeners.values.toList()
        listeners.clear()
        for (listener in copy) runCatching { nsd?.stopServiceDiscovery(listener) }
        synchronized(lock) {
            queue.clear()
            resolving = false
            current = null
            info = WirelessDebugInfo()
        }
        WirelessDebugStore.remove(sourceId)
    }

    @Suppress("DEPRECATION")
    private fun hostOf(serviceInfo: NsdServiceInfo): String? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val address = serviceInfo.hostAddresses.firstOrNull()?.hostAddress
            if (!address.isNullOrBlank()) return address
        }
        val legacyHost = serviceInfo.host
        if (legacyHost != null) {
            val address = legacyHost.hostAddress
            if (!address.isNullOrBlank()) return address
            val hostname = legacyHost.hostName
            if (!hostname.isNullOrBlank()) return hostname
        }
        return null
    }

    companion object {
        private const val TAG = "ScrcpyWifiNsd"
        private const val RESTART_DELAY_MS = 750L
        private const val MAX_QUEUE = 32
    }
}
