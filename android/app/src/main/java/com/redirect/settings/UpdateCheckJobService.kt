package com.redirect.settings

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.Executors

class UpdateCheckJobService : JobService() {
    private val executor = Executors.newSingleThreadExecutor()

    override fun onStartJob(params: JobParameters?): Boolean {
        executor.execute {
            try {
                val info = UpdateManager.checkForUpdates(applicationContext, force = true)
                val prefs = applicationContext.getSharedPreferences(
                    UpdateManager.PREFS_NAME,
                    Context.MODE_PRIVATE
                )
                val skipped = prefs.getString(UpdateManager.KEY_SKIPPED_VERSION, null)
                val notified = prefs.getString(UpdateManager.KEY_NOTIFIED_VERSION, null)

                if (info.hasUpdate && info.latestVersion != skipped && info.latestVersion != notified) {
                    if (postUpdateNotification(info.latestVersion)) {
                        prefs.edit()
                            .putString(UpdateManager.KEY_NOTIFIED_VERSION, info.latestVersion)
                            .apply()
                    }
                }
            } catch (_: Exception) {
                // Silent failure for background job
            } finally {
                jobFinished(params, false)
            }
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean {
        return false
    }

    private fun postUpdateNotification(latestVersion: String): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return false
        }

        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "App Updates",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Notifies when a new Redirect release is available on GitHub"
            }
            manager.createNotificationChannel(channel)
        }

        val intent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_TRIGGER_UPDATE_CHECK, true)
        }

        val pendingIntent = PendingIntent.getActivity(
            applicationContext,
            NOTIFICATION_ID,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_quick_tile)
            .setContentTitle("Redirect v$latestVersion available")
            .setContentText("Tap to view changelog and update in-app.")
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()

        manager.notify(NOTIFICATION_ID, notification)
        return true
    }

    companion object {
        const val JOB_ID = 4201
        const val CHANNEL_ID = "app_updates"
        const val NOTIFICATION_ID = 4202
        const val EXTRA_TRIGGER_UPDATE_CHECK = "trigger_update_check"
        private const val PERIODIC_INTERVAL_MS = 24L * 60L * 60L * 1000L // 24 hours

        fun schedule(context: Context) {
            val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
            // Equivalent of ExistingPeriodicWorkPolicy.KEEP
            if (scheduler.allPendingJobs.any { it.id == JOB_ID }) return

            val component = ComponentName(context, UpdateCheckJobService::class.java)
            val jobInfo = JobInfo.Builder(JOB_ID, component)
                .setPeriodic(PERIODIC_INTERVAL_MS)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setRequiresBatteryNotLow(true)
                .setPersisted(true)
                .build()

            try {
                scheduler.schedule(jobInfo)
            } catch (_: Exception) {
            }
        }
    }
}
