package com.douglas565.scrcpywifi

import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.douglas565.scrcpywifi.core.AdbWifiController
import com.douglas565.scrcpywifi.core.CompanionPolicy
import com.douglas565.scrcpywifi.core.HeroState
import com.douglas565.scrcpywifi.databinding.ActivityMainBinding
import com.douglas565.scrcpywifi.prefs.CompanionPrefs
import com.douglas565.scrcpywifi.service.CompanionService

/** Tela única do app companheiro (esqueleto F1; UI completa e NsdManager na F2). */
class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var prefs: CompanionPrefs
    private lateinit var controller: AdbWifiController

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        prefs = CompanionPrefs(this)
        controller = AdbWifiController(this)

        binding.addressValue.text =
            getString(R.string.address_waiting)
        binding.copyCommandValue.text = AdbWifiController.copyCommand()

        binding.switchKeepOn.isChecked = prefs.keepEnabled
        binding.switchKeepOn.setOnCheckedChangeListener { _, checked ->
            prefs.keepEnabled = checked
            if (checked) {
                startCompanionService()
            }
        }

        binding.buttonCopyCommand.setOnClickListener {
            copyToClipboard(AdbWifiController.copyCommand())
        }
        binding.buttonOpenWireless.setOnClickListener { openSettings(ACTION_WIRELESS_DEBUGGING) }
        binding.buttonOpenDev.setOnClickListener { openSettings(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS) }
        binding.buttonBattery.setOnClickListener {
            openSettings(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        }

        renderHero()
    }

    override fun onResume() {
        super.onResume()
        renderHero()
    }

    private fun renderHero() {
        val hero = CompanionPolicy.resolveHero(
            keepEnabled = prefs.keepEnabled,
            permissionGranted = controller.isPermissionGranted(),
            wifiConnected = true, // F2: ConnectivityManager
            pairingActive = false, // F2: NsdManager
            consentCooldownUntil = prefs.consentCooldownUntil.takeIf { it > 0L },
            nowEpochSec = System.currentTimeMillis() / 1000,
        )
        val (titleRes, bodyRes) = when (hero) {
            HeroState.NO_PERMISSION -> R.string.hero_no_perm_title to R.string.hero_no_perm_body
            HeroState.NO_WIFI -> R.string.hero_no_wifi_title to R.string.hero_no_wifi_body
            HeroState.PAIRING -> R.string.hero_pairing_title to R.string.hero_pairing_body
            HeroState.CONSENT -> R.string.hero_consent_title to R.string.hero_consent_body
            HeroState.OFF -> R.string.hero_off_title to R.string.hero_off_body
            HeroState.ACTIVE -> R.string.hero_active_title to R.string.hero_active_body
        }
        binding.heroTitle.text = getString(titleRes)
        binding.heroBody.text = getString(bodyRes)
        binding.permissionCard.visibility =
            if (hero == HeroState.NO_PERMISSION) android.view.View.VISIBLE else android.view.View.GONE
    }

    private fun startCompanionService() {
        try {
            androidx.core.content.ContextCompat.startForegroundService(
                this,
                Intent(this, CompanionService::class.java),
            )
        } catch (e: Exception) {
            Toast.makeText(this, R.string.toast_write_failed, Toast.LENGTH_LONG).show()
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

    private fun copyToClipboard(text: String) {
        val clipboard = getSystemService(android.content.ClipboardManager::class.java)
        clipboard.setPrimaryClip(android.content.ClipData.newPlainText("adb", text))
        Toast.makeText(this, R.string.copied, Toast.LENGTH_SHORT).show()
    }

    companion object {
        private const val ACTION_WIRELESS_DEBUGGING = "android.settings.WIRELESS_DEBUGGING_SETTINGS"
    }
}
