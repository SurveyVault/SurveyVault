import { useState, useEffect } from 'react';
import {
  collection, query, where, onSnapshot, orderBy,
} from 'firebase/firestore';
import { db } from '../services/firebase';

/**
 * useFiles – Real-time listener for a client's files.
 * Enforces visibility rules:
 *   - Files uploaded by client  → always visible
 *   - Files uploaded by admin   → ONLY if clientStatus === 'active'
 */
export default function useFiles(clientId, clientStatus) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!clientId) {
      setFiles([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const q = query(
      collection(db, 'files'),
      where('client_id', '==', clientId),
      orderBy('timestamp', 'desc')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        // Apply visibility filter based on client status
        const visible = all.filter((f) => {
          if (f.uploadedBy === 'admin') {
            // Admin-uploaded files: only accessible when ACTIVE
            return clientStatus === 'active';
          }
          // Client-uploaded files: always visible
          return true;
        });

        setFiles(visible);
        setLoading(false);
      },
      (err) => {
        console.error('useFiles error:', err);
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [clientId, clientStatus]);

  // canDownload: only ACTIVE clients can download
  const canDownload = clientStatus === 'active';

  return { files, loading, error, canDownload };
}
