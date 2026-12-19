package com.redirect.settings

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.Icon
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import org.json.JSONObject

abstract class BaseQuickTileService : TileService() {

    abstract val slotIndex: Int

    override fun onTileAdded() {
        super.onTileAdded()
        updateTileState()
    }

    override fun onStartListening() {
        super.onStartListening()
        updateTileState()
    }

    override fun onClick() {
        super.onClick()

        val prefs = getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
        val slotData = prefs.getString("tile_slot_$slotIndex", null)

        if (!slotData.isNullOrBlank()) {
            try {
                val json = JSONObject(slotData)
                val action = json.optString("action", "android.settings.SETTINGS")
                val pkg = json.optString("packageName").takeIf { it.isNotBlank() }
                val cls = json.optString("className").takeIf { it.isNotBlank() }
                val dataUri = json.optString("dataUri").takeIf { it.isNotBlank() }
                val fallback = json.optString("fallbackAction", "android.settings.SETTINGS")

                val launchIntent = Intent(this, RedirectLauncherActivity::class.java).apply {
                    putExtra("action", action)
                    putExtra("packageName", pkg)
                    putExtra("className", cls)
                    putExtra("dataUri", dataUri)
                    putExtra("fallbackAction", fallback)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                }

                val pendingIntent = PendingIntent.getActivity(
                    this,
                    slotIndex,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                val runLaunch = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                        startActivityAndCollapse(pendingIntent)
                    } else {
                        @Suppress("DEPRECATION")
                        startActivityAndCollapse(launchIntent)
                    }
                }

                if (isLocked) {
                    unlockAndRun(runLaunch)
                } else {
                    runLaunch()
                }
                return
            } catch (e: Exception) {
                // If parsing fails, fall through to opening main app
            }
        }

        // Default: Open the Redirect app if slot is unconfigured
        val appIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        if (appIntent != null) {
            val pendingIntent = PendingIntent.getActivity(
                this,
                slotIndex,
                appIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startActivityAndCollapse(pendingIntent)
            } else {
                @Suppress("DEPRECATION")
                startActivityAndCollapse(appIntent)
            }
        }
    }

    private fun updateTileState() {
        val tile = qsTile ?: return
        val prefs = getSharedPreferences("RedirectSettingsPrefs", Context.MODE_PRIVATE)
        val slotData = prefs.getString("tile_slot_$slotIndex", null)

        if (!slotData.isNullOrBlank()) {
            try {
                val json = JSONObject(slotData)
                val title = json.optString("title", "Slot $slotIndex")
                tile.label = title
                tile.contentDescription = title
                tile.state = Tile.STATE_ACTIVE
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    tile.subtitle = "Tap to launch"
                }

                // Show the selected option icon in the notification panel tile
                tile.icon = getTileIcon(json)
            } catch (e: Exception) {
                tile.label = "Slot $slotIndex"
                tile.state = Tile.STATE_INACTIVE
                tile.icon = Icon.createWithResource(this, R.drawable.ic_quick_tile)
            }
        } else {
            tile.label = "Redirect Slot $slotIndex"
            tile.state = Tile.STATE_INACTIVE
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                tile.subtitle = "Tap to assign"
            }
            tile.icon = Icon.createWithResource(this, R.drawable.ic_quick_tile)
        }

        tile.updateTile()
    }

    private fun getTileIcon(json: JSONObject): Icon {
        val title = json.optString("title", "").lowercase()
        val resId = TileIconHelper.resolveIconResId(json)

        return if (resId != null) {
            Icon.createWithResource(this, resId)
        } else {
            // Dynamically generate a sharp monochromatic icon with the shortcut's initial letter
            val bitmap = createTileMonochromeBitmap(title)
            Icon.createWithBitmap(bitmap)
        }
    }

    private fun createTileMonochromeBitmap(title: String): Bitmap {
        val size = 96
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        // Draw clean white circular outline
        val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            style = Paint.Style.STROKE
            strokeWidth = 6f
        }
        val circleRect = RectF(6f, 6f, (size - 6).toFloat(), (size - 6).toFloat())
        canvas.drawRoundRect(circleRect, 16f, 16f, strokePaint)

        // Draw bold uppercase character in center
        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 48f
            textAlign = Paint.Align.CENTER
            isFakeBoldText = true
        }

        val initial = title.firstOrNull { it.isLetterOrDigit() }?.uppercaseChar()?.toString() ?: "S"
        val yPos = (canvas.height / 2f) - ((textPaint.descent() + textPaint.ascent()) / 2f)
        canvas.drawText(initial, canvas.width / 2f, yPos, textPaint)

        return bitmap
    }
}
