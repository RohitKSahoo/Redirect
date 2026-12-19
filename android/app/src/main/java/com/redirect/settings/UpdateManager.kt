package com.redirect.settings

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedReader
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

data class UpdateInfo(
    val hasUpdate: Boolean,
    val latestVersion: String,
    val currentVersion: String,
    val downloadUrl: String?,
    val releaseNotes: String,
    val releasePageUrl: String,
    val assetSizeBytes: Long,
    val sha256Expected: String?,
    val skipped: Boolean = false,
    val fromCache: Boolean = false
)

object UpdateManager {
    private const val OWNER = "RohitKSahoo"
    private const val REPO = "Redirect"
    private const val RELEASES_LATEST_URL = "https://api.github.com/repos/$OWNER/$REPO/releases/latest"
    private const val FALLBACK_RELEASES_URL = "https://github.com/$OWNER/$REPO/releases"

    const val PREFS_NAME = "redirect_updater_prefs"
    private const val KEY_ETAG = "etag"
    private const val KEY_CACHED_JSON = "cached_json"
    private const val KEY_LAST_CHECKED_AT = "last_checked_at"
    const val KEY_SKIPPED_VERSION = "skipped_version"
    const val KEY_NOTIFIED_VERSION = "notified_version"
    private const val KEY_PENDING_APK_PATH = "pending_apk_path"

    private const val SILENT_COOLDOWN_MS = 6L * 60L * 60L * 1000L // 6 hours
    private const val CONNECT_TIMEOUT_MS = 15_000
    private const val READ_TIMEOUT_MS = 30_000
    private const val MAX_REDIRECTS = 5
    private const val UPDATES_SUBDIR = "updates"

    private val cancelRequested = AtomicBoolean(false)
    private val mainHandler = Handler(Looper.getMainLooper())

