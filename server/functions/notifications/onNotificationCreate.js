const functions = require('firebase-functions');
const admin = require('firebase-admin');

// Ensure admin is initialized only if it hasn't been already
if (!admin.apps.length) {
  admin.initializeApp();
}


/**
 * Cloud Function: onNotificationCreate
 * 
 * Triggers when a new document is written to the 'notifications' collection.
 * Looks up the user's FCM tokens from their Firestore profile and sends
 * a push notification to all their registered devices.
 * 
 * This is what makes notifications appear in the phone's notification tray
 * even when the app is closed/backgrounded.
 */
exports.onNotificationCreate = functions
  .region('asia-south1')
  .firestore
  .document('notifications/{notificationId}')
  .onCreate(async (snap, context) => {
    const notification = snap.data();
    const userId = notification.userId;

    if (!userId) {
      console.log('[FCM] No userId on notification, skipping push.');
      return null;
    }

    try {
      // 1. Get the user's FCM tokens
      const userDoc = await admin.firestore().collection('users').doc(userId).get();
      
      if (!userDoc.exists) {
        console.log(`[FCM] User ${userId} not found in Firestore, skipping push.`);
        return null;
      }

      const userData = userDoc.data();
      const tokens = userData.fcmTokens || [];
      const lastToken = userData.lastUsedToken;

      // Build a deduplicated list of tokens
      const allTokens = [...new Set([...tokens, lastToken].filter(Boolean))];

      if (allTokens.length === 0) {
        console.log(`[FCM] No FCM tokens for user ${userId}, skipping push.`);
        return null;
      }

      // 2. Build the FCM message payload
      const message = {
        notification: {
          title: notification.title || 'SurveyVault',
          body: notification.message || 'You have a new notification',
        },
        data: {
          notificationId: context.params.notificationId,
          type: notification.type || 'general',
          link: notification.link || '/',
          click_action: 'FLUTTER_NOTIFICATION_CLICK', // For Android deep linking
        },
        android: {
          priority: 'high',
          notification: {
            channelId: 'surveyvault_default',
            icon: 'ic_notification',
            color: '#f59e0b', // Amber brand color
            sound: 'default',
          },
        },
      };

      // 3. Send to all tokens
      console.log(`[FCM] Sending push to ${allTokens.length} token(s) for user ${userId}`);
      
      const response = await admin.messaging().sendEachForMulticast({
        tokens: allTokens,
        ...message,
      });

      // 4. Clean up invalid tokens
      const invalidTokens = [];
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const errorCode = resp.error?.code;
          console.error(`[FCM] Token ${idx} failed:`, errorCode, resp.error?.message);
          
          // Remove tokens that are no longer valid
          if (
            errorCode === 'messaging/invalid-registration-token' ||
            errorCode === 'messaging/registration-token-not-registered'
          ) {
            invalidTokens.push(allTokens[idx]);
          }
        }
      });

      // Remove invalid tokens from Firestore
      if (invalidTokens.length > 0) {
        console.log(`[FCM] Removing ${invalidTokens.length} invalid token(s) for user ${userId}`);
        await admin.firestore().collection('users').doc(userId).update({
          fcmTokens: admin.firestore.FieldValue.arrayRemove(...invalidTokens),
        });
      }

      console.log(`[FCM] Push sent: ${response.successCount} success, ${response.failureCount} failure`);
      return null;

    } catch (error) {
      console.error('[FCM] Error sending push notification:', error);
      return null;
    }
  });
