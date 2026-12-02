'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { buildInvoiceNumber } = require('./invoiceNumber');

const { HttpsError } = functions.https;

if (!admin.apps.length) {
  admin.initializeApp();
}

function toPositiveNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

async function resolveTokenAmount(db, request) {
  const serviceId = request.service_type || request.serviceType;
  const [serviceSnap, paymentSnap, formSnap] = await Promise.all([
    serviceId ? db.collection('services').doc(serviceId).get() : Promise.resolve(null),
    db.collection('settings').doc('payment').get(),
    db.collection('settings').doc('service_request_form').get(),
  ]);

  const service = serviceSnap && serviceSnap.exists ? serviceSnap.data() : {};
  const payment = paymentSnap.exists ? paymentSnap.data() : {};
  const form = formSnap.exists ? formSnap.data() : {};

  const serviceToken = toPositiveNumber(service.tokenAmount ?? service.token_amount);
  const globalToken = toPositiveNumber(payment.global_token_amount ?? form.token_amount);
  const useGlobal = payment.use_global_token_amount !== false;
  const isExpert = serviceId === 'call_experts';

  let amount = 0;
  if (isExpert) {
    amount = serviceToken || globalToken;
  } else if (useGlobal) {
    amount = globalToken || serviceToken;
  } else {
    amount = serviceToken || globalToken;
  }

  if (!amount) {
    amount = toPositiveNumber(request.token_amount);
  }

  if (!amount) {
    throw new HttpsError('failed-precondition', 'No token amount is configured for this service.');
  }

  return { amount, serviceId, isExpert };
}

function matchesTokenInvoice(invoice) {
  return invoice &&
    invoice.status !== 'cancelled' &&
    (invoice.payment_stage === 'token' || invoice.invoice_type === 'advance');
}

async function findExistingTokenInvoice(db, requestDocId, requestNumber, clientId) {
  const byRequestIds = await db.collection('invoices')
    .where('request_ids', 'array-contains', requestDocId)
    .limit(10)
    .get();

  let match = byRequestIds.docs
    .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
    .find((invoice) => matchesTokenInvoice(invoice) && invoice.client_id === clientId);

  if (match) return match;

  if (requestNumber) {
    const byRequestNumber = await db.collection('invoices')
      .where('request_id', '==', requestNumber)
      .limit(10)
      .get();

    match = byRequestNumber.docs
      .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
      .find((invoice) => matchesTokenInvoice(invoice) && invoice.client_id === clientId);
  }

  return match || null;
}

exports.createTokenInvoice = async (data, context) => {
  if (!context.auth) {
    throw new HttpsError('unauthenticated', 'User must be logged in.');
  }

  const payload = data || {};
  const requestDocId = payload.request_id || payload.request_doc_id;
  if (!requestDocId || typeof requestDocId !== 'string' || requestDocId.includes('/')) {
    throw new HttpsError('invalid-argument', 'A valid request_id is required.');
  }

  const db = admin.firestore();
  const requestRef = db.collection('service_requests').doc(requestDocId);
  const requestSnap = await requestRef.get();

  if (!requestSnap.exists) {
    throw new HttpsError('not-found', 'Service request not found.');
  }

  const request = requestSnap.data();
  if (request.client_id !== context.auth.uid) {
    throw new HttpsError('permission-denied', 'You cannot create an invoice for this request.');
  }
  if (['completed', 'cancelled'].includes(request.status)) {
    throw new HttpsError('failed-precondition', 'This request can no longer be paid.');
  }

  const { amount, serviceId, isExpert } = await resolveTokenAmount(db, request);

  const existing = await findExistingTokenInvoice(
    db,
    requestDocId,
    request.request_id,
    context.auth.uid
  );
  if (existing) {
    return {
      invoice_id: existing.id,
      invoice_number: existing.invoice_id || '',
      invoice: existing,
      already_exists: true,
      already_paid: existing.status === 'paid' || Number(existing.balance_due || 0) <= 0,
    };
  }

  if (request.token_paid === true) {
    throw new HttpsError('already-exists', 'The token for this request has already been paid.');
  }

  const invoiceRef = db.collection('invoices').doc(`token_${requestDocId}`);
  const counterRef = db.collection('settings').doc('counters');

  try {
    const result = await db.runTransaction(async (transaction) => {
      const existingDoc = await transaction.get(invoiceRef);
      if (existingDoc.exists) {
        return { ref: invoiceRef, invoice: existingDoc.data(), created: false };
      }

      const freshRequestSnap = await transaction.get(requestRef);
      if (!freshRequestSnap.exists) {
        throw new HttpsError('not-found', 'Service request not found.');
      }
      const freshRequest = freshRequestSnap.data();
      if (freshRequest.client_id !== context.auth.uid) {
        throw new HttpsError('permission-denied', 'You cannot create an invoice for this request.');
      }
      if (freshRequest.token_paid === true) {
        throw new HttpsError('already-exists', 'The token for this request has already been paid.');
      }

      const counterSnap = await transaction.get(counterRef);
      const { counterKey, count, invoiceNumber } = buildInvoiceNumber(counterSnap);

      const invoice = {
        invoice_id: invoiceNumber,
        client_id: context.auth.uid,
        client_name: freshRequest.client_name || freshRequest.clientName || 'Unknown Client',
        client_phone: freshRequest.phone || '',
        request_id: freshRequest.request_id || requestDocId,
        request_ids: [requestDocId],
        items: [{
          id: Date.now(),
          description: isExpert ? 'Expert Consultation Fee' : `Token Advance for ${serviceId || 'service'}`,
          hsn: '9983',
          qty: 1,
          rate: amount,
          per: '',
        }],
        invoice_type: 'advance',
        payment_stage: 'token',
        token_amount: amount,
        taxable_amount: amount,
        cgst_percent: 0,
        sgst_percent: 0,
        cgst_amount: 0,
        sgst_amount: 0,
        round_off: 0,
        total_amount: amount,
        balance_due: amount,
        advance_paid: 0,
        paid_amount: 0,
        payment_status: 'pending',
        status: 'pending',
        notes: isExpert ? 'Payment for Expert Consultation' : 'Token payment for service request',
        source: 'service_request',
        created_by: 'backend',
        service_type: serviceId || '',
        service_id: serviceId || '',
        expert_access_authorized: Boolean(isExpert),
        settlement_verified: false,
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp(),
      };

      transaction.set(invoiceRef, invoice);
      transaction.set(counterRef, { [counterKey]: count }, { merge: true });
      transaction.update(requestRef, {
        token_amount: amount,
        invoice_id: invoiceNumber,
        invoice_doc_id: invoiceRef.id,
        updated_at: FieldValue.serverTimestamp(),
      });

      return { ref: invoiceRef, invoice, created: true };
    });

    return {
      invoice_id: result.ref.id,
      invoice_number: result.invoice.invoice_id || '',
      invoice: { id: result.ref.id, ...result.invoice },
      already_exists: !result.created,
      already_paid: false,
    };
  } catch (error) {
    console.error('createTokenInvoice error:', error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', `Unable to create token invoice: ${error.message || error}`);
  }
};
