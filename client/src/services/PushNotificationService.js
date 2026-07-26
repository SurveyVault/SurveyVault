import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { doc, setDoc, arrayUnion, arrayRemove, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

/**
 * PushNotificationService
 * Handles registration and listening for push notifications.
 */
class PushNotificationService {
  /**
   * Initialize push notifications.
   * Requests permissions and registers the device.
   * @param {string} userId - The current user's UID to save the token.
   */
  async init(userId) {
    if (Capacitor.getPlatform() === 'web') {
      console.log('[Push] Push notifications not supported on web.');
      return;
    }

    if (!userId) {
      console.warn('[Push] Cannot initialize without userId');
      return;
    }

    try {
      // 1. Clean up old listeners to prevent duplicates
      await PushNotifications.removeAllListeners();

      // 2. Request permissions
      let permStatus = await PushNotifications.checkPermissions();
      if (permStatus.receive === 'prompt') {
        permStatus = await PushNotifications.requestPermissions();
      }

      if (permStatus.receive !== 'granted') {
        console.warn('[Push] Permission not granted.');
        return;
      }

      // 3. Create Notification Channel (Required for Android 8.0+)
      if (Capacitor.getPlatform() === 'android') {
        try {
          await PushNotifications.createChannel({
            id: 'surveyvault_default',
            name: 'SurveyVault Notifications',
            description: 'General notifications from SurveyVault',
            importance: 5,
            visibility: 1,
            sound: 'default',
            vibration: true
          });
          console.log('[Push] Notification channel created');
        } catch (err) {
          console.warn('[Push] Failed to create channel:', err);
        }
      }

      // 4. Register with FCM
      await PushNotifications.register();

      // 4. Listen for registration success (provides the token)
      PushNotifications.addListener('registration', async (token) => {
        console.log('[Push] Token registration success:', token.value);
        localStorage.setItem('fcm_token', token.value);
        await this.saveTokenToFirestore(userId, token.value);
      });

      // 5. Listen for registration errors
      PushNotifications.addListener('registrationError', (error) => {
        console.error('[Push] Registration error:', error.error);
      });

      // 6. Listen for incoming notifications (while app is in foreground)
      PushNotifications.addListener('pushNotificationReceived', (notification) => {
        console.log('[Push] Notification received in foreground:', notification);
      });

      // 7. Listen for notification actions (user tapped on notification)
      PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
        console.log('[Push] Action performed on notification:', notification);
      });

      console.log('[Push] Service initialized for user:', userId);
    } catch (e) {
      console.error('[Push] Initialization failed:', e);
    }
  }

  /**
   * Save the FCM token to the user's document in Firestore.
   */
  async saveTokenToFirestore(userId, token) {
    try {
      const userRef = doc(db, 'users', userId);
      await setDoc(userRef, {
        fcmTokens: arrayUnion(token),
        lastUsedToken: token,
        updated_at: serverTimestamp()
      }, { merge: true });
      console.log('[Push] Token saved to Firestore.');
    } catch (e) {
      console.error('[Push] Failed to save token:', e);
    }
  }

  /**
   * Remove all listeners.
   */
  async removeListeners() {
    if (Capacitor.getPlatform() !== 'web') {
      await PushNotifications.removeAllListeners();
    }
  }

  /**
   * Remove the current FCM token from the user's document upon logout.
   */
  async removeTokenFromFirestore(userId) {
    if (Capacitor.getPlatform() === 'web') return;
    if (!userId) return;

    try {
      const token = localStorage.getItem('fcm_token');
      if (token) {
         const userRef = doc(db, 'users', userId);
         await updateDoc(userRef, {
           fcmTokens: arrayRemove(token)
         });
         localStorage.removeItem('fcm_token');
         console.log('[Push] Token removed from Firestore on logout.');
      }
    } catch (e) {
      console.warn('[Push] Error in removeTokenFromFirestore', e);
    }
  }
}

export default new PushNotificationService();
