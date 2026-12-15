package com.douglas565.scrcpywifi.prefs

import android.content.Context

/** Preferências do app companheiro (sem segredos). */
class CompanionPrefs(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("companion_prefs", Context.MODE_PRIVATE)

    var keepEnabled: Boolean
        get() = prefs.getBoolean(KEY_KEEP_ENABLED, false)
        set(value) = prefs.edit().putBoolean(KEY_KEEP_ENABLED, value).apply()

    var lastWriteEpochSec: Long
        get() = prefs.getLong(KEY_LAST_WRITE, 0L)
        set(value) = prefs.edit().putLong(KEY_LAST_WRITE, value).apply()

    var consentCooldownUntil: Long
        get() = prefs.getLong(KEY_CONSENT_COOLDOWN, 0L)
        set(value) = prefs.edit().putLong(KEY_CONSENT_COOLDOWN, value).apply()

    var lastCheckEpochSec: Long
        get() = prefs.getLong(KEY_LAST_CHECK, 0L)
        set(value) = prefs.edit().putLong(KEY_LAST_CHECK, value).apply()

    var lastError: String?
        get() = prefs.getString(KEY_LAST_ERROR, null)
        set(value) = prefs.edit().putString(KEY_LAST_ERROR, value).apply()

    var notificationPermissionAsked: Boolean
        get() = prefs.getBoolean(KEY_NOTIF_ASKED, false)
        set(value) = prefs.edit().putBoolean(KEY_NOTIF_ASKED, value).apply()

    companion object {
        private const val KEY_KEEP_ENABLED = "keep_enabled"
        private const val KEY_LAST_WRITE = "last_write_epoch_sec"
        private const val KEY_CONSENT_COOLDOWN = "consent_cooldown_until"
        private const val KEY_LAST_CHECK = "last_check_epoch_sec"
        private const val KEY_LAST_ERROR = "last_error"
        private const val KEY_NOTIF_ASKED = "notification_permission_asked"
    }
}
