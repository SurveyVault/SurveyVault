'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { isAllowedNotificationLink } = require('./notificationLinks');
const { writeNotifications } = require('../utils/notificationStore');

if (!admin.apps.length) {
  admin.initializeApp();
}

const ALLOWED_TYPES = new Set([
  'general',
  'file_uploaded',
  'file_pending_approval',
  'internal_message',
  'custom_admin_message',
  'task_assigned',
  'payment_reminder',
  'system',
  'subscription_created',
  'service_request_created',
  'invoice_added',
  'payment_received',
  'status_changed',
]);

const STAFF_KEYS = new Set(['userId', 'title', 'message', 'type', 'link', 'idempotencyKey']);
const SELF_TEMPLATE_KEYS = new Set(['template', 'category', 'idempotencyKey']);
const SELF_TEMPLATES = {
  client_document_uploaded: {
    type: 'file_uploaded',
    title: 'New Document Uploaded',
    link: '/client/vault',
    categories: {
      site_plan_dwg: 'SITE PLAN / TOPO PLAN / LAYOUT PLAN (DWG)',
      site_plan_pdf: 'SITE PLAN / TOPO PLAN / LAYOUT PLAN (PDF)',
      ownership: 'OWNERSHIP DOCUMENTS',
      main_doc: 'MAIN DOCUMENT',
      link_doc: 'LINK DOCUMENT',
      encumbrance: 'ENCUMBRANCE CERTIFICATE [FORM-15]',
      market_value: 'MARKET VALUE CERTIFICATE',
      lcc: 'LAND CONVERSION CERTIFICATE (LCC)',
      indemnity: 'INDEMNITY BOND',
      road_widening: 'ROAD WIDENING UNDERTAKING',
      noc_defense: 'NOC FROM DEFENSE AUTHORITY',
      noc_airport: 'NOC FROM AIRPORT AUTHORITY',
      other: 'OTHER DOCUMENT (INCLUDING VIDEO)',
    },
  },
};

function assertAllowedKeys(payload, allowedKeys) {
  if (Object.keys(payload).some((key) => !allowedKeys.has(key))) {
    deny('invalid-argument', 'Unsupported notification fields.');
  }
}

function deny(code, message) {
  throw new functions.https.HttpsError(code, message);
}

function cleanText(value, maxLength, label) {
  if (typeof value !== 'string') {
    deny('invalid-argument', `${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) {
    deny('invalid-argument', `${label} must be between 1 and ${maxLength} characters.`);
  }
  return trimmed;
}

function cleanIdempotencyKey(value) {
  const key = cleanText(value, 200, 'idempotencyKey');
  if (/[\u0000-\u001f\u007f]/.test(key)) {
    deny('invalid-argument', 'idempotencyKey must not contain control characters.');
  }
  return key;
}

function normalizePhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  return digits;
}

async function assertRecipientAllowed(db, callerUid, callerData, recipientUid) {
  const recipientSnap = await db.collection('users').doc(recipientUid).get();
  if (!recipientSnap.exists) {
    deny('not-found', 'Notification recipient does not exist.');
  }

  const callerRole = callerData.role || '';
  if (callerRole === 'admin') return;

  const recipientRole = recipientSnap.data().role || '';
  if (recipientRole === 'admin') return;

  if (recipientRole !== 'client') {
    deny('permission-denied', 'Subadmins may notify only assigned clients and admins.');
  }

  const phone = normalizePhone(callerData.phone);
  const assigned = recipientSnap.data().assigned_subadmins || [];
  if (!assigned.includes(callerUid) && !assigned.includes(`phone_${phone}`)) {
    deny('permission-denied', 'Subadmins may notify only assigned clients.');
  }
}

async function _handler(data, context, deps = {}) {
  const payload = data || {};
  const uid = context && context.auth ? context.auth.uid : null;
  if (!uid) {
    deny('unauthenticated', 'Authentication is required.');
  }

  const db = deps.db || admin.firestore();
  const callerSnap = await db.collection('users').doc(uid).get();
  const callerData = callerSnap.exists ? callerSnap.data() : {};
  let recipientUid;
  let title;
  let message;
  let type;
  let link;

  if (payload.template !== undefined) {
    if ((callerData.role || '') !== 'client') {
      deny('permission-denied', 'Document self-notifications are available to clients only.');
    }
    assertAllowedKeys(payload, SELF_TEMPLATE_KEYS);
    if (!callerSnap.exists) {
      deny('permission-denied', 'A complete user profile is required.');
    }

    const templateName = cleanText(payload.template, 64, 'template');
    const template = SELF_TEMPLATES[templateName];
    if (!template) {
      deny('invalid-argument', 'Unsupported notification template.');
    }

    const category = payload.category === undefined
      ? 'other'
      : cleanText(payload.category, 64, 'category');
    const categoryLabel = template.categories[category];
    if (!categoryLabel) {
      deny('invalid-argument', 'Unsupported notification category.');
    }

    recipientUid = uid;
    title = template.title;
    message = `A new document (${categoryLabel}) has been added to your account.`;
    type = template.type;
    link = template.link;
  } else {
    assertAllowedKeys(payload, STAFF_KEYS);

    const callerRole = callerData.role || '';
    if (callerRole !== 'admin' && callerRole !== 'subadmin') {
      deny('permission-denied', 'Staff access is required.');
    }

    recipientUid = cleanText(payload.userId, 128, 'userId');
    type = payload.type === undefined ? 'general' : payload.type;
    if (!ALLOWED_TYPES.has(type)) {
      deny('invalid-argument', 'Unsupported notification type.');
    }

    link = payload.link === undefined ? '/' : payload.link;
    if (!isAllowedNotificationLink(link)) {
      deny('invalid-argument', 'link must be a supported local path.');
    }

    title = cleanText(payload.title, 200, 'title');
    message = cleanText(payload.message, 2000, 'message');

    await assertRecipientAllowed(db, uid, callerData, recipientUid);
  }

  let idempotencyKey = null;
  if (payload.idempotencyKey !== undefined && payload.idempotencyKey !== null) {
    idempotencyKey = cleanIdempotencyKey(payload.idempotencyKey);
  }

  const result = await writeNotifications(db, {
    userIds: [recipientUid],
    title,
    message,
    type,
    link,
    createdBy: uid,
    idempotencyKey,
  }, deps);

  const notificationId = (result.resolvedNotificationIds || [])[0]
    || (result.notificationIds || [])[0];
  return { id: notificationId };
}

exports.createNotification = functions
  .region('asia-south1')
  .https.onCall(_handler);

exports._handler = _handler;
