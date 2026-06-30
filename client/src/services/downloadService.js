import {
  collection, addDoc, serverTimestamp,
  query, where, onSnapshot, orderBy,
} from 'firebase/firestore';
import { db } from './firebase';

/**
 * Log a file download event.
 * @param {object} param0
 *   userId    - UID of user who downloaded
 *   fileId    - Firestore file document ID
 *   fileName  - original file name (for display)
 *   clientId  - which client's file was downloaded
 */
export const logDownload = async ({ userId, fileId, fileName, clientId }) => {
  try {
    await addDoc(collection(db, 'download_logs'), {
      user_id:       userId,
      file_id:       fileId,
      file_name:     fileName || '',
      client_id:     clientId || '',
      downloaded_at: serverTimestamp(),
    });
  } catch (err) {
    // Non-critical — don't throw, just log
    console.warn('Download log failed:', err.message);
  }
};

/**
 * Subscribe to download logs for a specific file (admin view).
 * @param {string} fileId
 * @param {function} callback
 */
export const subscribeToFileDownloads = (fileId, callback) => {
  const q = query(
    collection(db, 'download_logs'),
    where('file_id', '==', fileId),
    orderBy('downloaded_at', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

/**
 * Subscribe to all download logs for a client (admin view).
 */
export const subscribeToClientDownloads = (clientId, callback) => {
  const q = query(
    collection(db, 'download_logs'),
    where('client_id', '==', clientId),
    orderBy('downloaded_at', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};
