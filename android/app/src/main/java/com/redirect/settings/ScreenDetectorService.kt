package com.redirect.settings

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import org.json.JSONArray
import java.util.concurrent.CopyOnWriteArraySet

class ScreenDetectorService : AccessibilityService() {

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null || event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return
        }

        val pkgName = event.packageName?.toString() ?: return
        val clsName = event.className?.toString() ?: return

        // 1. Notify our native module singleton for the screen inspector (ignore SystemUI/IME/launcher noise)
        if (pkgName != applicationContext.packageName && !IGNORED_INSPECTOR_PACKAGES.contains(pkgName)) {
            ScreenDetectorModule.onScreenCaptured(pkgName, clsName)
        }

        // 2. Perform zero-latency contextual cloaking/uncloaking (Redirect itself triggers restoration)
        handleCloakingForPackage(pkgName)
    }

    private fun handleCloakingForPackage(foregroundPkg: String) {
        val context = applicationContext
        val isGroupA = groupAPackages.contains(foregroundPkg)

        synchronized(cloakingLock) {
            val contentResolver = context.contentResolver
            val currentServices = Settings.Secure.getString(
                contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ) ?: ""

            if (isGroupA) {
                // Sensitive / Banking App detected!
                if (!isCurrentlyCloaked) {
                    val prefs = context.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
                    
                    // Capture snapshot of original settings
                    val currentDevOptions = try {
                        Settings.Global.getInt(contentResolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0)
                    } catch (_: Exception) { 0 }

                    val currentAdb = try {
                        Settings.Global.getInt(contentResolver, Settings.Global.ADB_ENABLED, 0)
                    } catch (_: Exception) { 0 }

                    val currentAdbWifi = try {
                        Settings.Global.getInt(contentResolver, "adb_wifi_enabled", 0)
                    } catch (_: Exception) { 0 }

                    val currentA11yEnabled = try {
                        Settings.Secure.getInt(contentResolver, Settings.Secure.ACCESSIBILITY_ENABLED, 1)
                    } catch (_: Exception) { 1 }

                    prefs.edit()
                        .putString("saved_accessibility_snapshot", currentServices)
                        .putInt("saved_accessibility_enabled_snapshot", currentA11yEnabled)
                        .putInt("saved_dev_options_snapshot", currentDevOptions)
                        .putInt("saved_adb_snapshot", currentAdb)
                        .putInt("saved_adb_wifi_snapshot", currentAdbWifi)
                        .putBoolean("is_cloaked_active", true)
                        .commit()

                    // COMPLETELY DISABLE ACCESSIBILITY:
                    // 1. Clear all enabled accessibility service components (wipes third-party apps like Group B)
                    try {
                        Settings.Secure.putString(
                            contentResolver,
                            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                            ""
                        )
                    } catch (_: Exception) {}

                    // 2. Set master ACCESSIBILITY_ENABLED switch to 0 (Banking apps specifically check this flag)
                    try {
                        Settings.Secure.putInt(
                            contentResolver,
                            Settings.Secure.ACCESSIBILITY_ENABLED,
                            0
                        )
                    } catch (_: Exception) {}

                    try {
                        Settings.Global.putInt(
                            contentResolver,
                            Settings.Global.DEVELOPMENT_SETTINGS_ENABLED,
                            0
                        )
                    } catch (_: Exception) {}

                    try {
                        Settings.Global.putInt(
                            contentResolver,
                            Settings.Global.ADB_ENABLED,
                            0
                        )
                    } catch (_: Exception) {}

                    try {
                        Settings.Global.putInt(
                            contentResolver,
                            "adb_wifi_enabled",
                            0
                        )
                    } catch (_: Exception) {}

                    isCurrentlyCloaked = true

                    // Show direct snackbar toast pill
                    android.os.Handler(android.os.Looper.getMainLooper()).post {
                        try {
                            android.widget.Toast.makeText(
                                context,
                                "Stealth Shield: Cloaking activated",
                                android.widget.Toast.LENGTH_SHORT
                            ).show()
                        } catch (_: Exception) {}
                    }
                }
            } else {
                // Safe app, Group B app, launcher, or non-sensitive foreground app
                if (isCurrentlyCloaked) {
                    val prefs = context.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
                    val savedServices = prefs.getString("saved_accessibility_snapshot", null)
                    val savedA11yEnabled = prefs.getInt("saved_accessibility_enabled_snapshot", 1)
                    val savedDevOptions = prefs.getInt("saved_dev_options_snapshot", -1)
                    val savedAdb = prefs.getInt("saved_adb_snapshot", -1)
                    val savedAdbWifi = prefs.getInt("saved_adb_wifi_snapshot", -1)

                    if (!savedServices.isNullOrBlank()) {
                        try {
                            Settings.Secure.putString(
                                contentResolver,
                                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                                savedServices
                            )
                        } catch (_: Exception) {}
                    }

                    try {
                        Settings.Secure.putInt(
                            contentResolver,
                            Settings.Secure.ACCESSIBILITY_ENABLED,
                            savedA11yEnabled
                        )
                    } catch (_: Exception) {}

                    if (savedDevOptions != -1) {
                        try {
                            Settings.Global.putInt(
                                contentResolver,
                                Settings.Global.DEVELOPMENT_SETTINGS_ENABLED,
                                savedDevOptions
                            )
                        } catch (_: Exception) {}
                    }

                    if (savedAdb != -1) {
                        try {
                            Settings.Global.putInt(
                                contentResolver,
                                Settings.Global.ADB_ENABLED,
                                savedAdb
                            )
                        } catch (_: Exception) {}
                    }

                    if (savedAdbWifi != -1) {
                        try {
                            Settings.Global.putInt(
                                contentResolver,
                                "adb_wifi_enabled",
                                savedAdbWifi
                            )
                        } catch (_: Exception) {}
                    }

                    prefs.edit()
                        .remove("saved_accessibility_snapshot")
                        .remove("saved_accessibility_enabled_snapshot")
                        .remove("saved_dev_options_snapshot")
                        .remove("saved_adb_snapshot")
                        .remove("saved_adb_wifi_snapshot")
                        .putBoolean("is_cloaked_active", false)
                        .commit()

                    isCurrentlyCloaked = false

                    // Show direct snackbar toast pill
                    android.os.Handler(android.os.Looper.getMainLooper()).post {
                        try {
                            android.widget.Toast.makeText(
                                context,
                                "Stealth Shield: Settings restored",
                                android.widget.Toast.LENGTH_SHORT
                            ).show()
                        } catch (_: Exception) {}
                    }
                }
            }
        }
    }

    override fun onInterrupt() {
        // Required callback
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        isServiceRunning = true
        reloadCloakingConfig(applicationContext)
    }

    override fun onDestroy() {
        super.onDestroy()
        isServiceRunning = false
        // Restore if service stopped
        restoreSavedSnapshot(applicationContext)
    }

    companion object {
        var isServiceRunning: Boolean = false
        private val IGNORED_INSPECTOR_PACKAGES = setOf(
            "com.android.systemui",
            "com.google.android.inputmethod.latin",
            "com.samsung.android.honeyboard",
            "com.miui.home",
            "com.sec.android.app.launcher",
            "com.google.android.apps.nexuslauncher",
            "com.oppo.launcher",
            "com.android.launcher3"
        )
        private val cloakingLock = Any()
        private var isCurrentlyCloaked: Boolean = false
        private val groupAPackages = CopyOnWriteArraySet<String>()
        private val groupBPackages = CopyOnWriteArraySet<String>()

        fun reloadCloakingConfig(context: Context) {
            try {
                val prefs = context.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
                val aJson = prefs.getString("cloaking_group_a", "[]") ?: "[]"
                val bJson = prefs.getString("cloaking_group_b", "[]") ?: "[]"

                groupAPackages.clear()
                val aArr = JSONArray(aJson)
                for (i in 0 until aArr.length()) {
                    val pkg = aArr.optString(i)
                    if (pkg.isNotBlank()) groupAPackages.add(pkg)
                }

                groupBPackages.clear()
                // Redirect itself is always included in Group B
                groupBPackages.add(context.packageName)
                val bArr = JSONArray(bJson)
                for (i in 0 until bArr.length()) {
                    val pkg = bArr.optString(i)
                    if (pkg.isNotBlank()) groupBPackages.add(pkg)
                }
            } catch (_: Exception) {
            }
        }

        fun restoreSavedSnapshot(context: Context) {
            try {
                val prefs = context.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
                val saved = prefs.getString("saved_accessibility_snapshot", null)
                val savedA11yEnabled = prefs.getInt("saved_accessibility_enabled_snapshot", 1)
                val savedDevOptions = prefs.getInt("saved_dev_options_snapshot", -1)
                val savedAdb = prefs.getInt("saved_adb_snapshot", -1)
                val savedAdbWifi = prefs.getInt("saved_adb_wifi_snapshot", -1)

                if (!saved.isNullOrBlank()) {
                    Settings.Secure.putString(
                        context.contentResolver,
                        Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                        saved
                    )
                }
                Settings.Secure.putInt(
                    context.contentResolver,
                    Settings.Secure.ACCESSIBILITY_ENABLED,
                    savedA11yEnabled
                )
                if (savedDevOptions != -1) {
                    Settings.Global.putInt(
                        context.contentResolver,
                        Settings.Global.DEVELOPMENT_SETTINGS_ENABLED,
                        savedDevOptions
                    )
                }
                if (savedAdb != -1) {
                    Settings.Global.putInt(
                        context.contentResolver,
                        Settings.Global.ADB_ENABLED,
                        savedAdb
                    )
                }
                if (savedAdbWifi != -1) {
                    Settings.Global.putInt(
                        context.contentResolver,
                        "adb_wifi_enabled",
                        savedAdbWifi
                    )
                }

                prefs.edit()
                    .remove("saved_accessibility_snapshot")
                    .remove("saved_accessibility_enabled_snapshot")
                    .remove("saved_dev_options_snapshot")
                    .remove("saved_adb_snapshot")
                    .remove("saved_adb_wifi_snapshot")
                    .putBoolean("is_cloaked_active", false)
                    .commit()

                isCurrentlyCloaked = false
            } catch (_: Exception) {
            }
        }
    }
}
