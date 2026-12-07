package com.paycycle.app.notifications

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class PayCycleNotificationListenerService : NotificationListenerService() {
    companion object {
        private val WATCHED_PACKAGES = setOf(
            "com.google.android.apps.nbu.paisa.user", // Google Pay
            "com.phonepe.app",                         // PhonePe
            "net.one97.paytm",                         // Paytm
            "com.grofers.customerapp",                 // Blinkit
            "in.amazon.mShop.android.shopping",        // Amazon India
            "in.swiggy.android",                       // Swiggy
            "com.application.zomato",                  // Zomato
            "com.zeptoconsumerapp",                    // Zepto
            "com.google.android.apps.messaging",       // Google Messages (Bank SMS)
            "com.android.mms"                          // Default SMS
        )
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val notification = sbn?.notification ?: return
        val pkg = sbn.packageName ?: return
        if (!WATCHED_PACKAGES.contains(pkg)) return

        val extras = notification.extras ?: return
        val title = extras.getCharSequence("android.title")?.toString() ?: ""
        val text = extras.getCharSequence("android.text")?.toString()
            ?: extras.getCharSequence("android.bigText")?.toString()
            ?: ""

        if (text.isBlank()) return

        PayCycleNotificationModule.emitNotificationEvent(
            packageName = pkg,
            title = title,
            text = text,
            timestampMs = sbn.postTime
        )
    }
}
