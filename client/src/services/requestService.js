import {
  collection, query, where, onSnapshot, addDoc, getDocs,
  orderBy, serverTimestamp, doc, runTransaction
} from 'firebase/firestore';
import { db } from './firebase';

export const createServiceRequest = async ({
  clientId, clientName, client_id, phone,
  serviceType, service_type, message, token_amount,
  applicationDetails, locationDetails, attachments,
  paymentId, orderId
}) => {
  const actualClientId = client_id || clientId;
  const actualServiceType = service_type || serviceType;
  const actualToken = token_amount || 500;

  // Generate Request ID: SV-YYYY-000001
  const counterRef = doc(db, 'settings', 'counters');
  
  const request_id = await runTransaction(db, async (transaction) => {
    const counterDoc = await transaction.get(counterRef);
    let newCount = 1;
    if (counterDoc.exists()) {
      newCount = (counterDoc.data().requestCount || 0) + 1;
      transaction.update(counterRef, { requestCount: newCount });
    } else {
      transaction.set(counterRef, { requestCount: newCount }, { merge: true });
    }
    const year = new Date().getFullYear();
    return `SV-${year}-${String(newCount).padStart(6, '0')}`;
  });

  // 1. Create the Service Request
  const reqRef = await addDoc(collection(db, 'service_requests'), {
    request_id,
    client_id: actualClientId,
    clientId: actualClientId,
    client_name: clientName,
    clientName,
    phone,
    service_type: actualServiceType,
    serviceType: actualServiceType,
    message: message || '',
    token_amount: actualToken,
    applicationDetails: applicationDetails || null,
    locationDetails: locationDetails || null,
    attachments: attachments || [],
    paymentId: paymentId || '',
    orderId: orderId || '',
    status: 'pending',
    created_at: serverTimestamp(),
  });

  // 2. Create the Paid Invoice for Token
  await addDoc(collection(db, 'invoices'), {
    request_id,
    client_id: actualClientId,
    client_name: clientName,
    client_phone: phone,
    invoice_type: 'advance',
    payment_stage: 'token',
    token_amount: actualToken,
    total_amount: actualToken,
    advance_paid: actualToken,
    paid_amount: actualToken,
    balance_due: 0,
    payment_status: 'paid',
    status: 'paid',
    notes: 'Token paid during service request',
    items: [{ description: 'Token Advance for ' + actualServiceType, qty: 1, rate: actualToken }],
    created_at: serverTimestamp(),
  });

  // 2.5 Create Document Records in 'files' collection
  if (attachments && attachments.length > 0) {
    const filePromises = attachments.map(att => {
      const ext = att.name.split('.').pop().toLowerCase();
      return addDoc(collection(db, 'files'), {
        request_id,
        client_id: actualClientId,
        category: att.category || 'other',
        url: att.url,
        file_name: att.name,
        file_type: ext,
        mime_type: '',
        size: 0,
        timestamp: serverTimestamp(),
        storage_path: '', // Optional, or extract from url if needed
        uploaded_by: 'client',
        uploadedBy: 'client',
        uploaded_by_uid: actualClientId,
        version_number: 1
      });
    });
    await Promise.all(filePromises);
  }

  // 3. Notify all Admins
  try {
    const adminSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'admin')));
    const promises = adminSnap.docs.map(adminDoc => 
      addDoc(collection(db, 'notifications'), {
        userId: adminDoc.id,
        title: 'New Service Request & Payment',
        message: `${clientName} requested ${actualServiceType} (ID: ${request_id}) and paid ₹${actualToken} token.`,
        read: false,
        createdAt: serverTimestamp()
      })
    );
    await Promise.all(promises);
  } catch (err) {
    console.error("Failed to notify admins:", err);
  }
};


export const subscribeToClientRequests = (clientId, callback) => {
  const q = query(
    collection(db, 'service_requests'),
    where('client_id', '==', clientId),
    orderBy('created_at', 'desc')
  );
  return onSnapshot(q, (snap) => {
    const requests = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(requests);
  });
};