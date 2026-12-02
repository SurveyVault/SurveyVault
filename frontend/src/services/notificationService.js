import {
  collection, query, where, onSnapshot,
  doc, updateDoc, writeBatch, limit
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';
import { buildNotificationCallablePayload } from './notificationPayload';
import { sortNotificationsDesc } from './notificationSort';

/**
 * Subscribe to real-time notifications for a user.
 * @param {string} userId
 * @param {function} callback - receives array of notification objects
 * @returns unsubscribe function
 */
export const subscribeToNotifications = (userId, callback) => {
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', userId),
    limit(50)
  );

  return onSnapshot(q, (snap) => {
    const notifs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(sortNotificationsDesc(notifs));
  }, (err) => {
    console.error("Notifications subscription error:", err);
  });
};

/**
 * Mark a single notification as read.
 * @param {string} notifId
 */
export const markNotificationRead = async (notifId) => {
  await updateDoc(doc(db, 'notifications', notifId), { read: true });
};

/**
 * Mark ALL notifications for a user as read (batch operation).
 * @param {string[]} notifIds - array of notification doc IDs
 */
export const markAllNotificationsRead = async (notifIds) => {
  if (!notifIds.length) return;
  const batch = writeBatch(db);
  notifIds.forEach((id) => {
    batch.update(doc(db, 'notifications', id), { read: true });
  });
  await batch.commit();
};

/**
 * Delete ALL notifications for a user (batch operation).
 * @param {string[]} notifIds - array of notification doc IDs
 */
export const deleteAllNotifications = async (notifIds) => {
  if (!notifIds.length) return;
  const batch = writeBatch(db);
  notifIds.forEach((id) => {
    batch.delete(doc(db, 'notifications', id));
  });
  await batch.commit();
};

/**
 * Create a notification document in Firestore.
 * Used client-side for immediate notifications (e.g., service request created).
 * @param {object} param0
 */
export const createNotification = async (payload = {}) => {
  const callable = httpsCallable(functions, 'createNotification');
  const { data } = await callable(buildNotificationCallablePayload(payload));
  return data;
};

/**
 * Notification types enum for consistent usage across the app.
 */
export const NOTIFICATION_TYPES = {
  FILE_UPLOADED:           'file_uploaded',
  INVOICE_ADDED:           'invoice_added',
  PAYMENT_RECEIVED:        'payment_received',
  ACCOUNT_BLOCKED:         'account_blocked',
  ACCOUNT_DELETE_WARNING:  'account_delete_warning',
  SERVICE_REQUEST_CREATED: 'service_request_created',
  STATUS_CHANGED:          'status_changed',
};
