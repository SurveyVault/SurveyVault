import { useState, useEffect } from 'react';
import { doc, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../services/firebase';

/**
 * useUser – Real-time listener for a specific user document.
 * Used when you need to track a user outside of AuthContext
 * (e.g., admin viewing a client's profile, or client viewing their own data).
 */
export default function useUser(uid) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!uid) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);

    const ref = doc(db, 'users', uid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setUser({ uid: snap.id, id: snap.id, ...snap.data() });
        } else {
          setUser(null);
        }
        setLoading(false);
      },
      (err) => {
        console.error('useUser error:', err);
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [uid]);

  /**
   * Update the user's profile.
   * Automatically sets profile_completed = true.
   */
  const updateProfile = async (data) => {
    if (!uid) throw new Error('No UID provided');
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      ...data,
      profile_completed: true,
      updated_at: serverTimestamp(),
    });
  };

  /**
   * Update just the user's account status.
   */
  const updateStatus = async (status) => {
    if (!uid) throw new Error('No UID provided');
    const ref = doc(db, 'users', uid);
    const update = { status };
    if (status === 'blocked') {
      update.blocked_at = new Date().toISOString();
    }
    await updateDoc(ref, update);
  };

  return { user, loading, error, updateProfile, updateStatus };
}
