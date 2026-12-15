package com.douglas565.scrcpywifi

import com.douglas565.scrcpywifi.core.AdbWifiController
import com.douglas565.scrcpywifi.core.CompanionPolicy
import com.douglas565.scrcpywifi.core.HeroState
import org.junit.Assert.assertEquals
import org.junit.Test

class AdbWifiControllerTest {

    @Test
    fun settingInvalidoOuAusenteViraZero() {
        assertEquals(0, AdbWifiController.parseSetting(-1))
        assertEquals(0, AdbWifiController.parseSetting(null))
        assertEquals(0, AdbWifiController.parseSetting(0))
        assertEquals(1, AdbWifiController.parseSetting(1))
        assertEquals(0, AdbWifiController.parseSetting(2))
    }

    @Test
    fun comandoDeCopiaExato() {
        assertEquals(
            "adb shell pm grant com.douglas565.scrcpywifi android.permission.WRITE_SECURE_SETTINGS",
            AdbWifiController.copyCommand(),
        )
    }

    @Test
    fun precedenciaDoHero() {
        // no_permission > no_wifi > pairing > consent > off > active
        assertEquals(
            HeroState.NO_PERMISSION,
            CompanionPolicy.resolveHero(
                keepEnabled = false, permissionGranted = false, wifiConnected = false,
                pairingActive = true, consentCooldownUntil = 2_000, nowEpochSec = 1_000,
            ),
        )
        assertEquals(
            HeroState.NO_WIFI,
            CompanionPolicy.resolveHero(
                keepEnabled = false, permissionGranted = true, wifiConnected = false,
                pairingActive = true, consentCooldownUntil = 2_000, nowEpochSec = 1_000,
            ),
        )
        assertEquals(
            HeroState.PAIRING,
            CompanionPolicy.resolveHero(
                keepEnabled = false, permissionGranted = true, wifiConnected = true,
                pairingActive = true, consentCooldownUntil = 2_000, nowEpochSec = 1_000,
            ),
        )
        assertEquals(
            HeroState.CONSENT,
            CompanionPolicy.resolveHero(
                keepEnabled = false, permissionGranted = true, wifiConnected = true,
                pairingActive = false, consentCooldownUntil = 2_000, nowEpochSec = 1_000,
            ),
        )
        assertEquals(
            HeroState.OFF,
            CompanionPolicy.resolveHero(
                keepEnabled = false, permissionGranted = true, wifiConnected = true,
                pairingActive = false, consentCooldownUntil = null, nowEpochSec = 1_000,
            ),
        )
        assertEquals(
            HeroState.ACTIVE,
            CompanionPolicy.resolveHero(
                keepEnabled = true, permissionGranted = true, wifiConnected = true,
                pairingActive = false, consentCooldownUntil = null, nowEpochSec = 1_000,
            ),
        )
    }
}
