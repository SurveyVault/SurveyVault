import { collection, query, where, getDocs, writeBatch, doc } from 'firebase/firestore';
import { db, auth } from './firebase';

/**
 * Cleanup Service
 * Automatically deletes users whose status is 'new' and have been inactive for > 5 days.
 */
export async function runInactiveUserCleanup() {
  try {
    if (!auth.currentUser) return; // Prevent running if user is logged out

    const usersRef = collection(db, 'users');
    // Only query users who are 'new'
    const q = query(usersRef, where('status', '==', 'new'));
    const snapshot = await getDocs(q);

    if (snapshot.empty) return;

    const now = new Date();
    const batch = writeBatch(db);
    let deletedCount = 0;

    snapshot.forEach((userDoc) => {
      const data = userDoc.data();
      if (!data.created_at) return;

      const createdAtDate = data.created_at.toDate ? data.created_at.toDate() : new Date(data.created_at);
      const diffTime = Math.abs(now - createdAtDate);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays > 5) {
        // Delete from 'users' collection
        batch.delete(doc(db, 'users', userDoc.id));
        // Delete from 'auth_users' collection (which uses phone as ID)
        if (data.phone) {
          batch.delete(doc(db, 'auth_users', data.phone));
        }
        deletedCount++;
      }
    });

    if (deletedCount > 0) {
      await batch.commit();
      console.log(`[Cleanup Service] Deleted ${deletedCount} inactive 'new' user(s) older than 5 days.`);
    }

  } catch (error) {
    if (error.code === 'permission-denied') return; // Silent failure for non-admins
    console.error('[Cleanup Service] Failed to run inactive user cleanup:', error);
  }
}