    fun getAppVersionInfo(context: Context): Pair<String, Long> {
        return try {
            val info: PackageInfo = context.packageManager.getPackageInfo(context.packageName, 0)
            val versionName = info.versionName ?: "1.0.0"
            val versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                info.versionCode.toLong()
            }
            versionName to versionCode
        } catch (_: Exception) {
            "1.0.0" to 1L
        }
    }

    /**
     * Strict SemVer comparison.
     * Strips leading v/V, ignores +build metadata, compares major.minor.patch,
     * treats stable > pre-release on equal core, NEVER falls back to string inequality.
     */
    fun isNewerVersion(latestRaw: String, currentRaw: String): Boolean {
        val latest = parseSemVer(latestRaw) ?: return false
        val current = parseSemVer(currentRaw) ?: return false

        if (latest.major != current.major) return latest.major > current.major
        if (latest.minor != current.minor) return latest.minor > current.minor
        if (latest.patch != current.patch) return latest.patch > current.patch

        // Core equal: stable (null preRelease) > pre-release
        if (latest.preRelease == null && current.preRelease != null) return true
        if (latest.preRelease != null && current.preRelease == null) return false
        if (latest.preRelease != null && current.preRelease != null) {
            return latest.preRelease > current.preRelease
        }
        return false
    }

    private data class SemVer(
        val major: Int,
        val minor: Int,
        val patch: Int,
        val preRelease: String?
    )

    private fun parseSemVer(raw: String): SemVer? {
        val stripped = raw.trim()
            .removePrefix("v")
            .removePrefix("V")
            .substringBefore("+")
            .trim()
        if (stripped.isEmpty()) return null

        val dashIndex = stripped.indexOf('-')
        val core = if (dashIndex >= 0) stripped.substring(0, dashIndex) else stripped
        val pre = if (dashIndex >= 0) stripped.substring(dashIndex + 1).takeIf { it.isNotBlank() } else null

        val parts = core.split(".")
        if (parts.isEmpty() || parts.size > 3) return null

        val nums = IntArray(3)
        for (i in parts.indices) {
            val n = parts[i].toIntOrNull() ?: return null
            if (n < 0) return null
            nums[i] = n
        }
        return SemVer(nums[0], nums[1], nums[2], pre)
    }

    fun selectApkAsset(assets: JSONArray, supportedAbis: Array<String>): JSONObject? {
        val apkAssets = ArrayList<JSONObject>()
        for (i in 0 until assets.length()) {
            val obj = assets.optJSONObject(i) ?: continue
            val name = obj.optString("name", "")
            if (name.endsWith(".apk", ignoreCase = true)) {
                apkAssets.add(obj)
            }
        }
        if (apkAssets.isEmpty()) return null
        if (apkAssets.size == 1) return apkAssets[0]

        for (abi in supportedAbis) {
            val match = apkAssets.firstOrNull {
                it.optString("name", "").contains(abi, ignoreCase = true)
            }
            if (match != null) return match
        }

        return apkAssets.firstOrNull {
            it.optString("name", "").contains("universal", ignoreCase = true)
        } ?: apkAssets[0]
    }

    private fun resolveExpectedSha256(apkAsset: JSONObject, assets: JSONArray): String? {
        // 1. GitHub API native digest field: "sha256:<hex>"
        val digest = apkAsset.optString("digest", "")
        if (digest.startsWith("sha256:", ignoreCase = true)) {
            return digest.substringAfter(":").trim().lowercase().takeIf { it.length == 64 }
        }

        // 2. Companion .sha256 or sha256sums.txt asset
        val apkName = apkAsset.optString("name", "")
        var checksumUrl: String? = null
        for (i in 0 until assets.length()) {
            val obj = assets.optJSONObject(i) ?: continue
            val name = obj.optString("name", "")
            if (name.equals("$apkName.sha256", ignoreCase = true) ||
                name.equals("sha256sums.txt", ignoreCase = true)
            ) {
                checksumUrl = obj.optString("browser_download_url", "").takeIf { it.isNotBlank() }
                break
            }
        }
        if (checksumUrl == null) return null

        return try {
            val conn = openWithRedirects(checksumUrl)
            val text = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
            conn.disconnect()
            parseSha256FromText(text, apkName)
        } catch (_: Exception) {
            null
        }
    }

    private fun parseSha256FromText(text: String, apkName: String): String? {
        val hexRegex = Regex("\\b([a-fA-F0-9]{64})\\b")
        val lines = text.lines()
        for (line in lines) {
            if (apkName.isNotBlank() && line.contains(apkName, ignoreCase = true)) {
                val m = hexRegex.find(line)
                if (m != null) return m.groupValues[1].lowercase()
            }
        }
        return hexRegex.find(text)?.groupValues?.get(1)?.lowercase()
    }

    fun checkForUpdates(context: Context, force: Boolean): UpdateInfo {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val (currentVersion, _) = getAppVersionInfo(context)
        val skippedVersion = prefs.getString(KEY_SKIPPED_VERSION, null)
        val lastCheckedAt = prefs.getLong(KEY_LAST_CHECKED_AT, 0L)
        val cachedJson = prefs.getString(KEY_CACHED_JSON, null)
        val savedEtag = prefs.getString(KEY_ETAG, null)

        // Enforce cooldown for silent checks
        if (!force && lastCheckedAt > 0L && (System.currentTimeMillis() - lastCheckedAt) < SILENT_COOLDOWN_MS) {
            if (!cachedJson.isNullOrBlank()) {
                val cached = parseReleaseJson(cachedJson, currentVersion, skippedVersion, fromCache = true)
                if (cached != null) return cached
            }
            return noUpdateInfo(currentVersion, fromCache = true)
        }

        val url = URL(RELEASES_LATEST_URL)
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            setRequestProperty("Accept", "application/vnd.github+json")
            setRequestProperty("User-Agent", "Redirect/$currentVersion")
            if (!savedEtag.isNullOrBlank()) {
                setRequestProperty("If-None-Match", savedEtag)
            }
        }

        return try {
            val code = conn.responseCode
            when (code) {
                HttpURLConnection.HTTP_NOT_MODIFIED -> {
                    prefs.edit().putLong(KEY_LAST_CHECKED_AT, System.currentTimeMillis()).apply()
                    if (!cachedJson.isNullOrBlank()) {
                        parseReleaseJson(cachedJson, currentVersion, skippedVersion, fromCache = true)
                            ?: noUpdateInfo(currentVersion, fromCache = true)
                    } else {
                        noUpdateInfo(currentVersion, fromCache = true)
                    }
                }

                HttpURLConnection.HTTP_OK -> {
                    val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
                    val newEtag = conn.getHeaderField("ETag")
                    val editor = prefs.edit()
                        .putString(KEY_CACHED_JSON, body)
                        .putLong(KEY_LAST_CHECKED_AT, System.currentTimeMillis())
                    if (!newEtag.isNullOrBlank()) {
                        editor.putString(KEY_ETAG, newEtag)
                    }
                    editor.apply()

                    parseReleaseJson(body, currentVersion, skippedVersion, fromCache = false)
                        ?: noUpdateInfo(currentVersion, fromCache = false)
                }

                403, 429 -> throw Exception("GitHub API rate limit reached. Try again later.")
                else -> throw Exception("GitHub API error (HTTP $code).")
            }
        } finally {
            conn.disconnect()
        }
    }

    private fun parseReleaseJson(
        body: String,
        currentVersion: String,
        skippedVersion: String?,
        fromCache: Boolean
    ): UpdateInfo? {
        return try {
            val json = JSONObject(body)
            if (json.optBoolean("draft", false) || json.optBoolean("prerelease", false)) {
                return noUpdateInfo(currentVersion, fromCache)
            }

            val rawTag = json.optString("tag_name", "")
            val normalizedLatest = rawTag.trim().removePrefix("v").removePrefix("V")
            val releaseNotes = json.optString("body", "").trim()
            val htmlUrl = json.optString("html_url", FALLBACK_RELEASES_URL)
            val assets = json.optJSONArray("assets") ?: JSONArray()
            val apkAsset = selectApkAsset(assets, Build.SUPPORTED_ABIS)

            val hasUpdate = isNewerVersion(rawTag, currentVersion)
            val skipped = hasUpdate && normalizedLatest == skippedVersion
            val sha256 = if (hasUpdate && apkAsset != null) {
                resolveExpectedSha256(apkAsset, assets)
            } else {
                null
            }

            UpdateInfo(
                hasUpdate = hasUpdate,
                latestVersion = normalizedLatest.ifBlank { rawTag },
                currentVersion = currentVersion,
                downloadUrl = apkAsset?.optString("browser_download_url", "")?.takeIf { it.isNotBlank() },
                releaseNotes = releaseNotes,
                releasePageUrl = htmlUrl,
                assetSizeBytes = apkAsset?.optLong("size", 0L) ?: 0L,
                sha256Expected = sha256,
                skipped = skipped,
                fromCache = fromCache
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun noUpdateInfo(currentVersion: String, fromCache: Boolean) = UpdateInfo(
        hasUpdate = false,
        latestVersion = currentVersion,
        currentVersion = currentVersion,
        downloadUrl = null,
        releaseNotes = "",
        releasePageUrl = FALLBACK_RELEASES_URL,
        assetSizeBytes = 0L,
        sha256Expected = null,
        skipped = false,
        fromCache = fromCache
    )

    private fun openWithRedirects(startUrl: String): HttpURLConnection {
        var currentUrl = startUrl
        var redirects = 0
        while (redirects <= MAX_REDIRECTS) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                setRequestProperty("User-Agent", "Redirect/Updater")
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) throw Exception("Redirect missing Location header.")
                currentUrl = URL(URL(currentUrl), location).toString()
                redirects++
                continue
            }
            if (code != HttpURLConnection.HTTP_OK) {
                conn.disconnect()
                throw Exception("Download failed (HTTP $code).")
            }
            return conn
        }
        throw Exception("Too many redirects while downloading APK.")
    }

    fun cancelDownload() {
        cancelRequested.set(true)
    }

    fun getUpdatesDir(context: Context): File {
        val dir = File(context.cacheDir, UPDATES_SUBDIR)
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    fun downloadAndVerifyApk(
        context: Context,
        downloadUrl: String,
        version: String,
        sha256Expected: String?,
        onProgress: (percent: Int, downloadedBytes: Long, totalBytes: Long) -> Unit
    ): File {
        cancelRequested.set(false)
        val safeVersion = version.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val updatesDir = getUpdatesDir(context)
        val tmpFile = File(updatesDir, "update-$safeVersion.apk.tmp")
        val finalFile = File(updatesDir, "update-$safeVersion.apk")

        if (tmpFile.exists()) tmpFile.delete()

        val conn = openWithRedirects(downloadUrl)
        try {
            val totalBytes = conn.contentLengthLong.coerceAtLeast(0L)
            var downloaded = 0L
            var lastPercent = -1
            var lastEmitTime = 0L

            BufferedInputStream(conn.inputStream, 8192).use { input ->
                FileOutputStream(tmpFile).use { output ->
                    val buffer = ByteArray(8192)
                    while (true) {
                        if (cancelRequested.get()) {
                            throw Exception("Download cancelled.")
                        }
                        val read = input.read(buffer)
                        if (read == -1) break
                        output.write(buffer, 0, read)
                        downloaded += read

                        val percent = if (totalBytes > 0L) {
                            ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                        } else {
                            -1
                        }
                        val now = System.currentTimeMillis()
                        if ((percent >= 0 && percent >= lastPercent + 1) || (now - lastEmitTime) >= 50L) {
                            lastPercent = percent
                            lastEmitTime = now
                            val snapPct = percent
                            val snapDown = downloaded
                            mainHandler.post { onProgress(snapPct, snapDown, totalBytes) }
                        }
                    }
                    output.flush()
                }
            }

            if (totalBytes > 0L && downloaded != totalBytes) {
                throw Exception("Incomplete download ($downloaded / $totalBytes bytes).")
            }
            if (!tmpFile.exists() || tmpFile.length() <= 0L) {
                throw Exception("Downloaded APK file is empty.")
            }

            if (!sha256Expected.isNullOrBlank()) {
                val actualHash = computeSha256(tmpFile)
                if (!actualHash.equals(sha256Expected.trim(), ignoreCase = true)) {
                    tmpFile.delete()
                    throw Exception("SHA-256 verification failed. File deleted for safety.")
                }
            }

            if (finalFile.exists()) finalFile.delete()
            if (!tmpFile.renameTo(finalFile)) {
                tmpFile.copyTo(finalFile, overwrite = true)
                tmpFile.delete()
            }

            mainHandler.post { onProgress(100, downloaded, if (totalBytes > 0) totalBytes else downloaded) }
            setPendingApkPath(context, finalFile.absolutePath)
            return finalFile
        } catch (e: Exception) {
            if (tmpFile.exists()) tmpFile.delete()
            throw e
        } finally {
            conn.disconnect()
        }
    }

    private fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { fis ->
            val buffer = ByteArray(8192)
            while (true) {
                val read = fis.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    fun cleanupOldApks(context: Context) {
        try {
            val dir = File(context.cacheDir, UPDATES_SUBDIR)
            if (!dir.exists()) return
            val (currentVersion, _) = getAppVersionInfo(context)
            val files = dir.listFiles() ?: return
            for (file in files) {
                val name = file.name
                if (name.endsWith(".tmp")) {
                    file.delete()
                    continue
                }
                if (name.startsWith("update-") && name.endsWith(".apk")) {
                    val ver = name.removePrefix("update-").removeSuffix(".apk")
                    if (!isNewerVersion(ver, currentVersion)) {
                        file.delete()
                    }
                }
            }
        } catch (_: Exception) {
        }
    }

    fun canRequestPackageInstalls(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun openInstallPermissionSettings(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
    }

    fun installApk(context: Context, apkPath: String): Boolean {
        val updatesDir = getUpdatesDir(context).canonicalFile
        val apkFile = File(apkPath).canonicalFile
        // Security check: only install APKs stored inside cacheDir/updates/
        if (!apkFile.path.startsWith(updatesDir.path) || !apkFile.exists() || apkFile.length() <= 0L) {
            return false
        }
        if (!canRequestPackageInstalls(context)) {
            setPendingApkPath(context, apkFile.absolutePath)
            return false
        }

        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", apkFile)
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        clearPendingApkPath(context)
        return true
    }

    fun skipVersion(context: Context, version: String) {
        val normalized = version.trim().removePrefix("v").removePrefix("V")
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SKIPPED_VERSION, normalized)
            .apply()
    }

    fun getPendingApkPath(context: Context): String? {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_PENDING_APK_PATH, null)
    }

    fun setPendingApkPath(context: Context, path: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_PENDING_APK_PATH, path)
            .apply()
    }

    fun clearPendingApkPath(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_PENDING_APK_PATH)
            .apply()
    }
}
