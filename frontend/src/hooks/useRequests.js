import { useState, useEffect } from 'react';
import {
  collection, query, where, onSnapshot, orderBy,
  doc, updateDoc, serverTimestamp, getDocs,
} from 'firebase/firestore';
import { db } from '../services/firebase';

/**
 * useRequests – Real-time listener for service requests.
 * If clientId is provided → returns requests for that client (client dashboard).
 * If clientId is null/undefined → returns ALL requests (admin dashboard).
 */
export default function useRequests(clientId = null) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);

    let q;
    if (clientId) {
      q = query(
        collection(db, 'service_requests'),
        where('client_id', '==', clientId),
        orderBy('created_at', 'desc')
      );
    } else {
      // Admin: all requests
      q = query(
        collection(db, 'service_requests'),
        orderBy('created_at', 'desc')
      );
    }

    const unsub = onSnapshot(
      q,
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setRequests(data);
        setLoading(false);
      },
      (err) => {
        console.error('useRequests error:', err);
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [clientId]);

  /**
   * Update the status of a service request.
   * @param {string} requestId
   * @param {'pending'|'contacted'|'converted'|'rejected'} status
   */
  const updateRequestStatus = async (requestId, status) => {
    const ref = doc(db, 'service_requests', requestId);
    await updateDoc(ref, {
      status,
      updated_at: serverTimestamp(),
    });
  };

  // Pending count (useful for admin badge)
  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  return { requests, loading, error, pendingCount, updateRequestStatus };
}
