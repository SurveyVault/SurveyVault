import {
  collection, query, where, onSnapshot, addDoc,
  orderBy, serverTimestamp, limit
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';
import { buildAllocationPayload } from './allocationPayload';

export const createServiceRequest = async ({
  clientId, clientName, client_id, phone,
  serviceType, service_type, subservice, message, token_amount,
  applicationDetails, locationDetails, attachments,
  paymentId, orderId, pendingPayment = false, initialStatus,
  assigned_subadmin_id, idempotencyKey, realEstate
}) => {
  const actualClientId = client_id || clientId;
  const actualServiceType = service_type || serviceType;
  const actualToken = token_amount !== undefined ? Number(token_amount) : 500;

  const allocate = httpsCallable(functions, 'allocateSequentialId');
  const { data: idData } = await allocate(buildAllocationPayload('request', idempotencyKey));
  const request_id = idData.id;

  const now = new Date();
  const request_date = now.toISOString().split('T')[0];
  const request_time = now.toTimeString().split(' ')[0];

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
    subservice: subservice || '',
    realEstate: realEstate || null,
    message: message || '',
    token_amount: Number(actualToken),
    applicationDetails: applicationDetails || null,
    locationDetails: locationDetails || null,
    attachments: attachments || [],
    paymentId: paymentId || '',
    orderId: orderId || '',
    status: initialStatus || (pendingPayment ? 'pending_payment' : 'pending'),
    created_at: serverTimestamp(),
    request_date,
    request_time,
    ...(assigned_subadmin_id ? { assigned_subadmin_id } : {})
  });

  // 2. Create Document Records in 'files' collection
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
        storage_path: att.storage_path || '',
        uploaded_by: 'client',
        uploadedBy: 'client',
        uploaded_by_uid: actualClientId,
        version_number: 1,
        status: 'approved'
      });
    });
    await Promise.all(filePromises);
  }

  return { request_id, req_doc_id: reqRef.id };
};


export const subscribeToClientRequests = (clientId, limitCount = 50, callback) => {
  const q = query(
    collection(db, 'service_requests'),
    where('client_id', '==', clientId),
    orderBy('created_at', 'desc'),
    limit(limitCount)
  );
  return onSnapshot(q, (snap) => {
    const requests = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(requests);
  }, (err) => {
    console.error(`[RequestService] Subscription error for client ${clientId}:`, err);
    callback([]);
  });
};