import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from './firebase';

export const subscribeToClientInvoices = (clientId, callback) => {
  const q = query(
    collection(db, 'invoices'),
    where('client_id', '==', clientId),
    orderBy('created_at', 'desc')
  );
  return onSnapshot(q, (snap) => {
    const invoices = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(invoices);
  }, (err) => {
    console.error(`[InvoiceService] Subscription error for client ${clientId}:`, err);
    callback([]); // Return empty array on error to prevent UI hanging
  });
};