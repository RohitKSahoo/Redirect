package com.redirect.settings

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.SoundPool
import android.os.Build
import android.service.quicksettings.TileService
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONObject

class RedirectBridgeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var soundPool: SoundPool? = null
    private val soundIds = HashMap<String, Int>()

    init {
        initSoundPool()
    }

    private fun initSoundPool() {
        try {
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            val pool = SoundPool.Builder()
                .setMaxStreams(8)
                .setAudioAttributes(attrs)
                .build()
            soundIds["thock"] = pool.load(reactContext, R.raw.key_thock, 1)
            soundIds["clicky"] = pool.load(reactContext, R.raw.key_clicky, 1)
            soundIds["beep"] = pool.load(reactContext, R.raw.key_beep, 1)
            soundIds["toggle"] = pool.load(reactContext, R.raw.key_toggle, 1)
            soundPool = pool
        } catch (_: Exception) {
            soundPool = null
        }
    }

    override fun invalidate() {
        super.invalidate()
        try {
            soundPool?.release()
        } catch (_: Exception) {
        }
        soundPool = null
        soundIds.clear()
    }

    override fun getName(): String {
        return "RedirectBridgeModule"
    }

    @ReactMethod
    fun playKeySound(profile: String, volume: Double, rateOverride: Double) {
        val pool = soundPool ?: return
        val key = profile.lowercase()
        if (key == "mute") return
        val soundId = soundIds[key] ?: soundIds["thock"] ?: return
        val clampedVol = volume.toFloat().coerceIn(0f, 1f)
        if (clampedVol <= 0.01f) return
        val rate = if (rateOverride > 0.0) {
            rateOverride.toFloat().coerceIn(0.5f, 2.0f)
        } else {
            // Subtle ±5% jitter so repeated taps sound like real physical switches
            0.95f + (Math.random().toFloat() * 0.10f)
        }
        try {
            pool.play(soundId, clampedVol, clampedVol, 1, 0, rate)
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun syncShortcuts(pinnedJsonStr: String, promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
            prefs.edit().putString("pinned_shortcuts_json", pinnedJsonStr).apply()

            // Refresh home screen widgets
            RedirectBentoWidget.updateAllWidgets(reactContext)
            RedirectSingleWidget.updateAllWidgets(reactContext)

            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SYNC_ERROR", e.message)
        }
    }

    @ReactMethod
    fun setTileSlot(slotIndex: Int, itemJsonStr: String, promise: Promise) {
        if (slotIndex !in 1..3) {
            promise.reject("INVALID_SLOT", "Quick Tile slot must be 1, 2, or 3.")
            return
        }
        try {
            val prefs = reactContext.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
            if (itemJsonStr.isBlank()) {
                prefs.edit().remove("tile_slot_$slotIndex").commit()
            } else {
                prefs.edit().putString("tile_slot_$slotIndex", itemJsonStr).commit()
            }

            // Immediately notify Quick Settings to refresh listening state
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                val tileComponent = when (slotIndex) {
                    1 -> ComponentName(reactContext, QuickTileService1::class.java)
                    2 -> ComponentName(reactContext, QuickTileService2::class.java)
                    3 -> ComponentName(reactContext, QuickTileService3::class.java)
                    else -> null
                }
                if (tileComponent != null) {
                    TileService.requestListeningState(reactContext, tileComponent)
                }
            }

            RedirectSingleWidget.updateAllWidgets(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("TILE_SLOT_ERROR", e.message)
        }
    }

    @ReactMethod
    fun requestAddTileToShade(slotIndex: Int, promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || slotIndex !in 1..3) {
            promise.resolve(false)
            return
        }
        try {
            val statusBarManager = reactContext.getSystemService(android.app.StatusBarManager::class.java)
            if (statusBarManager == null) {
                promise.resolve(false)
                return
            }
            val tileComponent = when (slotIndex) {
                1 -> ComponentName(reactContext, QuickTileService1::class.java)
                2 -> ComponentName(reactContext, QuickTileService2::class.java)
                else -> ComponentName(reactContext, QuickTileService3::class.java)
            }
            val prefs = reactContext.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
            val slotData = prefs.getString("tile_slot_$slotIndex", null)
            var tileLabel = "Redirect Slot $slotIndex"
            var iconRes = R.drawable.ic_quick_tile
            if (!slotData.isNullOrBlank()) {
                try {
                    val json = JSONObject(slotData)
                    tileLabel = json.optString("title", tileLabel)
                    iconRes = TileIconHelper.resolveIconResId(json) ?: R.drawable.ic_quick_tile
                } catch (_: Exception) {}
            }
            statusBarManager.requestAddTileService(
                tileComponent,
                tileLabel,
                Icon.createWithResource(reactContext, iconRes),
                reactContext.mainExecutor
            ) { resultCode ->
                promise.resolve(resultCode == android.app.StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ||
                    resultCode == android.app.StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED)
            }
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun getTileSlots(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
            val map = Arguments.createMap()
            map.putString("slot1", prefs.getString("tile_slot_1", null))
            map.putString("slot2", prefs.getString("tile_slot_2", null))
            map.putString("slot3", prefs.getString("tile_slot_3", null))
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("GET_TILES_ERROR", e.message)
        }
    }

    @ReactMethod
    fun isPinShortcutSupported(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val shortcutManager = reactContext.getSystemService(ShortcutManager::class.java)
            promise.resolve(shortcutManager?.isRequestPinShortcutSupported == true)
        } else {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun pinShortcutToHomeScreen(itemJsonStr: String, promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            promise.reject("UNSUPPORTED", "Home screen shortcut pinning requires Android 8.0+")
            return
        }

        try {
            val shortcutManager = reactContext.getSystemService(ShortcutManager::class.java)
            if (shortcutManager == null || !shortcutManager.isRequestPinShortcutSupported) {
                promise.reject("UNSUPPORTED", "Your device launcher does not support pinned shortcuts.")
                return
            }

            val json = JSONObject(itemJsonStr)
            val id = json.optString("id", "shortcut_${System.currentTimeMillis()}")
            val title = json.optString("title", "Quick Shortcut")
            val action = json.optString("action", "android.settings.SETTINGS")
            val pkg = json.optString("packageName").takeIf { it.isNotBlank() }
            val cls = json.optString("className").takeIf { it.isNotBlank() }
            val dataUri = json.optString("dataUri").takeIf { it.isNotBlank() }
            val fallback = json.optString("fallbackAction", "android.settings.SETTINGS")
            val accentColorStr = json.optString("accentColor", "#3A86FF")

            val launchIntent = Intent(reactContext, RedirectLauncherActivity::class.java).apply {
                this.action = "com.redirect.settings.LAUNCH_SHORTCUT_$id"
                putExtra("action", action)
                putExtra("packageName", pkg)
                putExtra("className", cls)
                putExtra("dataUri", dataUri)
                putExtra("fallbackAction", fallback)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }

            // Create sharp customized badge bitmap for launcher
            val badgeBitmap = createShortcutBitmap(title, accentColorStr)
            val icon = Icon.createWithBitmap(badgeBitmap)

            val pinShortcutInfo = ShortcutInfo.Builder(reactContext, id)
                .setIcon(icon)
                .setShortLabel(title)
                .setLongLabel(title)
                .setIntent(launchIntent)
                .build()

            val success = shortcutManager.requestPinShortcut(pinShortcutInfo, null)
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("PIN_ERROR", e.message)
        }
    }

    private fun createShortcutBitmap(title: String, colorHex: String): Bitmap {
        val size = 128
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val bgColor = try {
            Color.parseColor(colorHex)
        } catch (e: Exception) {
            Color.parseColor("#3A86FF")
        }

        // Draw rounded rectangle background
        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = bgColor
            style = Paint.Style.FILL
        }
        val rect = RectF(8f, 8f, (size - 8).toFloat(), (size - 8).toFloat())
        canvas.drawRoundRect(rect, 20f, 20f, bgPaint)

        // Draw initial letter in center
        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 58f
            textAlign = Paint.Align.CENTER
            isFakeBoldText = true
        }

        val firstLetter = title.firstOrNull()?.uppercaseChar()?.toString() ?: "S"
        val yPos = (canvas.height / 2f) - ((textPaint.descent() + textPaint.ascent()) / 2f)
        canvas.drawText(firstLetter, canvas.width / 2f, yPos, textPaint)

        return bitmap
    }

    @ReactMethod
    fun hasWriteSecureSettingsPermission(promise: Promise) {
        try {
            val permission = "android.permission.WRITE_SECURE_SETTINGS"
            val res = reactContext.checkCallingOrSelfPermission(permission)
            promise.resolve(res == android.content.pm.PackageManager.PERMISSION_GRANTED)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun getGlobalSetting(key: String, defaultValue: Int, promise: Promise) {
        try {
            val value = android.provider.Settings.Global.getInt(reactContext.contentResolver, key, defaultValue)
            promise.resolve(value)
        } catch (e: Exception) {
            promise.reject("GET_GLOBAL_ERROR", e.message)
        }
    }

    @ReactMethod
    fun setGlobalSetting(key: String, value: Int, promise: Promise) {
        try {
            val success = android.provider.Settings.Global.putInt(reactContext.contentResolver, key, value)
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("SET_GLOBAL_ERROR", e.message)
        }
    }

    @ReactMethod
    fun getSecureSetting(key: String, promise: Promise) {
        try {
            val value = android.provider.Settings.Secure.getString(reactContext.contentResolver, key)
            promise.resolve(value ?: "")
        } catch (e: Exception) {
            promise.reject("GET_SECURE_ERROR", e.message)
        }
    }

    @ReactMethod
    fun setSecureSetting(key: String, value: String, promise: Promise) {
        try {
            val success = android.provider.Settings.Secure.putString(reactContext.contentResolver, key, value)
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("SET_SECURE_ERROR", e.message)
        }
    }

    @ReactMethod
    fun configureCloakingGroups(groupAJson: String, groupBJson: String, promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
            prefs.edit()
                .putString("cloaking_group_a", groupAJson)
                .putString("cloaking_group_b", groupBJson)
                .apply()
            ScreenDetectorService.reloadCloakingConfig(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CLOAKING_CONFIG_ERROR", e.message)
        }
    }

    @ReactMethod
    fun getCloakingGroups(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
            val map = Arguments.createMap()
            map.putString("groupA", prefs.getString("cloaking_group_a", "[]"))
            
            val rawB = prefs.getString("cloaking_group_b", "[]") ?: "[]"
            val bArr = org.json.JSONArray(rawB)
            var hasSelf = false
            for (i in 0 until bArr.length()) {
                if (bArr.optString(i) == reactContext.packageName) {
                    hasSelf = true
                    break
                }
            }
            if (!hasSelf) {
                bArr.put(reactContext.packageName)
            }
            map.putString("groupB", bArr.toString())
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("GET_CLOAKING_ERROR", e.message)
        }
    }

    @ReactMethod
    fun getInstalledApplications(promise: Promise) {
        try {
            val pm = reactContext.packageManager
            val intent = Intent(Intent.ACTION_MAIN, null).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val resolveInfos = pm.queryIntentActivities(intent, 0)
            val array = Arguments.createArray()
            val seenPackages = HashSet<String>()

            for (info in resolveInfos) {
                val pkg = info.activityInfo.packageName
                // Skip our own app and duplicates
                if (pkg == reactContext.packageName || seenPackages.contains(pkg)) {
                    continue
                }
                seenPackages.add(pkg)

                val label = info.loadLabel(pm)?.toString() ?: pkg
                val appInfo = try {
                    pm.getApplicationInfo(pkg, 0)
                } catch (_: Exception) {
                    null
                }
                val isSystem = if (appInfo != null) {
                    (appInfo.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0
                } else false

                // Extract and compress app icon to Base64 data URI
                var iconBase64: String? = null
                try {
                    val drawable = info.loadIcon(pm)
                    val iconBitmap = if (drawable is android.graphics.drawable.BitmapDrawable && drawable.bitmap != null) {
                        drawable.bitmap
                    } else {
                        val width = if (drawable.intrinsicWidth > 0) drawable.intrinsicWidth else 72
                        val height = if (drawable.intrinsicHeight > 0) drawable.intrinsicHeight else 72
                        val b = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                        val c = Canvas(b)
                        drawable.setBounds(0, 0, c.width, c.height)
                        drawable.draw(c)
                        b
                    }
                    val scaled = Bitmap.createScaledBitmap(iconBitmap, 72, 72, true)
                    val outputStream = java.io.ByteArrayOutputStream()
                    scaled.compress(Bitmap.CompressFormat.PNG, 85, outputStream)
                    val bytes = outputStream.toByteArray()
                    iconBase64 = "data:image/png;base64," + android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
                } catch (_: Exception) {
                }

                val map = Arguments.createMap().apply {
                    putString("packageName", pkg)
                    putString("appName", label)
                    putBoolean("isSystemApp", isSystem)
                    putString("icon", iconBase64)
                }
                array.pushMap(map)
            }
            promise.resolve(array)
        } catch (e: Exception) {
            promise.reject("GET_APPS_ERROR", e.message)
        }
    }
}
