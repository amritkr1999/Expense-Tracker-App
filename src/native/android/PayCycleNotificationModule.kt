package com.paycycle.app.notifications

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class PayCycleNotificationModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    init {
        activeContext = reactContext
    }

    override fun getName(): String = "PayCycleNotificationModule"

    @ReactMethod
    fun isNotificationListenerEnabled(promise: Promise) {
        val enabledListeners = Settings.Secure.getString(
            reactContext.contentResolver,
            "enabled_notification_listeners"
        ) ?: ""
        val component = ComponentName(
            reactContext,
            PayCycleNotificationListenerService::class.java
        ).flattenToString()
        promise.resolve(enabledListeners.contains(component))
    }

    @ReactMethod
    fun openNotificationListenerSettings(promise: Promise) {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
        promise.resolve(null)
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for RN NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for RN NativeEventEmitter
    }

    companion object {
        @Volatile
        private var activeContext: ReactApplicationContext? = null

        fun emitNotificationEvent(
            packageName: String,
            title: String,
            text: String,
            timestampMs: Long
        ) {
            val ctx = activeContext ?: return
            if (!ctx.hasActiveReactInstance()) return

            val params = Arguments.createMap().apply {
                putString("packageName", packageName)
                putString("title", title)
                putString("text", text)
                putDouble("timestampMs", timestampMs.toDouble())
                putString(
                    "source",
                    if (packageName.contains("messaging") || packageName.contains("mms")) {
                        "AUTO_SMS"
                    } else {
                        "AUTO_NOTIFICATION"
                    }
                )
            }

            ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("onPayCycleFinancialNotification", params)
        }
    }
}
