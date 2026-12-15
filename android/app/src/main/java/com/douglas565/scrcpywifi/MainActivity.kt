package com.douglas565.scrcpywifi

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.douglas565.scrcpywifi.core.AdbWifiController
import com.douglas565.scrcpywifi.core.CompanionFlow
import com.douglas565.scrcpywifi.core.CompanionPolicy
import com.douglas565.scrcpywifi.core.CompanionSignal
import com.douglas565.scrcpywifi.core.CompanionSignals
import com.douglas565.scrcpywifi.core.HeroState
import com.douglas565.scrcpywifi.databinding.ActivityMainBinding
import com.douglas565.scrcpywifi.net.AdbNsdDiscovery
import com.douglas565.scrcpywifi.net.NetworkMonitor
import com.douglas565.scrcpywifi.net.WirelessDebugInfo
import com.douglas565.scrcpywifi.net.WirelessDebugStore
import com.douglas565.scrcpywifi.prefs.CompanionPrefs
import com.douglas565.scrcpywifi.service.CompanionService
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Tela única do app companheiro (SPEC §5.3). */
class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var prefs: CompanionPrefs
    private lateinit var controller: AdbWifiController
    private var discovery: AdbNsdDiscovery? = null
    private val handler = Handler(Looper.getMainLooper())
    private var detailsExpanded = false
    private var updatingSwitch = false
    private var lastHero: HeroState? = null

    private val refreshRunnable = object : Runnable {
        override fun run() {
            render()
            handler.postDelayed(this, RENDER_INTERVAL_MS)
        }
    }

    private val storeListener: (WirelessDebugInfo) -> Unit = {
        runOnUiThread { if (!isFinishing && !isDestroyed) renderAddress() }
    }

    private val signalListener: (CompanionSignal) -> Unit = { signal ->
        runOnUiThread {
            val text = when (signal) {
                CompanionSignal.PERMISSION_DENIED -> R.string.toast_permission_denied
                CompanionSignal.WRITE_FAILED -> R.string.toast_write_failed
                CompanionSignal.CONSENT_REQUIRED -> R.string.toast_write_failed
            }
            Toast.makeText(this, text, Toast.LENGTH_LONG).show()
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { startCompanionService() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        prefs = CompanionPrefs(this)
        controller = AdbWifiController(this)
        detailsExpanded = savedInstanceState?.getBoolean(KEY_DETAILS, false) ?: false

        binding.toolbar.inflateMenu(R.menu.menu_main)
        binding.toolbar.setOnMenuItemClickListener { item ->
            if (item.itemId == R.id.action_about) {
                showAbout()
                true
            } else {
                false
            }
        }

        binding.copyCommandValue.text = AdbWifiController.copyCommand()
        binding.buttonCopyCommand.setOnClickListener {
            copyToClipboard(AdbWifiController.copyCommand())
        }
        binding.buttonCopyAddress.setOnClickListener {
            WirelessDebugStore.current.connectEndpoint()?.let { copyToClipboard(it) }
        }
        binding.buttonCopyPairing.setOnClickListener {
            WirelessDebugStore.current.pairingEndpoint()?.let { copyToClipboard(it) }
        }

        binding.switchKeepOn.setOnCheckedChangeListener { _, checked ->
            if (updatingSwitch) return@setOnCheckedChangeListener
            onKeepSwitchChanged(checked)
        }
        binding.buttonStop.setOnClickListener { stopCompanion() }

        binding.buttonOpenWireless.setOnClickListener { openWirelessDebugging() }
        binding.heroButtonOpenWireless.setOnClickListener { openWirelessDebugging() }
        binding.heroButtonRetry.setOnClickListener { onTryAgain() }
        binding.buttonOpenWifi.setOnClickListener { openSettings(Settings.ACTION_WIFI_SETTINGS) }
        binding.buttonOpenDev.setOnClickListener {
            openSettings(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)
        }
        binding.buttonBattery.setOnClickListener {
            Toast.makeText(this, R.string.battery_tip, Toast.LENGTH_LONG).show()
            openSettings(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        }
        binding.detailsHeader.setOnClickListener {
            detailsExpanded = !detailsExpanded
            renderDetails()
        }
        binding.buttonTryAgain.setOnClickListener { onTryAgain() }

        render()
    }

    override fun onStart() {
        super.onStart()
        WirelessDebugStore.addListener(storeListener)
        CompanionSignals.addListener(signalListener)
        discovery = AdbNsdDiscovery(this, SOURCE_ACTIVITY).also { it.start() }
        handler.post(refreshRunnable)
    }

    override fun onResume() {
        super.onResume()
        render()
    }

    override fun onStop() {
        handler.removeCallbacks(refreshRunnable)
        CompanionSignals.removeListener(signalListener)
        WirelessDebugStore.removeListener(storeListener)
        discovery?.stop()
        discovery = null
        super.onStop()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean(KEY_DETAILS, detailsExpanded)
    }

    private fun onKeepSwitchChanged(checked: Boolean) {
        if (prefs.keepEnabled == checked) return
        prefs.keepEnabled = checked
        if (!checked) {
            stopCompanion()
            return
        }
        if (!controller.isPermissionGranted()) {
            prefs.keepEnabled = false
            Toast.makeText(this, R.string.toast_permission_denied, Toast.LENGTH_LONG).show()
            render()
            return
        }
        if (needsNotificationPermission() && !prefs.notificationPermissionAsked) {
            prefs.notificationPermissionAsked = true
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            startCompanionService()
        }
        render()
    }

    private fun render() {
        val permissionGranted = controller.isPermissionGranted()
        val now = System.currentTimeMillis() / 1000L
        val info = WirelessDebugStore.current
        val hero = CompanionPolicy.resolveHero(
            keepEnabled = prefs.keepEnabled,
            permissionGranted = permissionGranted,
            wifiConnected = NetworkMonitor.isWifiConnected(this),
            pairingActive = info.pairingEndpoint() != null,
            consentCooldownUntil = prefs.consentCooldownUntil.takeIf { it > now },
            nowEpochSec = now,
        )

        updatingSwitch = true
        binding.switchKeepOn.isChecked = prefs.keepEnabled
        updatingSwitch = false
        binding.switchKeepOn.isEnabled = permissionGranted
        binding.switchKeepOn.alpha = if (permissionGranted) 1f else 0.5f
        binding.buttonStop.visibility = if (prefs.keepEnabled) View.VISIBLE else View.GONE
        binding.buttonTryAgain.isEnabled = prefs.keepEnabled
        binding.permissionCard.visibility = if (permissionGranted) View.GONE else View.VISIBLE

        renderHero(hero)
        renderAddress(info)
        renderDetails()
    }

    private fun renderHero(hero: HeroState) {
        val (titleRes, bodyRes) = when (hero) {
            HeroState.NO_PERMISSION -> R.string.hero_no_perm_title to R.string.hero_no_perm_body
            HeroState.NO_WIFI -> R.string.hero_no_wifi_title to R.string.hero_no_wifi_body
            HeroState.PAIRING -> R.string.hero_pairing_title to R.string.hero_pairing_body
            HeroState.CONSENT -> R.string.hero_consent_title to R.string.hero_consent_body
            HeroState.OFF -> R.string.hero_off_title to R.string.hero_off_body
            HeroState.ACTIVE -> R.string.hero_active_title to R.string.hero_active_body
        }
        val bgRes: Int
        val tintRes: Int
        val iconRes: Int
        when (hero) {
            HeroState.ACTIVE -> {
                bgRes = R.color.success_soft
                tintRes = R.color.success
                iconRes = R.drawable.ic_hero_check
            }
            HeroState.PAIRING -> {
                bgRes = R.color.info_soft
                tintRes = R.color.info
                iconRes = R.drawable.ic_hero_pairing
            }
            HeroState.NO_PERMISSION, HeroState.NO_WIFI, HeroState.CONSENT -> {
                bgRes = R.color.warning_soft
                tintRes = R.color.warning
                iconRes = R.drawable.ic_hero_warning
            }
            HeroState.OFF -> {
                bgRes = R.color.surface_muted
                tintRes = R.color.text_muted
                iconRes = R.drawable.ic_hero_off
            }
        }
        binding.heroCard.setCardBackgroundColor(ContextCompat.getColor(this, bgRes))
        binding.heroIcon.setImageResource(iconRes)
        binding.heroIcon.imageTintList = ColorStateList.valueOf(ContextCompat.getColor(this, tintRes))
        binding.heroTitle.text = getString(titleRes)
        binding.heroBody.text = getString(bodyRes)
        binding.heroActions.visibility = if (hero == HeroState.CONSENT) View.VISIBLE else View.GONE
        binding.buttonOpenWifi.visibility = if (hero == HeroState.NO_WIFI) View.VISIBLE else View.GONE
        if (lastHero != hero) {
            binding.heroCard.announceForAccessibility("${getString(titleRes)}. ${getString(bodyRes)}")
            lastHero = hero
        }
    }

    private fun renderAddress(info: WirelessDebugInfo = WirelessDebugStore.current) {
        val connect = info.connectEndpoint()
        binding.addressValue.text = connect ?: getString(R.string.address_waiting)
        binding.buttonCopyAddress.isEnabled = connect != null
        binding.buttonCopyAddress.alpha = if (connect != null) 1f else 0.4f
        val pairing = info.pairingEndpoint()
        binding.pairingGroup.visibility = if (pairing != null) View.VISIBLE else View.GONE
        binding.pairingAddressValue.text = pairing ?: ""
    }

    private fun renderDetails() {
        binding.detailsHeader.text =
            getString(R.string.section_details) + if (detailsExpanded) " ▾" else " ▸"
        binding.detailsContent.visibility = if (detailsExpanded) View.VISIBLE else View.GONE
        val lines = mutableListOf<String>()
        val lastCheck = prefs.lastCheckEpochSec
        if (lastCheck > 0L) {
            lines += getString(R.string.detail_last_check, formatTime(lastCheck))
        } else {
            lines += getString(R.string.detail_never_checked)
        }
        prefs.lastError?.let { code ->
            val message = when (code) {
                CompanionFlow.ERROR_PERMISSION_DENIED -> getString(R.string.toast_permission_denied)
                else -> getString(R.string.toast_write_failed)
            }
            lines += getString(R.string.detail_last_error, message)
        }
        binding.detailsValue.text = lines.joinToString("\n")
    }

    private fun formatTime(epochSec: Long): String =
        DateTimeFormatter.ofPattern("HH:mm")
            .format(Instant.ofEpochSecond(epochSec).atZone(ZoneId.systemDefault()))

    private fun onTryAgain() {
        if (!controller.isPermissionGranted()) {
            Toast.makeText(this, R.string.toast_permission_denied, Toast.LENGTH_LONG).show()
            render()
            return
        }
        if (!prefs.keepEnabled) {
            updatingSwitch = true
            binding.switchKeepOn.isChecked = true
            updatingSwitch = false
            prefs.keepEnabled = true
            startCompanionService()
            render()
            return
        }
        prefs.consentCooldownUntil = 0
        prefs.lastWriteEpochSec = 0
        try {
            ContextCompat.startForegroundService(
                this,
                Intent(this, CompanionService::class.java).setAction(CompanionService.ACTION_RETRY),
            )
        } catch (e: Exception) {
            Toast.makeText(this, R.string.toast_write_failed, Toast.LENGTH_LONG).show()
        }
        render()
    }

    private fun startCompanionService() {
        try {
            ContextCompat.startForegroundService(this, Intent(this, CompanionService::class.java))
        } catch (e: Exception) {
            Toast.makeText(this, R.string.toast_write_failed, Toast.LENGTH_LONG).show()
        }
        render()
    }

    private fun stopCompanion() {
        prefs.keepEnabled = false
        prefs.consentCooldownUntil = 0
        if (CompanionService.isRunning) {
            try {
                startService(Intent(this, CompanionService::class.java).setAction(CompanionService.ACTION_STOP))
            } catch (e: Exception) {
                stopService(Intent(this, CompanionService::class.java))
            }
        } else {
            stopService(Intent(this, CompanionService::class.java))
        }
        render()
    }

    private fun needsNotificationPermission(): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED

    private fun openWirelessDebugging() {
        val candidates = listOf(
            Intent(ACTION_WIRELESS_DEBUGGING_SETTINGS),
            Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS),
            Intent(Settings.ACTION_SETTINGS),
        )
        for (intent in candidates) {
            try {
                startActivity(intent)
                return
            } catch (ignored: Exception) {
                // tenta o próximo
            }
        }
    }

    private fun openSettings(action: String) {
        try {
            startActivity(Intent(action))
        } catch (e: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_SETTINGS))
            } catch (ignored: Exception) {
                // sem tela de ajustes disponível
            }
        }
    }

    private fun showAbout() {
        val version = runCatching {
            packageManager.getPackageInfo(packageName, 0).versionName ?: VERSION_FALLBACK
        }.getOrDefault(VERSION_FALLBACK)
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.menu_about)
            .setMessage(getString(R.string.about_message, version))
            .setPositiveButton(android.R.string.ok, null)
            .show()
    }

    private fun copyToClipboard(text: String) {
        val clipboard = getSystemService(ClipboardManager::class.java)
        clipboard.setPrimaryClip(ClipData.newPlainText("adb", text))
        Toast.makeText(this, R.string.copied, Toast.LENGTH_SHORT).show()
    }

    companion object {
        private const val ACTION_WIRELESS_DEBUGGING_SETTINGS = "android.settings.WIRELESS_DEBUGGING_SETTINGS"
        private const val SOURCE_ACTIVITY = "activity"
        private const val RENDER_INTERVAL_MS = 2_000L
        private const val KEY_DETAILS = "details_expanded"
        private const val VERSION_FALLBACK = "0.1.0"
    }
}
