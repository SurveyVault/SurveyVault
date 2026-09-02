import {
  collection, query, where, onSnapshot, addDoc, getDocs,
  orderBy, serverTimestamp, doc, runTransaction, limit
} from 'firebase/firestore';
import { db } from './firebase';

import { generateInvoiceId } from './invoiceService';

export const createServiceRequest = async ({
  clientId, clientName, client_id, phone,
  serviceType, service_type, message, token_amount,
  applicationDetails, locationDetails, attachments,
  paymentId, orderId, pendingPayment = false, initialStatus,
  assigned_subadmin_id, isDrawing, isRealEstate
}) => {
  const actualClientId = client_id || clientId;
  const actualServiceType = service_type || serviceType;
  const actualToken = token_amount !== undefined ? Number(token_amount) : 500;

  // Generate Request ID: REQ-YY-XXX
  const counterRef = doc(db, 'settings', 'counters');
  
  const request_id = await runTransaction(db, async (transaction) => {
    const counterDoc = await transaction.get(counterRef);
    const fullYear = new Date().getFullYear();
    const shortYear = String(fullYear).slice(-2);
    const counterKey = `requestCount_${fullYear}`;

    let newCount = 1;
    if (counterDoc.exists() && counterDoc.data()[counterKey] !== undefined) {
      newCount = counterDoc.data()[counterKey] + 1;
      transaction.update(counterRef, { [counterKey]: newCount });
    } else {
      transaction.set(counterRef, { [counterKey]: newCount }, { merge: true });
    }
    return `REQ-${shortYear}-${String(newCount).padStart(3, '0')}`;
  });

  const isExpert = actualServiceType === 'call_experts';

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

  let invRefId = null;

  if (actualToken > 0) {
    // Generate Invoice ID
    const invoice_id = await generateInvoiceId();

    // 2. Create the Invoice for Token
    const invRef = await addDoc(collection(db, 'invoices'), {
      invoice_id,
      request_id,
      client_id: actualClientId,
      client_name: clientName,
      client_phone: phone,
      invoice_type: 'advance',
      payment_stage: 'token',
      token_amount: actualToken,
      taxable_amount: actualToken,
      cgst_percent: 0,
      sgst_percent: 0,
      cgst_amount: 0,
      sgst_amount: 0,
      round_off: 0,
      total_amount: actualToken,
      advance_paid: pendingPayment ? 0 : actualToken,
      paid_amount: pendingPayment ? 0 : actualToken,
      balance_due: pendingPayment ? actualToken : 0,
      payment_status: pendingPayment ? 'pending' : 'paid',
      status: pendingPayment ? 'partial' : 'paid',
      notes: isExpert ? 'Payment for Expert Consultation' : 'Token paid during service request',
      items: [{ description: isExpert ? 'Expert Consultation Fee' : 'Token Advance for ' + actualServiceType, qty: 1, rate: actualToken }],
      created_at: serverTimestamp(),
      request_date,
      request_time,
    });
    invRefId = invRef.id;
  }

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
        storage_path: att.storage_path || '',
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
    const { getDoc, doc } = await import('firebase/firestore');
    const userDoc = await getDoc(doc(db, 'users', actualClientId));
    const blsId = userDoc.exists() && userDoc.data().client_id ? userDoc.data().client_id : '';
    const displayName = blsId ? `${clientName} (${blsId})` : clientName;

    const adminSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'admin')));
    const promises = adminSnap.docs.map(adminDoc => 
      addDoc(collection(db, 'notifications'), {
        userId: adminDoc.id,
        title: isExpert ? 'New Expert Consultation Booking' : (isDrawing ? 'New Drawing Request' : isRealEstate ? 'New Real Estate Request' : 'New Service Request & Payment'),
        message: isExpert
          ? `${displayName} booked an Expert Consultation and paid ₹${actualToken}.`
          : (isDrawing 
              ? `${displayName} requested a Drawing Service (ID: ${request_id}).`
              : isRealEstate
                ? `${displayName} requested a Real Estate Service (ID: ${request_id}).`
                : `${displayName} requested ${actualServiceType} (ID: ${request_id}) and paid ₹${actualToken} token.`),
        read: false,
        createdAt: serverTimestamp()
      })
    );
    await Promise.all(promises);
  } catch (err) {
    console.error("Failed to notify admins:", err);
  }

  return { request_id, invoice_id: invRefId, req_doc_id: reqRef.id };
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