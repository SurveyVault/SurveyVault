import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Subscribe to active offers (real-time).
 *
 * Uses ONLY the where() filter to avoid requiring a composite index.
 * Sort is done client-side by created_at descending.
 * Once `firebase deploy --only firestore` is run with the composite index
 * for (is_active ASC, created_at DESC), orderBy can be re-added server-side.
 */
export const subscribeToActiveOffers = (callback) => {
  // Simple query — no composite index required
  const q = query(
    collection(db, 'offers'),
    where('is_active', '==', true)
  );
  return onSnapshot(q, (snap) => {
    const offers = snap.docs
      .map((d) => ({ id: d.id, offer_id: d.id, ...d.data() }))
      // Sort newest-first client-side (avoids composite index requirement)
      .sort((a, b) => {
        const tA = a.created_at?.toMillis?.() ?? 0;
        const tB = b.created_at?.toMillis?.() ?? 0;
        return tB - tA;
      });
    callback(offers);
  });
};

/**
 * Subscribe to ALL offers — admin dashboard use.
 * orderBy('created_at') alone requires no composite index (single-field).
 */
export const subscribeToAllOffers = (callback) => {
  const q = query(collection(db, 'offers'), orderBy('created_at', 'desc'));
  return onSnapshot(q, (snap) => {
    const offers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(offers);
  });
};