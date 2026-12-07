const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Expo Config Plugin registering PayCycleNotificationListenerService
 * in AndroidManifest.xml during `npx expo prebuild --platform android`.
 */
module.exports = function withAndroidNotificationListener(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    const application = manifest.application?.[0];
    if (!application) return modConfig;

    application.service = application.service || [];
    const serviceName =
      'com.paycycle.app.notifications.PayCycleNotificationListenerService';
    const alreadyExists = application.service.some(
      (s) => s.$?.['android:name'] === serviceName
    );

    if (!alreadyExists) {
      application.service.push({
        $: {
          'android:name': serviceName,
          'android:label': 'PayCycle Transaction Auto-Capture',
          'android:permission':
            'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name':
                    'android.service.notification.NotificationListenerService',
                },
              },
            ],
          },
        ],
      });
    }

    return modConfig;
  });
};
