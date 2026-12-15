package com.douglas565.scrcpywifi.core

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Settings

/**
 * Acesso ao interruptor `adb_wifi_enabled` (esqueleto F1; fluxo completo na F2).
 * Nunca escreve nenhuma outra chave e nunca lança para fora nos métodos de leitura.
 */
class AdbWifiController(private val context: Context) {

    fun isPermissionGranted(): Boolean =
        context.checkSelfPermission(Manifest.permission.WRITE_SECURE_SETTINGS) == PackageManager.PERMISSION_GRANTED

    fun readWirelessEnabled(): Int = parseSetting(
        runCatching { Settings.Global.getInt(context.contentResolver, KEY_ADB_WIFI_ENABLED) }.getOrNull(),
    )

    /** Grava somente `adb_wifi_enabled = 1`. Retorno encapsulado em Result. */
    fun enableWireless(): Result<Unit> = runCatching {
        if (!isPermissionGranted()) {
            throw SecurityException("WRITE_SECURE_SETTINGS não concedida")
        }
        val ok = Settings.Global.putInt(context.contentResolver, KEY_ADB_WIFI_ENABLED, 1)
        if (!ok) throw IllegalStateException("Settings.Global.putInt recusou a escrita")
    }

    companion object {
        const val PACKAGE_NAME = "com.douglas565.scrcpywifi"
        const val KEY_ADB_WIFI_ENABLED = "adb_wifi_enabled"

        /** Qualquer valor diferente de 1 (inclusive ausente/-1) é tratado como 0. */
        @JvmStatic
        fun parseSetting(value: Int?): Int = if (value == 1) 1 else 0

        /** Comando exato exibido na UI e no README (SPEC §5.2 / §5.3). */
        @JvmStatic
        fun copyCommand(packageName: String = PACKAGE_NAME): String =
            "adb shell pm grant $packageName android.permission.WRITE_SECURE_SETTINGS"
    }
}
