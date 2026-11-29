package com.mataka.royaclub

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

class AppUpdaterModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "AppUpdater"

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for React Native NativeEventEmitter compatibility.
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for React Native NativeEventEmitter compatibility.
    }

    @ReactMethod
    fun getVersionInfo(promise: Promise) {
        try {
            val pm = reactApplicationContext.packageManager
            val pkgName = reactApplicationContext.packageName
            val pkgInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(pkgName, PackageManager.PackageInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(pkgName, 0)
            }
            val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pkgInfo.longVersionCode.toInt()
            } else {
                @Suppress("DEPRECATION")
                pkgInfo.versionCode
            }
            val map = Arguments.createMap().apply {
                putInt("versionCode", code)
                putString("versionName", pkgInfo.versionName ?: "1.0")
            }
            promise.resolve(map)
        } catch (err: Exception) {
            promise.reject("VERSION_INFO_ERROR", err.message, err)
        }
    }

    @ReactMethod
    fun downloadAndInstallApk(
        downloadUrl: String,
        fileName: String,
        expectedSha256: String,
        promise: Promise
    ) {
        thread(start = true) {
            var connection: HttpURLConnection? = null
            try {
                val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
                    .let { if (it.endsWith(".apk", ignoreCase = true)) it else "$it.apk" }
                val updatesDir = File(reactApplicationContext.cacheDir, "updates").apply {
                    if (!exists()) mkdirs()
                }
                val targetFile = File(updatesDir, safeName)
                val normalizedExpected = expectedSha256.trim().lowercase()

                val cachedMatches = targetFile.isFile &&
                    targetFile.length() > 0L &&
                    (normalizedExpected.isEmpty() || sha256Hex(targetFile) == normalizedExpected)

                if (!cachedMatches) {
                    val tempFile = File(updatesDir, "$safeName.part")
                    if (tempFile.exists()) tempFile.delete()

                    val url = URL(downloadUrl)
                    connection = (url.openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 15_000
                        readTimeout = 30_000
                        instanceFollowRedirects = true
                        connect()
                    }
                    val status = connection.responseCode
                    if (status !in 200..299) {
                        throw IllegalStateException("Download failed with HTTP $status")
                    }

                    val totalBytes = connection.contentLengthLong
                    val digest = MessageDigest.getInstance("SHA-256")
                    var downloaded = 0L
                    var lastEmittedPct = -1

                    connection.inputStream.use { input ->
                        FileOutputStream(tempFile).use { output ->
                            val buffer = ByteArray(16 * 1024)
                            while (true) {
                                val read = input.read(buffer)
                                if (read <= 0) break
                                output.write(buffer, 0, read)
                                digest.update(buffer, 0, read)
                                downloaded += read
                                val pct = if (totalBytes > 0L) {
                                    ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                } else {
                                    0
                                }
                                if (pct != lastEmittedPct) {
                                    lastEmittedPct = pct
                                    emitProgress(pct, downloaded, totalBytes)
                                }
                            }
                            output.flush()
                        }
                    }

                    val actualHash = digest.digest().joinToString("") { "%02x".format(it) }
                    if (normalizedExpected.isNotEmpty() && actualHash != normalizedExpected) {
                        tempFile.delete()
                        throw IllegalStateException("Downloaded APK checksum mismatch.")
                    }

                    if (targetFile.exists()) targetFile.delete()
                    if (!tempFile.renameTo(targetFile)) {
                        throw IllegalStateException("Could not prepare downloaded APK.")
                    }
                }

                emitProgress(100, targetFile.length(), targetFile.length())

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                    !reactApplicationContext.packageManager.canRequestPackageInstalls()
                ) {
                    val settingsIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${reactApplicationContext.packageName}")
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    reactApplicationContext.startActivity(settingsIntent)
                    promise.reject(
                        "INSTALL_PERMISSION_REQUIRED",
                        "Please allow 'Install unknown apps' for Royal Club, then tap Update again."
                    )
                    return@thread
                }

                val apkUri = FileProvider.getUriForFile(
                    reactApplicationContext,
                    "${reactApplicationContext.packageName}.fileprovider",
                    targetFile
                )
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(apkUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                reactApplicationContext.startActivity(installIntent)
                promise.resolve(null)
            } catch (err: Exception) {
                promise.reject("APP_UPDATE_ERROR", err.message ?: "Failed to update app.", err)
            } finally {
                connection?.disconnect()
            }
        }
    }

    private fun sha256Hex(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buffer = ByteArray(16 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun emitProgress(progress: Int, bytesRead: Long, totalBytes: Long) {
        if (!reactApplicationContext.hasActiveReactInstance()) return
        val payload = Arguments.createMap().apply {
            putInt("progress", progress)
            putDouble("bytesRead", bytesRead.toDouble())
            putDouble("totalBytes", totalBytes.toDouble())
        }
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("AppUpdateProgress", payload)
    }
}
