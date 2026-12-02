'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { PAYMENT_SECRETS } = require('../secrets');
const { getPaymentOrder } = require('./paymentOrder');
const { fetchCashfreeOrder } = require('./cashfreeClient');
const { readCashfreeConfig, cashfreeConfigurationError } = require('./cashfreeConfig');
const { processVaultTopUp, processInvoicePayment } = require('./paymentProcessors');
const { verifyWebhookSignature } = require('./verifyWebhookSignature');

if (!admin.apps.length) {
  admin.initializeApp();
}

const PAID_STATUSES = new Set(['PAID', 'paid']);

function rawBodyAsString(rawBody) {
  if (typeof rawBody === 'string') return rawBody;
  if (Buffer.isBuffer(rawBody)) return rawBody.toString('utf8');
  return null;
}

function headerValue(headers, name) {
  const value = headers?.[name];
  return Array.isArray(value) ? value[0] : value;
}

function _createWebhookHandler(deps = {}) {
  const readConfig = deps.readCashfreeConfig || readCashfreeConfig;
  const getOrder = deps.getPaymentOrder || getPaymentOrder;
  const fetchOrder = deps.fetchCashfreeOrder || fetchCashfreeOrder;
  const processTopUp = deps.processVaultTopUp || processVaultTopUp;
  const processInvoice = deps.processInvoicePayment || processInvoicePayment;
  const verifySignature = deps.verifyWebhookSignature || verifyWebhookSignature;
  const getDb = deps.db || (() => admin.firestore());

  return async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    const config = readConfig();
    if (!config.configured) {
      console.error('[cashfreeWebhook] Payment provider is not configured.', cashfreeConfigurationError());
      res.status(503).send('Payment provider is not configured.');
      return;
    }

    const rawBody = rawBodyAsString(req.rawBody);
    const timestamp = String(headerValue(req.headers, 'x-webhook-timestamp') || '');
    const signature = String(headerValue(req.headers, 'x-webhook-signature') || '');

    if (!rawBody || !timestamp || !signature || !verifySignature({
      timestamp,
      signature,
      rawBody,
      secretKey: config.secretKey,
    })) {
      res.status(401).send('Invalid webhook signature.');
      return;
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch (error) {
      res.status(400).send('Malformed webhook body.');
      return;
    }
    if (!payload || typeof payload !== 'object') {
      res.status(400).send('Malformed webhook body.');
      return;
    }

    const orderId = payload?.data?.order?.order_id || payload?.order_id;
    const orderStatus = payload?.data?.order?.order_status || payload?.order_status;

    if (!orderId) {
      console.warn('[cashfreeWebhook] Missing order id:', payload);
      res.status(200).send('No order id');
      return;
    }

    if (!PAID_STATUSES.has(String(orderStatus || '').toUpperCase())) {
      res.status(200).send('Ignored');
      return;
    }

    try {
      const db = getDb();
      const storedOrder = await getOrder(db, orderId);

      if (!storedOrder) {
        console.error('[cashfreeWebhook] Unknown order (no server record):', orderId);
        res.status(200).send('Unknown order');
        return;
      }

      const cashfreeOrder = await fetchOrder(orderId);
      const order = storedOrder.data;

      if (order.purpose === 'vault_topup') {
        await processTopUp({
          db,
          order,
          cashfreeOrder,
          actorUid: 'cashfree_webhook',
        });
      } else {
        await processInvoice({
          db,
          order,
          cashfreeOrder,
          actorUid: 'cashfree_webhook',
        });
      }

      res.status(200).json({ received: true });
    } catch (error) {
      console.error('[cashfreeWebhook] Processing failed:', orderId, error);
      res.status(500).send('Webhook processing failed');
    }
  };
}

exports.cashfreeWebhook = functions.runWith({ secrets: PAYMENT_SECRETS }).https.onRequest(_createWebhookHandler());
exports._createWebhookHandler = _createWebhookHandler;
