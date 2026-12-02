'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify } = require('../utils/notify');
const { invoiceGeneratedTemplate } = require('../email/templates');

function isValidDocId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function safeLabel(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^[A-Za-z0-9 _\-/:.,]{1,80}$/.test(trimmed) ? trimmed : fallback;
}

function safeAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? String(amount) : '0';
}

async function _handler(snap, context, deps = {}) {
  const invoiceData = snap.data() || {};
  const db = deps.db || admin.firestore();
  const notifyFn = deps.notify || notify;
  const invoiceId = context && context.params ? context.params.invoiceId : snap.id;
  const clientId = invoiceData.client_id;
  if (!isValidDocId(clientId)) return null;

  const userDoc = await db.collection('users').doc(clientId).get();
  if (!userDoc.exists) return null;

  const userData = userDoc.data() || {};
  if (userData.role && userData.role !== 'client') return null;

  const isSubscription = !!invoiceData.subscription_id;
  const description = invoiceData.items && invoiceData.items.length > 0
    ? safeLabel(invoiceData.items[0].description, '')
    : '';
  let serviceLabel = safeLabel(invoiceData.request_id || invoiceData.request_number, 'Unknown');
  if (isSubscription) {
    serviceLabel = description.replace(/^Subscription Fee:\s*/, '') || 'Subscription Package';
  }

  const firstName = safeLabel(userData.name ? userData.name.split(' ')[0] : '', 'Client');
  const amount = safeAmount(invoiceData.total_amount);

  await notifyFn(db, {
    userIds: [clientId],
    title: 'New Invoice Generated',
    message: `A new invoice (${serviceLabel}) for ₹${amount} has been generated.`,
    type: 'invoice_added',
    link: '/client/invoice',
    sendEmail: true,
    htmlContent: invoiceGeneratedTemplate(serviceLabel, amount, firstName, isSubscription),
    createdBy: 'system',
    idempotencyKey: `invoice-created-${invoiceId}`,
  });

  return null;
}

exports.onInvoiceCreate = functions.firestore
  .document('invoices/{invoiceId}')
  .onCreate((snap, context) => _handler(snap, context));

exports._handler = _handler;
