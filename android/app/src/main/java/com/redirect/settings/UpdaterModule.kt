package com.redirect.settings

import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.Executors

class UpdaterModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val executor = Executors.newSingleThreadExecutor()

    init {
        instance = this
    }

    override fun getName(): String = "UpdaterModule"

    @ReactMethod
    fun getAppVersion(promise: Promise) {
        try {
            val (versionName, versionCode) = UpdateManager.getAppVersionInfo(reactContext)
            val abis = Arguments.createArray()
            for (abi in Build.SUPPORTED_ABIS) {
                abis.pushString(abi)
            }
            val map = Arguments.createMap().apply {
                putString("versionName", versionName)
                putDouble("versionCode", versionCode.toDouble())
                putArray("supportedAbis", abis)
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("VERSION_ERROR", e.message)
        }
    }

    @ReactMethod
    fun checkForUpdates(force: Boolean, promise: Promise) {
        executor.execute {
            try {
                val info = UpdateManager.checkForUpdates(reactContext, force)
                val map = Arguments.createMap().apply {
                    putBoolean("hasUpdate", info.hasUpdate)
                    putString("latestVersion", info.latestVersion)
                    putString("currentVersion", info.currentVersion)
                    putString("downloadUrl", info.downloadUrl)
                    putString("releaseNotes", info.releaseNotes)
                    putString("releasePageUrl", info.releasePageUrl)
                    putDouble("assetSizeBytes", info.assetSizeBytes.toDouble())
                    putString("sha256Expected", info.sha256Expected)
                    putBoolean("skipped", info.skipped)
                    putBoolean("fromCache", info.fromCache)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("CHECK_ERROR", e.message)
            }
        }
    }

    @ReactMethod
    fun downloadUpdate(
        downloadUrl: String,
        version: String,
        sha256Expected: String?,
        promise: Promise
    ) {
        executor.execute {
            try {
                val file = UpdateManager.downloadAndVerifyApk(
                    context = reactContext,
                    downloadUrl = downloadUrl,
                    version = version,
                    sha256Expected = sha256Expected?.takeIf { it.isNotBlank() }
                ) { percent, downloaded, total ->
                    val params = Arguments.createMap().apply {
                        putInt("percent", percent)
                        putDouble("downloadedBytes", downloaded.toDouble())
                        putDouble("totalBytes", total.toDouble())
                    }
                    emitEvent("onUpdateProgress", params)
                }
                promise.resolve(file.absolutePath)
            } catch (e: Exception) {
                promise.reject("DOWNLOAD_ERROR", e.message)
            }
        }
    }

    @ReactMethod
    fun cancelDownload() {
        UpdateManager.cancelDownload()
    }

    @ReactMethod
    fun canRequestPackageInstalls(promise: Promise) {
        promise.resolve(UpdateManager.canRequestPackageInstalls(reactContext))
    }

    @ReactMethod
    fun requestInstallPermission(promise: Promise) {
        try {
            UpdateManager.openInstallPermissionSettings(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("PERM_ERROR", e.message)
        }
    }

    @ReactMethod
    fun installApk(apkPath: String, promise: Promise) {
        try {
            val started = UpdateManager.installApk(reactContext, apkPath)
            promise.resolve(started)
        } catch (e: Exception) {
            promise.reject("INSTALL_ERROR", e.message)
        }
    }

    @ReactMethod
    fun getPendingApkPath(promise: Promise) {
        promise.resolve(UpdateManager.getPendingApkPath(reactContext))
    }

    @ReactMethod
    fun clearPendingApkPath(promise: Promise) {
        UpdateManager.clearPendingApkPath(reactContext)
        promise.resolve(true)
    }

    @ReactMethod
    fun skipVersion(version: String, promise: Promise) {
        UpdateManager.skipVersion(reactContext, version)
        promise.resolve(true)
    }

    @ReactMethod
    fun cleanupOldApks(promise: Promise) {
        executor.execute {
            UpdateManager.cleanupOldApks(reactContext)
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun scheduleBackgroundCheck(promise: Promise) {
        UpdateCheckJobService.schedule(reactContext)
        promise.resolve(true)
    }

    @ReactMethod
    fun consumeUpdateTrigger(promise: Promise) {
        val triggered = pendingUpdateTrigger
        pendingUpdateTrigger = false
        promise.resolve(triggered)
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for React Native NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for React Native NativeEventEmitter
    }

    private fun emitEvent(eventName: String, params: com.facebook.react.bridge.WritableMap) {
        try {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(eventName, params)
        } catch (_: Exception) {
        }
    }

    companion object {
        private var instance: UpdaterModule? = null
        @Volatile
        private var pendingUpdateTrigger: Boolean = false

        fun onUpdateTriggerFromIntent(isWarmStart: Boolean) {
            if (isWarmStart) {
                val mod = instance
                if (mod != null) {
                    val map = Arguments.createMap().apply { putBoolean("triggered", true) }
                    mod.emitEvent("onUpdateTrigger", map)
                    return
                }
            }
            pendingUpdateTrigger = true
        }
    }
}
