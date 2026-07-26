import {
  collection, query, where, onSnapshot, orderBy,
  doc, updateDoc, addDoc, serverTimestamp, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';

/**
 * Subscribe to real-time notifications for a user.
 * @param {string} userId
 * @param {function} callback - receives array of notification objects
 * @returns unsubscribe function
 */
export const subscribeToNotifications = (userId, callback) => {
  const { limit } = require('firebase/firestore');
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', userId),
    limit(50)
  );

  return onSnapshot(q, (snap) => {
    const notifs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    // Sort manually to avoid requiring a composite index on userId + createdAt
    notifs.sort((a, b) => {
      const timeA = a.createdAt?.seconds || a.created_at?.seconds || 0;
      const timeB = b.createdAt?.seconds || b.created_at?.seconds || 0;
      return timeB - timeA;
    });
    callback(notifs);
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
export const createNotification = async ({
  userId,
  title,
  message,
  type = 'general',
}) => {
  await addDoc(collection(db, 'notifications'), {
    userId,
    title,
    message,
    type,
    read: false,
    is_read: false,
    createdAt: serverTimestamp(),
    created_at: serverTimestamp(),
  });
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
