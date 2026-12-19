package com.redirect.settings

import org.json.JSONObject

object TileIconHelper {
    fun resolveIconResId(json: JSONObject): Int? {
        val icon = json.optString("icon", "").lowercase()
        val id = json.optString("id", "").lowercase()
        val action = json.optString("action", "").lowercase()
        val title = json.optString("title", "").lowercase()

        return when {
            icon.contains("bluetooth") || id.contains("bluetooth") || title.contains("bluetooth") || action.contains("bluetooth") ->
                R.drawable.ic_tile_bluetooth

            icon.contains("nfc") || id.contains("nfc") || title.contains("nfc") || action.contains("nfc") ->
                R.drawable.ic_tile_nfc

            icon.contains("dns") || id.contains("dns") || title.contains("dns") ->
                R.drawable.ic_tile_dns

            icon.contains("display") || icon.contains("screen") || icon.contains("rotation") || icon.contains("brightness") || id.contains("display") || title.contains("display") || action.contains("display") ->
                R.drawable.ic_tile_display

            icon.contains("volume") || icon.contains("sound") || icon.contains("audio") || id.contains("sound") || title.contains("sound") || action.contains("sound") ->
                R.drawable.ic_tile_volume

            icon.contains("storage") || icon.contains("memory") || icon.contains("disk") || icon.contains("harddisk") || id.contains("storage") || title.contains("storage") || action.contains("storage") ->
                R.drawable.ic_tile_storage

            icon.contains("cast") || id.contains("cast") || title.contains("cast") || action.contains("cast") ->
                R.drawable.ic_tile_cast

            icon.contains("fingerprint") || icon.contains("biometric") || id.contains("fingerprint") || title.contains("fingerprint") || title.contains("face") ->
                R.drawable.ic_tile_fingerprint

            icon.contains("clock") || icon.contains("alarm") || id.contains("alarm") || title.contains("alarm") ->
                R.drawable.ic_tile_clock

            icon.contains("developer") || icon.contains("code") || id.contains("dev") || title.contains("developer") || action.contains("development") ->
                R.drawable.ic_tile_developer

            icon.contains("human") || icon.contains("accessibility") || id.contains("accessibility") || title.contains("accessibility") ->
                R.drawable.ic_tile_accessibility

            icon.contains("wifi") || icon.contains("wireless") || id.contains("wireless") || title.contains("wireless") || action.contains("wireless") || action.contains("network_operator") ->
                R.drawable.ic_tile_wifi

            icon.contains("layers") || id.contains("overlay") || title.contains("overlay") || action.contains("overlay") ->
                R.drawable.ic_tile_overlay

            icon.contains("package") || id.contains("unknown") || title.contains("unknown") || action.contains("unknown") ->
                R.drawable.ic_tile_package

            icon.contains("bell") || id.contains("notification") || title.contains("notification") || action.contains("notification") ->
                R.drawable.ic_tile_notification

            icon.contains("shield") || icon.contains("lock") || id.contains("security") || title.contains("security") || action.contains("security") || id.contains("privacy") || title.contains("privacy") ->
                R.drawable.ic_tile_security

            icon.contains("gps") || icon.contains("location") || icon.contains("crosshairs") || id.contains("location") || title.contains("location") || action.contains("location") ->
                R.drawable.ic_tile_location

            icon.contains("battery") || id.contains("battery") || title.contains("battery") || action.contains("battery") ->
                R.drawable.ic_tile_battery

            icon.contains("apps") || id.contains("all_apps") || title.contains("all app") || action.contains("manage_all_applications") ->
                R.drawable.ic_tile_apps

            icon == "cellphone-cog" || id == "default_apps" || title.contains("default app") ->
                R.drawable.ic_tile_phone_cog

            else -> null
        }
    }
}
