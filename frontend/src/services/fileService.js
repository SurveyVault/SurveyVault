import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from './firebase';

export const subscribeToClientFiles = (clientId, callback) => {
  const q = query(
    collection(db, 'files'),
    where('client_id', '==', clientId),
    orderBy('timestamp', 'desc')
  );
  return onSnapshot(q, (snap) => {
    const files = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(files);
  });
};