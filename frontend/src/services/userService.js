import { doc, updateDoc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db, auth } from './firebase';

/**
 * Subscribe to real-time user profile changes.
 *
 * Handles ERR_BLOCKED_BY_CLIENT and other network errors gracefully:
 * - Ad blockers / Brave Shields can interrupt Firestore WebSocket connections
 * - The error is logged once but does NOT crash the app
 * - The subscription simply becomes inactive until the user refreshes
 *
 * @param {string} uid - Firebase Auth UID
 * @param {Function} callback - Called with user data object on each update
 * @returns {Function} Unsubscribe function
 */
export const subscribeToUser = (uid, callback) => {
  console.log(`[TRACE] subscribeToUser: uid=${uid}`);
  const ref = doc(db, 'users', uid);

  const unsubscribe = onSnapshot(
    ref,
    (snap) => {
      console.log(`[TRACE] subscribeToUser: Snapshot received for ${uid}, exists=${snap.exists()}`);
      if (snap.exists()) {
        const data = snap.data();
        callback({ uid: snap.id, ...data, role: data.role || 'client' });
      }
    },
    (error) => {
      if (error.code === 'permission-denied') {
        console.log('[UserService] Listener permission denied (expected during logout).');
        return;
      }
      // ERR_BLOCKED_BY_CLIENT: AdBlock / Brave is blocking Firestore connections.
      // This is a browser environment issue — log once, do not crash or retry.
      if (
        error.message?.includes('ERR_BLOCKED_BY_CLIENT') ||
        error.code === 'unavailable' ||
        error.code === 'failed-precondition'
      ) {
        console.warn(
          '[UserService] Firestore listener interrupted (possibly blocked by an ad blocker or browser extension). ' +
          'Real-time profile updates are unavailable. The app will continue using cached data.'
        );
      } else {
        console.error('[UserService] Firestore listener error:', error.code, error.message);
      }
      // Return a no-op — the subscription is dead but the app keeps running
    }
  );

  return unsubscribe;
};

export const updateUserProfile = async (uid, data) => {
  const ref = doc(db, 'users', uid);
  // Sanitize: remove undefined/null values Firestore cannot serialize
  const sanitized = Object.fromEntries(
    Object.entries({ ...data, profile_completed: true })
      .filter(([, v]) => v !== undefined && v !== null)
  );
  await updateDoc(ref, sanitized);
};

export const issuePhoneIdentifierProof = async (phone) => {
  const functions = getFunctions(auth.app, 'asia-south1');
  const issueFn = httpsCallable(functions, 'issueIdentifierChangeProof');
  const result = await issueFn({ identifierType: 'phone', identifier: phone });
  return result.data;
};

export const updateUserIdentifiers = async (newPhone, newEmail, verificationProofs = {}) => {
  const functions = getFunctions(auth.app, 'asia-south1');
  const updateFn = httpsCallable(functions, 'updateUserIdentifiers');
  const result = await updateFn({ newPhone, newEmail, verificationProofs });
  return result.data;
};