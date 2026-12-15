package com.douglas565.scrcpywifi.net

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper

/** Observa o Wi-Fi com debounce (5 s por padrão) para o serviço. */
class NetworkMonitor(
    private val appContext: Context,
    private val debounceMs: Long = 5_000L,
    private val onChanged: (Boolean) -> Unit = {},
) {
    private val connectivity: ConnectivityManager? =
        appContext.applicationContext.getSystemService(ConnectivityManager::class.java)
    private val handler = Handler(Looper.getMainLooper())
    private var pending: Runnable? = null
    private var registered = false

    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) = schedule()
        override fun onLost(network: Network) = schedule()
        override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) = schedule()
    }

    fun isWifiConnected(): Boolean = isWifiConnected(appContext)

    fun start() {
        val cm = connectivity ?: return
        if (registered) return
        runCatching {
            cm.registerDefaultNetworkCallback(callback)
            registered = true
        }
    }

    fun stop() {
        pending?.let { handler.removeCallbacks(it) }
        pending = null
        if (registered) {
            runCatching { connectivity?.unregisterNetworkCallback(callback) }
            registered = false
        }
    }

    private fun schedule() {
        pending?.let { handler.removeCallbacks(it) }
        val runnable = Runnable {
            pending = null
            onChanged(isWifiConnected())
        }
        pending = runnable
        handler.postDelayed(runnable, debounceMs)
    }

    companion object {
        @JvmStatic
        @Suppress("DEPRECATION")
        fun isWifiConnected(context: Context): Boolean {
            val cm = context.applicationContext.getSystemService(ConnectivityManager::class.java) ?: return false
            return runCatching {
                cm.allNetworks.any { network ->
                    cm.getNetworkCapabilities(network)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
                }
            }.getOrDefault(false)
        }
    }
}
