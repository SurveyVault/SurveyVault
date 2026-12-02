import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';
import { buildAllocationPayload } from './allocationPayload';

export const createTokenInvoice = async (requestDocId) => {
  const fn = httpsCallable(functions, 'createTokenInvoice');
  const { data } = await fn({ request_id: requestDocId });
  return data;
};

export const createSubscriptionInvoice = async (subscriptionId) => {
  const fn = httpsCallable(functions, 'createSubscriptionInvoice');
  const { data } = await fn({ subscription_id: subscriptionId });
  return data;
};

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

export const generateInvoiceId = async (idempotencyKey) => {
  const allocate = httpsCallable(functions, 'allocateSequentialId');
  const { data } = await allocate(buildAllocationPayload('invoice', idempotencyKey));
  return data.id;
};