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

export const generateInvoiceId = async () => {
  const { doc, runTransaction } = await import('firebase/firestore');
  const counterRef = doc(db, 'settings', 'counters');
  
  return await runTransaction(db, async (transaction) => {
    const counterDoc = await transaction.get(counterRef);
    const fullYear = new Date().getFullYear();
    const shortYear = String(fullYear).slice(-2);
    const counterKey = `invoiceCount_${fullYear}`;

    let newCount = 1;
    if (counterDoc.exists() && counterDoc.data()[counterKey] !== undefined) {
      newCount = counterDoc.data()[counterKey] + 1;
      transaction.update(counterRef, { [counterKey]: newCount });
    } else {
      transaction.set(counterRef, { [counterKey]: newCount }, { merge: true });
    }
    return `INV-${shortYear}-${String(newCount).padStart(3, '0')}`;
  });
};