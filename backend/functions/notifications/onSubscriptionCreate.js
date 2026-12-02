'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { writeNotifications, chunkArray, TRANSACTION_CHUNK_SIZE } = require('../utils/notificationStore');

if (!admin.apps.length) {
  admin.initializeApp();
}

function cleanField(value, fallback, maxLength) {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, maxLength) : fallback;
}

function resolveArgs(contextOrDeps, maybeDeps) {
  const looksLikeDeps = (value) => Boolean(value && (
    value.db || value.timestamp || value.chunkSize || value.adminChunkSize
  ));
  if (looksLikeDeps(maybeDeps)) return { context: {}, deps: maybeDeps };
  if (looksLikeDeps(contextOrDeps)) return { context: {}, deps: contextOrDeps };
  return { context: contextOrDeps || {}, deps: maybeDeps || {} };
}

async function _handler(snap, contextOrDeps = {}, maybeDeps = {}) {
  const { context, deps } = resolveArgs(contextOrDeps, maybeDeps);
  const db = deps.db || admin.firestore();
  const subscription = snap.data() || {};
  const admins = await db.collection('users').where('role', '==', 'admin').get();
  const adminIds = (admins.docs || []).map((doc) => doc.id).filter(Boolean);
  if (adminIds.length === 0) return null;

  const subscriptionId = (context && context.params && context.params.subscriptionId)
    || snap.id
    || 'unknown';
  const clientName = cleanField(subscription.client_name || subscription.clientName, 'A client', 80);
  const serviceName = cleanField(subscription.service_name || subscription.serviceName, 'a subscription', 80);
  const message = `${clientName} just subscribed to ${serviceName}.`;

  for (const adminChunk of chunkArray(adminIds, deps.adminChunkSize || TRANSACTION_CHUNK_SIZE)) {
    await writeNotifications(db, {
      userIds: adminChunk,
      title: 'New Subscription Added',
      message,
      type: 'subscription_created',
      link: '/admin/dashboard',
      createdBy: 'system',
      idempotencyKey: `subscription-created-${subscriptionId}`,
    }, deps);
  }

  return null;
}

exports.onSubscriptionCreate = functions
  .region('asia-south1')
  .firestore
  .document('subscriptions/{subscriptionId}')
  .onCreate((snap, context) => _handler(snap, context));

exports._handler = _handler;
