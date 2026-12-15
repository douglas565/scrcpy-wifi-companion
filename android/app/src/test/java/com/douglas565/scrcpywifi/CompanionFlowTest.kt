package com.douglas565.scrcpywifi

import com.douglas565.scrcpywifi.core.CompanionFlow
import com.douglas565.scrcpywifi.core.CompanionPolicy
import com.douglas565.scrcpywifi.core.Action
import com.douglas565.scrcpywifi.core.FlowState
import com.douglas565.scrcpywifi.core.NotificationKind
import com.douglas565.scrcpywifi.core.WriteOutcome
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CompanionFlowTest {

    @Test
    fun constantesDoContrato() {
        assertEquals(2_500L, CompanionFlow.VERIFY_DELAY_MS)
        assertEquals(300L, CompanionFlow.CONSENT_COOLDOWN_SEC)
        assertEquals(60L, CompanionFlow.MIN_WRITE_INTERVAL_SEC)
        assertEquals(45_000L, CompanionFlow.TICK_MS)
        assertEquals(5_000L, CompanionFlow.NETWORK_DEBOUNCE_MS)
    }

    @Test
    fun elapsedSecondsTrataNuncaEscritoEFuturo() {
        assertEquals(Long.MAX_VALUE, CompanionFlow.elapsedSeconds(0L, 1_000L))
        assertEquals(Long.MAX_VALUE, CompanionFlow.elapsedSeconds(-5L, 1_000L))
        assertEquals(30L, CompanionFlow.elapsedSeconds(970L, 1_000L))
        assertEquals(0L, CompanionFlow.elapsedSeconds(1_100L, 1_000L))
    }

    @Test
    fun writeIniciadoGravaUltimoWriteECheck() {
        val next = CompanionFlow.onWriteStarted(FlowState(), 1_000L)
        assertEquals(1_000L, next.lastWriteEpochSec)
        assertEquals(1_000L, next.lastCheckEpochSec)
    }

    @Test
    fun releitura1SucessoLimpaCooldownEErro() {
        val pending = FlowState(
            lastWriteEpochSec = 1_000L,
            consentCooldownUntil = 2_000L,
            lastCheckEpochSec = 1_000L,
            lastError = "consent_required",
        )
        val (next, outcome) = CompanionFlow.onVerify(pending, afterValue = 1, nowEpochSec = 1_002L)
        assertEquals(WriteOutcome.SUCCESS, outcome)
        assertNull(next.consentCooldownUntil)
        assertNull(next.lastError)
        assertEquals(1_002L, next.lastCheckEpochSec)
    }

    @Test
    fun releitura0MarcaConsentimentoComCooldown300s() {
        val state = FlowState(lastWriteEpochSec = 1_000L)
        val (next, outcome) = CompanionFlow.onVerify(state, afterValue = 0, nowEpochSec = 1_003L)
        assertEquals(WriteOutcome.CONSENT_REQUIRED, outcome)
        assertEquals(1_303L, next.consentCooldownUntil)
        assertEquals(CompanionFlow.ERROR_CONSENT_REQUIRED, next.lastError)
        // -1/ausente também não é sucesso
        val (other, outcomeOther) = CompanionFlow.onVerify(state, afterValue = -1, nowEpochSec = 1_003L)
        assertEquals(WriteOutcome.CONSENT_REQUIRED, outcomeOther)
        assertTrue((other.consentCooldownUntil ?: 0L) > 1_003L)
    }

    @Test
    fun writeRecusadoRegistraErro() {
        val next = CompanionFlow.onWriteRejected(FlowState(), 500L, CompanionFlow.ERROR_PERMISSION_DENIED)
        assertEquals(500L, next.lastCheckEpochSec)
        assertEquals(CompanionFlow.ERROR_PERMISSION_DENIED, next.lastError)
        assertEquals(0L, next.lastWriteEpochSec)
    }

    @Test
    fun cooldownAtivoRespeitaLimite() {
        val state = FlowState(consentCooldownUntil = 1_300L)
        assertTrue(CompanionFlow.isCooldownActive(state, 1_000L))
        assertTrue(CompanionFlow.isCooldownActive(state, 1_299L))
        assertFalse(CompanionFlow.isCooldownActive(state, 1_300L))
        assertFalse(CompanionFlow.isCooldownActive(FlowState(), 1_000L))
    }

    @Test
    fun notificacaoAtivaWaitingOff() {
        assertEquals(NotificationKind.ACTIVE, CompanionFlow.notificationKind(1, false))
        assertEquals(NotificationKind.WAITING, CompanionFlow.notificationKind(0, true))
        assertEquals(NotificationKind.WAITING, CompanionFlow.notificationKind(1, true))
        assertEquals(NotificationKind.OFF, CompanionFlow.notificationKind(0, false))
    }

    @Test
    fun policyInputIntegraComDecide() {
        val now = 10_000L
        val ready = CompanionFlow.policyInput(
            state = FlowState(lastWriteEpochSec = 0L),
            keepEnabled = true,
            permissionGranted = true,
            wifiConnected = true,
            settingValue = 0,
            nowEpochSec = now,
        )
        assertEquals(Action.WRITE, CompanionPolicy.decide(ready))

        val cooling = CompanionFlow.policyInput(
            state = FlowState(consentCooldownUntil = now + 300L),
            keepEnabled = true,
            permissionGranted = true,
            wifiConnected = true,
            settingValue = 0,
            nowEpochSec = now,
        )
        assertEquals(Action.NOOP, CompanionPolicy.decide(cooling))

        val recent = CompanionFlow.policyInput(
            state = FlowState(lastWriteEpochSec = now - 10L),
            keepEnabled = true,
            permissionGranted = true,
            wifiConnected = true,
            settingValue = 0,
            nowEpochSec = now,
        )
        assertEquals(Action.WAIT, CompanionPolicy.decide(recent))
    }
}
