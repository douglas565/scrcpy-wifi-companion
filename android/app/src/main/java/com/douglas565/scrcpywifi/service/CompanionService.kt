package com.douglas565.scrcpywifi.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.douglas565.scrcpywifi.R
import com.douglas565.scrcpywifi.prefs.CompanionPrefs

/**
 * Foreground service do app companheiro (esqueleto F1: canal + notificação persistente).
 * A avaliação da política, NsdManager e o fluxo de consentimento entram na F2 (SPEC §5.4).
 */
class CompanionService : Service() {

    private lateinit var prefs: CompanionPrefs

    override fun onCreate() {
        super.onCreate()
        prefs = CompanionPrefs(this)
        createChannel()
        startForeground(NOTIF_ID, buildNotification(getString(R.string.notif_off)))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            prefs.keepEnabled = false
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.status_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = getString(R.string.status_channel_desc)
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(text: String): Notification =
        NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_wifi)
            .setContentTitle(getString(R.string.notif_title))
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build()

    companion object {
        const val CHANNEL_ID = "companion_status"
        const val NOTIF_ID = 1001
        const val ACTION_STOP = "com.douglas565.scrcpywifi.action.STOP"
    }
}
