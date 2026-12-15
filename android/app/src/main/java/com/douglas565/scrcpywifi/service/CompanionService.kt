package com.douglas565.scrcpywifi.service

import android.app.Service
import android.content.Intent
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import com.douglas565.scrcpywifi.R
import com.douglas565.scrcpywifi.core.Action
import com.douglas565.scrcpywifi.core.AdbWifiController
import com.douglas565.scrcpywifi.core.CompanionFlow
import com.douglas565.scrcpywifi.core.CompanionPolicy
import com.douglas565.scrcpywifi.core.CompanionSignal
import com.douglas565.scrcpywifi.core.CompanionSignals
import com.douglas565.scrcpywifi.core.FlowState
import com.douglas565.scrcpywifi.core.NotificationKind
import com.douglas565.scrcpywifi.net.AdbNsdDiscovery
import com.douglas565.scrcpywifi.net.NetworkMonitor
import com.douglas565.scrcpywifi.net.WirelessDebugInfo
import com.douglas565.scrcpywifi.net.WirelessDebugStore
import com.douglas565.scrcpywifi.prefs.CompanionPrefs

/**
 * Foreground service do app companheiro (SPEC §5.4):
 * avalia a política no onCreate/start, em mudanças de Wi-Fi (debounce 5 s), tick de 45 s
 * e ação do usuário; após WRITE relê o setting em 2,5 s e trata consentimento (cooldown 300 s).
 */
class CompanionService : Service() {

    private lateinit var prefs: CompanionPrefs
    private lateinit var controller: AdbWifiController
    private lateinit var notifier: CompanionNotifier
    private lateinit var networkMonitor: NetworkMonitor
    private var discovery: AdbNsdDiscovery? = null
    private val handler = Handler(Looper.getMainLooper())
    private var verifyRunnable: Runnable? = null

    private val tickRunnable = object : Runnable {
        override fun run() {
            if (NetworkMonitor.isWifiConnected(this@CompanionService)) evaluate("tick")
            handler.postDelayed(this, CompanionFlow.TICK_MS)
        }
    }

    private val storeListener: (WirelessDebugInfo) -> Unit = {
        handler.post { if (isRunning) refreshNotification() }
    }

    override fun onCreate() {
        super.onCreate()
        prefs = CompanionPrefs(this)
        controller = AdbWifiController(this)
        notifier = CompanionNotifier(this).also { it.ensureChannel() }
        startForeground(NOTIF_ID, notifier.build(getString(R.string.notif_off), showRetry = false))
        networkMonitor = NetworkMonitor(
            appContext = this,
            debounceMs = CompanionFlow.NETWORK_DEBOUNCE_MS,
            onChanged = { handler.post { evaluate("network") } },
        )
        networkMonitor.start()
        WirelessDebugStore.addListener(storeListener)
        discovery = AdbNsdDiscovery(this, SOURCE_SERVICE).also { it.start() }
        isRunning = true
        handler.postDelayed(tickRunnable, CompanionFlow.TICK_MS)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                cancelVerify()
                prefs.keepEnabled = false
                prefs.consentCooldownUntil = 0
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_RETRY -> {
                prefs.consentCooldownUntil = 0
                prefs.lastWriteEpochSec = 0
                evaluate("retry")
                return START_STICKY
            }
            else -> evaluate("start")
        }
        return START_STICKY
    }

    override fun onDestroy() {
        isRunning = false
        handler.removeCallbacksAndMessages(null)
        verifyRunnable = null
        networkMonitor.stop()
        discovery?.stop()
        discovery = null
        WirelessDebugStore.removeListener(storeListener)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun nowSec(): Long = System.currentTimeMillis() / 1000L

    private fun flowState(): FlowState = FlowState(
        lastWriteEpochSec = prefs.lastWriteEpochSec,
        consentCooldownUntil = prefs.consentCooldownUntil.takeIf { it > 0L },
        lastCheckEpochSec = prefs.lastCheckEpochSec,
        lastError = prefs.lastError,
    )

    private fun evaluate(reason: String) {
        val now = nowSec()
        prefs.lastCheckEpochSec = now
        if (!prefs.keepEnabled) {
            refreshNotification()
            return
        }
        val setting = controller.readWirelessEnabled()
        val input = CompanionFlow.policyInput(
            state = flowState(),
            keepEnabled = prefs.keepEnabled,
            permissionGranted = controller.isPermissionGranted(),
            wifiConnected = networkMonitor.isWifiConnected(),
            settingValue = setting,
            nowEpochSec = now,
        )
        val action = CompanionPolicy.decide(input)
        when (action) {
            Action.WRITE -> performWrite(now)
            Action.WAIT, Action.NOOP -> refreshNotification()
        }
        Log.d(TAG, "Avaliação ($reason): setting=$setting ação=$action")
    }

    private fun performWrite(now: Long) {
        prefs.lastWriteEpochSec = now
        prefs.lastCheckEpochSec = now
        val result = controller.enableWireless()
        if (result.isFailure) {
            val denied = !controller.isPermissionGranted()
            prefs.lastError = if (denied) CompanionFlow.ERROR_PERMISSION_DENIED else CompanionFlow.ERROR_WRITE_FAILED
            CompanionSignals.emit(if (denied) CompanionSignal.PERMISSION_DENIED else CompanionSignal.WRITE_FAILED)
            refreshNotification()
            return
        }
        cancelVerify()
        val verify = Runnable {
            verifyRunnable = null
            val after = controller.readWirelessEnabled()
            val checkedAt = nowSec()
            prefs.lastCheckEpochSec = checkedAt
            if (after == 1) {
                prefs.consentCooldownUntil = 0
                prefs.lastError = null
            } else {
                prefs.consentCooldownUntil = CompanionFlow.consentCooldownUntil(checkedAt)
                prefs.lastError = CompanionFlow.ERROR_CONSENT_REQUIRED
                CompanionSignals.emit(CompanionSignal.CONSENT_REQUIRED)
            }
            refreshNotification()
        }
        verifyRunnable = verify
        handler.postDelayed(verify, CompanionFlow.VERIFY_DELAY_MS)
        refreshNotification()
    }

    private fun cancelVerify() {
        verifyRunnable?.let { handler.removeCallbacks(it) }
        verifyRunnable = null
    }

    private fun refreshNotification() {
        if (!isRunning) return
        val setting = controller.readWirelessEnabled()
        val now = nowSec()
        val cooldownActive = prefs.consentCooldownUntil > now
        val kind = CompanionFlow.notificationKind(setting, cooldownActive)
        val text = when (kind) {
            NotificationKind.ACTIVE -> getString(
                R.string.notif_active,
                WirelessDebugStore.current.connectEndpoint() ?: getString(R.string.address_waiting),
            )
            NotificationKind.WAITING -> getString(R.string.notif_waiting)
            NotificationKind.OFF -> getString(R.string.notif_off)
        }
        notifier.notify(text, showRetry = kind != NotificationKind.ACTIVE)
    }

    companion object {
        const val CHANNEL_ID = "companion_status"
        const val NOTIF_ID = 1001
        const val ACTION_STOP = "com.douglas565.scrcpywifi.action.STOP"
        const val ACTION_RETRY = "com.douglas565.scrcpywifi.action.RETRY"
        const val SOURCE_SERVICE = "service"
        private const val TAG = "ScrcpyWifiService"

        @Volatile
        var isRunning: Boolean = false
            private set
    }
}
