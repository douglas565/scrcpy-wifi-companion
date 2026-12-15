package com.douglas565.scrcpywifi.core

/** Resultado da releitura do setting 2,5 s após o WRITE (SPEC §5.4). */
enum class WriteOutcome { SUCCESS, CONSENT_REQUIRED }

/** Estado da notificação persistente do serviço. */
enum class NotificationKind { ACTIVE, WAITING, OFF }

/** Estado persistido relevante para o fluxo do serviço. */
data class FlowState(
    val lastWriteEpochSec: Long = 0L,
    val consentCooldownUntil: Long? = null,
    val lastCheckEpochSec: Long = 0L,
    val lastError: String? = null,
)

/**
 * Regras puras do fluxo do CompanionService (SPEC §5.4): tempos, cooldown 300 s,
 * releitura após 2,5 s, classificação da notificação. Sem dependências Android.
 */
object CompanionFlow {
    const val VERIFY_DELAY_MS = 2_500L
    const val CONSENT_COOLDOWN_SEC = 300L
    const val MIN_WRITE_INTERVAL_SEC = 60L
    const val TICK_MS = 45_000L
    const val NETWORK_DEBOUNCE_MS = 5_000L

    const val ERROR_CONSENT_REQUIRED = "consent_required"
    const val ERROR_PERMISSION_DENIED = "permission_denied"
    const val ERROR_WRITE_FAILED = "write_failed"

    /** Segundos desde o último WRITE; 0/ausente = nunca escreveu (elegível). */
    @JvmStatic
    fun elapsedSeconds(lastWriteEpochSec: Long, nowEpochSec: Long): Long =
        if (lastWriteEpochSec <= 0L) {
            Long.MAX_VALUE
        } else {
            (nowEpochSec - lastWriteEpochSec).coerceAtLeast(0L)
        }

    @JvmStatic
    fun consentCooldownUntil(nowEpochSec: Long): Long = nowEpochSec + CONSENT_COOLDOWN_SEC

    @JvmStatic
    fun isCooldownActive(state: FlowState, nowEpochSec: Long): Boolean {
        val until = state.consentCooldownUntil ?: return false
        return nowEpochSec < until
    }

    @JvmStatic
    fun onWriteStarted(state: FlowState, nowEpochSec: Long): FlowState =
        state.copy(lastWriteEpochSec = nowEpochSec, lastCheckEpochSec = nowEpochSec)

    @JvmStatic
    fun onWriteRejected(state: FlowState, nowEpochSec: Long, error: String): FlowState =
        state.copy(lastCheckEpochSec = nowEpochSec, lastError = error)

    /** Releitura após 2,5 s: 1 = sucesso (limpa cooldown/erro); 0 = consentimento pendente. */
    @JvmStatic
    fun onVerify(state: FlowState, afterValue: Int, nowEpochSec: Long): Pair<FlowState, WriteOutcome> {
        val outcome = if (afterValue == 1) WriteOutcome.SUCCESS else WriteOutcome.CONSENT_REQUIRED
        val next = if (outcome == WriteOutcome.SUCCESS) {
            state.copy(
                lastCheckEpochSec = nowEpochSec,
                consentCooldownUntil = null,
                lastError = null,
            )
        } else {
            state.copy(
                lastCheckEpochSec = nowEpochSec,
                consentCooldownUntil = consentCooldownUntil(nowEpochSec),
                lastError = ERROR_CONSENT_REQUIRED,
            )
        }
        return next to outcome
    }

    @JvmStatic
    fun onChecked(state: FlowState, nowEpochSec: Long): FlowState =
        state.copy(lastCheckEpochSec = nowEpochSec)

    /** Cooldown ativo tem precedência: notificação orienta o consentimento. */
    @JvmStatic
    fun notificationKind(settingValue: Int, cooldownActive: Boolean): NotificationKind = when {
        cooldownActive -> NotificationKind.WAITING
        settingValue == 1 -> NotificationKind.ACTIVE
        else -> NotificationKind.OFF
    }

    @JvmStatic
    fun policyInput(
        state: FlowState,
        keepEnabled: Boolean,
        permissionGranted: Boolean,
        wifiConnected: Boolean,
        settingValue: Int,
        nowEpochSec: Long,
    ): PolicyInput = PolicyInput(
        keepEnabled = keepEnabled,
        permissionGranted = permissionGranted,
        wifiConnected = wifiConnected,
        settingValue = settingValue,
        secondsSinceLastWrite = elapsedSeconds(state.lastWriteEpochSec, nowEpochSec),
        consentCooldownUntil = state.consentCooldownUntil,
        nowEpochSec = nowEpochSec,
    )
}
