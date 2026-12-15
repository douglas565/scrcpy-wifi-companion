package com.douglas565.scrcpywifi

import com.douglas565.scrcpywifi.core.Action
import com.douglas565.scrcpywifi.core.CompanionPolicy
import com.douglas565.scrcpywifi.core.PolicyInput
import org.junit.Assert.assertEquals
import org.junit.Test

class CompanionPolicyTest {

    private fun base(
        keepEnabled: Boolean = true,
        permissionGranted: Boolean = true,
        wifiConnected: Boolean = true,
        settingValue: Int = 0,
        secondsSinceLastWrite: Long = 61,
        consentCooldownUntil: Long? = null,
        nowEpochSec: Long = 1_000,
    ) = PolicyInput(
        keepEnabled = keepEnabled,
        permissionGranted = permissionGranted,
        wifiConnected = wifiConnected,
        settingValue = settingValue,
        secondsSinceLastWrite = secondsSinceLastWrite,
        consentCooldownUntil = consentCooldownUntil,
        nowEpochSec = nowEpochSec,
    )

    @Test
    fun semPermissaoNoop() {
        assertEquals(Action.NOOP, CompanionPolicy.decide(base(permissionGranted = false)))
    }

    @Test
    fun semWifiNoop() {
        assertEquals(Action.NOOP, CompanionPolicy.decide(base(wifiConnected = false)))
    }

    @Test
    fun settingJaLigadoNoop() {
        assertEquals(Action.NOOP, CompanionPolicy.decide(base(settingValue = 1)))
    }

    @Test
    fun cooldownDeConsentimentoAtivoNoop() {
        assertEquals(Action.NOOP, CompanionPolicy.decide(base(consentCooldownUntil = 1_300, nowEpochSec = 1_000)))
    }

    @Test
    fun ultimoWriteMenorQue60sWait() {
        assertEquals(Action.WAIT, CompanionPolicy.decide(base(secondsSinceLastWrite = 59)))
        assertEquals(Action.WAIT, CompanionPolicy.decide(base(secondsSinceLastWrite = 0)))
    }

    @Test
    fun condicoesOkWrite() {
        assertEquals(Action.WRITE, CompanionPolicy.decide(base()))
        assertEquals(Action.WRITE, CompanionPolicy.decide(base(secondsSinceLastWrite = 60)))
    }

    @Test
    fun keepEnabledFalseNoop() {
        assertEquals(Action.NOOP, CompanionPolicy.decide(base(keepEnabled = false)))
    }

    @Test
    fun cooldownExpiradoPermiteWrite() {
        assertEquals(Action.WRITE, CompanionPolicy.decide(base(consentCooldownUntil = 1_000, nowEpochSec = 1_000)))
    }
}
