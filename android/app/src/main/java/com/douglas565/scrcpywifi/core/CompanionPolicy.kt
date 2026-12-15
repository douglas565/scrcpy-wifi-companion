package com.douglas565.scrcpywifi.core

/** Ação decidida pela política pura do app companheiro (SPEC §5.4). */
enum class Action { WRITE, WAIT, NOOP }

data class PolicyInput(
    val keepEnabled: Boolean,
    val permissionGranted: Boolean,
    val wifiConnected: Boolean,
    val settingValue: Int,
    val secondsSinceLastWrite: Long,
    val consentCooldownUntil: Long?,
    val nowEpochSec: Long,
)

/** Estados visuais do hero (SPEC §5.3). Precedência: no_permission > no_wifi > pairing > consent > off > active. */
enum class HeroState { ACTIVE, OFF, NO_PERMISSION, NO_WIFI, CONSENT, PAIRING }

object CompanionPolicy {
    /** Regras na ordem da SPEC §5.4. */
    @JvmStatic
    fun decide(input: PolicyInput): Action {
        if (!input.keepEnabled || !input.permissionGranted || !input.wifiConnected) return Action.NOOP
        if (input.settingValue == 1) return Action.NOOP
        if (input.consentCooldownUntil != null && input.nowEpochSec < input.consentCooldownUntil) return Action.NOOP
        if (input.secondsSinceLastWrite < 60) return Action.WAIT
        return Action.WRITE
    }

    @JvmStatic
    fun resolveHero(
        keepEnabled: Boolean,
        permissionGranted: Boolean,
        wifiConnected: Boolean,
        pairingActive: Boolean,
        consentCooldownUntil: Long?,
        nowEpochSec: Long,
    ): HeroState {
        if (!permissionGranted) return HeroState.NO_PERMISSION
        if (!wifiConnected) return HeroState.NO_WIFI
        if (pairingActive) return HeroState.PAIRING
        if (consentCooldownUntil != null && nowEpochSec < consentCooldownUntil) return HeroState.CONSENT
        if (!keepEnabled) return HeroState.OFF
        return HeroState.ACTIVE
    }
}
