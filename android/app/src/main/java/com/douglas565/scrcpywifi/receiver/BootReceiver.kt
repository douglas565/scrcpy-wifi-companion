package com.douglas565.scrcpywifi.receiver

import android.app.ForegroundServiceStartNotAllowedException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.content.ContextCompat
import com.douglas565.scrcpywifi.prefs.CompanionPrefs
import com.douglas565.scrcpywifi.service.CompanionNotifier
import com.douglas565.scrcpywifi.service.CompanionService

/** Religa o serviço depois de boot/atualização, se o usuário pediu "Religar após reiniciar". */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val prefs = CompanionPrefs(context)
        if (!prefs.keepEnabled) return
        try {
            ContextCompat.startForegroundService(context, Intent(context, CompanionService::class.java))
        } catch (e: Exception) {
            Log.w(TAG, "Não foi possível iniciar o CompanionService após $action: ${e.javaClass.simpleName}")
            val blockedAtBoot = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                e is ForegroundServiceStartNotAllowedException
            if (blockedAtBoot) {
                runCatching { CompanionNotifier(context).postBootBlocked() }
            }
        }
    }

    companion object {
        private const val TAG = "ScrcpyWifiBoot"
    }
}
