'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { randomUUID } = require('crypto');
const { readCashfreeConfig, cashfreeConfigurationError } = require('./cashfreeConfig');
const { assertInvoicePayable, invoiceSnapshot } = require('./paymentValidation');
const {
  recordPendingPaymentOrder,
  attachPaymentSession,
  markPaymentOrderFailed,
} = require('./paymentOrder');

const { HttpsError } = functions.https;

if (!admin.apps.length) {
  admin.initializeApp();
}

const ORDER_NOTE_MAX = 40;

function sanitizePhone(value) {
  const digits = String(value || '').replace(/[^0-9]/g, '');
  if (digits.length < 10) return '9999999999';
  return digits.slice(-10);
}

function classifyInvoicePurpose(invoice) {
  if (invoice.subscription_id) return 'subscription_invoice';
  if (invoice.payment_stage === 'token') return 'token_invoice';
  return 'invoice';
}

exports.createOrder = async (data, context) => {
  const db = admin.firestore();
  const payload = data || {};
  const {
    invoice_id: invoiceId,
    amount,
    receipt,
    phone,
    return_url: returnUrl,
  } = payload;

  const requestedPurpose = payload.purpose || (receipt === 'vault_topup' ? 'vault_topup' : null);

  let finalAmount;
  let purpose;
  let customerUid;
  let payerUid = context.auth ? context.auth.uid : null;
  let allowPublic = false;
  let invoiceData = null;
  let finalClientId = payerUid || 'public';
  let finalPhone = phone || '9999999999';
  let finalName = 'SurveyVault Client';

  if (invoiceId) {
    const invoiceRef = db.collection('invoices').doc(invoiceId);
    const invoiceDoc = await invoiceRef.get();
    if (!invoiceDoc.exists) {
      throw new HttpsError('not-found', 'Invoice not found.');
    }

    invoiceData = invoiceDoc.data();

    if (invoiceData.status === 'quotation') {
      throw new HttpsError('failed-precondition', 'This quotation must be approved before payment.');
    }
    if (invoiceData.is_expired) {
      throw new HttpsError('failed-precondition', 'This invoice has expired.');
    }

    finalAmount = assertInvoicePayable(invoiceData);
    purpose = classifyInvoicePurpose(invoiceData);
    customerUid = invoiceData.client_id || payerUid || 'public';
    finalClientId = customerUid;
    finalPhone = invoiceData.client_phone || finalPhone;
    finalName = invoiceData.client_name || finalName;
    allowPublic = true;
  } else {
    if (requestedPurpose !== 'vault_topup') {
      throw new HttpsError('invalid-argument', 'A valid invoice is required for this payment.');
    }
    if (!context.auth) {
      throw new HttpsError('unauthenticated', 'User must be logged in.');
    }

    finalAmount = Number(amount);
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
      throw new HttpsError('invalid-argument', 'A valid positive amount is required.');
    }

    purpose = 'vault_topup';
    customerUid = context.auth.uid;
    finalClientId = context.auth.uid;
    allowPublic = false;
  }

  const { appId, secretKey, isProduction: isProd, configured, baseUrl } = readCashfreeConfig();
  if (!configured) {
    throw new HttpsError('failed-precondition', cashfreeConfigurationError());
  }

  const orderId = `order_${Date.now()}_${randomUUID().slice(0, 8)}`;
  let orderRecorded = false;

  try {
    await recordPendingPaymentOrder(db, {
      orderId,
      amount: finalAmount,
      purpose,
      customerUid,
      payerUid,
      allowPublic,
      invoiceId: invoiceId || null,
      invoice: invoiceData,
      receipt: receipt || purpose,
      environment: isProd ? 'production' : 'sandbox',
    });
    orderRecorded = true;

    const response = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'x-client-id': appId,
        'x-client-secret': secretKey,
        'x-api-version': '2023-08-01',
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        order_amount: Math.round(finalAmount * 100) / 100,
        order_currency: 'INR',
        order_id: orderId,
        customer_details: {
          customer_id: String(finalClientId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 50) || 'guest',
          customer_phone: sanitizePhone(finalPhone),
          customer_name: String(finalName).slice(0, 100) || 'Client',
        },
        order_meta: {
          return_url: returnUrl || 'https://bls.surveyvault.app/payment-status?order_id={order_id}',
        },
        order_note: String(invoiceId || receipt || purpose).slice(0, ORDER_NOTE_MAX),
      }),
    });

    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (error) {
      console.error('Non-JSON Cashfree response:', text);
      throw new Error(`Cashfree responded with invalid JSON: ${response.status} ${text.slice(0, 100)}`);
    }

    if (!response.ok) {
      console.error('Cashfree API error:', result);
      throw new Error(result.message || JSON.stringify(result));
    }

    await attachPaymentSession(db, orderId, {
      sessionId: result.payment_session_id,
      environment: isProd ? 'production' : 'sandbox',
    });

    if (invoiceId) {
      await db.collection('invoices').doc(invoiceId).update({
        last_pending_order_id: result.order_id,
        last_payment_session_id: result.payment_session_id,
        updated_at: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    return {
      order_id: result.order_id,
      payment_session_id: result.payment_session_id,
      payment_link: result.payment_link || (isProd
        ? `https://payments.cashfree.com/order/#${result.payment_session_id}`
        : `https://sandbox.cashfree.com/pg/order/#${result.payment_session_id}`),
      environment: isProd ? 'production' : 'sandbox',
      purpose,
      invoiceData: invoiceData ? { ...invoiceData, id: invoiceId, snapshot: invoiceSnapshot(invoiceData) } : null,
    };
  } catch (error) {
    if (orderRecorded) {
      await markPaymentOrderFailed(db, orderId, error.message || 'Cashfree order creation failed');
    }
    console.error('Cashfree createOrder error:', error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', `Unable to create Cashfree order: ${error.message}`);
  }
};
