package com.douglas565.scrcpywifi.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import com.douglas565.scrcpywifi.MainActivity
import com.douglas565.scrcpywifi.R

/** Canal e notificações do serviço (status persistente + aviso de boot bloqueado). */
class CompanionNotifier(context: Context) {
    private val appContext = context.applicationContext
    private val manager: NotificationManager? =
        appContext.getSystemService(NotificationManager::class.java)

    fun ensureChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            appContext.getString(R.string.status_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = appContext.getString(R.string.status_channel_desc)
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        manager?.createNotificationChannel(channel)
    }

    fun build(text: String, showRetry: Boolean): Notification {
        val contentIntent = PendingIntent.getActivity(
            appContext,
            0,
            Intent(appContext, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val stopIntent = PendingIntent.getService(
            appContext,
            1,
            Intent(appContext, CompanionService::class.java).setAction(CompanionService.ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val builder = NotificationCompat.Builder(appContext, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_wifi)
            .setContentTitle(appContext.getString(R.string.notif_title))
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(contentIntent)
            .addAction(0, appContext.getString(R.string.notif_action_stop), stopIntent)
        if (showRetry) {
            val retryIntent = PendingIntent.getService(
                appContext,
                2,
                Intent(appContext, CompanionService::class.java).setAction(CompanionService.ACTION_RETRY),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            builder.addAction(0, appContext.getString(R.string.button_try_again), retryIntent)
        }
        return builder.build()
    }

    fun notify(text: String, showRetry: Boolean) {
        manager?.notify(CompanionService.NOTIF_ID, build(text, showRetry))
    }

    fun postBootBlocked() {
        ensureChannel()
        val contentIntent = PendingIntent.getActivity(
            appContext,
            3,
            Intent(appContext, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val text = appContext.getString(R.string.notif_boot_blocked)
        val notification = NotificationCompat.Builder(appContext, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_wifi)
            .setContentTitle(appContext.getString(R.string.notif_title))
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(contentIntent)
            .build()
        manager?.notify(BOOT_NOTIF_ID, notification)
    }

    companion object {
        const val CHANNEL_ID = "companion_status"
        const val BOOT_NOTIF_ID = 1002
    }
}
