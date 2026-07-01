import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { doc, setDoc, arrayUnion } from 'firebase/firestore';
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

    try {
      // 1. Request permissions
      let permStatus = await PushNotifications.checkPermissions();
      if (permStatus.receive === 'prompt') {
        permStatus = await PushNotifications.requestPermissions();
      }

      if (permStatus.receive !== 'granted') {
        console.warn('[Push] Permission not granted.');
        return;
      }

      // 2. Register with FCM
      await PushNotifications.register();

      // 3. Listen for registration success (provides the token)
      PushNotifications.addListener('registration', async (token) => {
        console.log('[Push] Token:', token.value);
        await this.saveTokenToFirestore(userId, token.value);
      });

      // 4. Listen for registration errors
      PushNotifications.addListener('registrationError', (error) => {
        console.error('[Push] Registration error:', error.error);
      });

      // 5. Listen for incoming notifications (while app is in foreground)
      PushNotifications.addListener('pushNotificationReceived', (notification) => {
        console.log('[Push] Received:', notification);
        // You could trigger a local alert or update UI here
      });

      // 6. Listen for notification actions (user tapped on notification)
      PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
        console.log('[Push] Action performed:', notification);
        // Navigate to a specific page if needed
      });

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
        updatedAt: new Date().toISOString()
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
}

export default new PushNotificationService();
