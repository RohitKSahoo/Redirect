package com.redirect.settings

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class RedirectBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == "android.intent.action.QUICKBOOT_POWERON"
        ) {
            // Failsafe: Restore accessibility state if phone rebooted during cloaked mode
            ScreenDetectorService.restoreSavedSnapshot(context)
        }
    }
}
