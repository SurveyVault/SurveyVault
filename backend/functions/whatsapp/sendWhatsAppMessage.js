'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const axios = require('axios');
const { WHATSAPP_SEND_SECRETS } = require('../secrets');
const { assertAdminRole, isMockMode } = require('./utils');
const {
  MAX_TEXT_LENGTH,
  normalizePhone,
  buildTextPayload,
  buildTemplatePayload,
  assertTemplateSendable,
  hasCredentials,
  postGraphMessage,
  extractMessageId,
  resolveRecipientConsent,
  consentError,
  isServiceWindowOpen,
  maskPhone,
  writeSendLog,
  markIdempotency,
} = require('./waShared');

async function loadTemplate(db, templateId) {
  const snap = await db.collection('wa_templates').doc(String(templateId)).get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'WhatsApp template not found.');
  }
  return { id: snap.id || String(templateId), ...snap.data() };
}

async function claimIdempotencyKey(db, safeKey, auth, phoneFormatted) {
  const idempRef = db.collection('whatsapp_idempotency').doc(safeKey);
  return db.runTransaction(async (tx) => {
    const existing = await tx.get(idempRef);
    if (existing.exists) {
      const rec = existing.data() || {};
      const ageMs = Date.now() - (rec.createdAt?.toMillis?.() ?? 0);
      if (ageMs < 5 * 60 * 1000) {
        if (rec.result) return { type: 'cached', result: rec.result };
        if (rec.status === 'failed') {
          tx.set(idempRef, {
            claimed: true,
            status: 'pending',
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            callerUid: auth.uid,
            phone: phoneFormatted,
            attempts: (rec.attempts || 0) + 1,
          });
          return { type: 'claimed' };
        }
        return { type: 'concurrent' };
      }
    }
    tx.set(idempRef, {
      claimed: true,
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      callerUid: auth.uid,
      phone: phoneFormatted,
      attempts: existing.exists ? ((existing.data()?.attempts || 0) + 1) : 1,
    });
    return { type: 'claimed' };
  });
}

async function handler(request, deps = {}) {
  const { auth } = request;
  const data = request.data || {};
  const db = deps.db || admin.firestore();
  const httpClient = deps.httpClient || axios;
  const env = deps.env || process.env;
  const now = deps.now || new Date();

  await assertAdminRole(auth, db);

  const {
    phone,
    message,
    idempotencyKey,
    messageType,
    templateId,
    templateParams,
  } = data;

  if (!phone) {
    throw new HttpsError('invalid-argument', 'phone is required.');
  }
  const phoneFormatted = normalizePhone(phone);
  if (!phoneFormatted) {
    throw new HttpsError(
      'invalid-argument',
      'phone must be a valid 10-digit Indian number or 12 digits with country code 91.',
    );
  }

  const requestedType = messageType || (templateId ? 'template' : 'text');
  if (!['text', 'template'].includes(requestedType)) {
    throw new HttpsError('invalid-argument', "messageType must be 'text' or 'template'.");
  }

  if (requestedType === 'template') {
    if (!templateId || typeof templateId !== 'string') {
      throw new HttpsError('invalid-argument', 'templateId is required for template messages.');
    }
  } else {
    if (!message || typeof message !== 'string') {
      throw new HttpsError('invalid-argument', 'message is required for text messages.');
    }
    if (message.trim().length > MAX_TEXT_LENGTH) {
      throw new HttpsError(
        'invalid-argument',
        `message must not exceed ${MAX_TEXT_LENGTH} characters.`,
      );
    }
  }

  const consent = await resolveRecipientConsent(db, { phone: phoneFormatted });
  if (!consent.allowed) {
    throw consentError(consent.reason);
  }
  const recipient = consent.user;
  const recipientPhone = normalizePhone(recipient?.phone) || phoneFormatted;
  if (recipientPhone !== phoneFormatted) {
    throw new HttpsError(
      'failed-precondition',
      'The phone number does not match the authoritative customer record.',
    );
  }

  const mockActive = await isMockMode(db);

  let payload;
  let preview;
  let templateName = null;
  if (requestedType === 'template') {
    const template = await loadTemplate(db, templateId);
    assertTemplateSendable(template, { requireApproved: !mockActive });
    payload = buildTemplatePayload(recipientPhone, template, templateParams || {});
    templateName = payload.template.name;
    preview = `Template: ${template.name || templateName}`;
  } else {
    if (!mockActive) {
      const windowOpen = await isServiceWindowOpen(db, recipientPhone, now);
      if (!windowOpen) {
        throw new HttpsError(
          'failed-precondition',
          'Free-form text is only permitted inside the 24-hour customer service window. Use an approved template for business-initiated messages.',
        );
      }
    }
    payload = buildTextPayload(recipientPhone, message);
    preview = payload.text.body.slice(0, 100);
  }

  const ts = admin.firestore.FieldValue.serverTimestamp();
  const safeKey = idempotencyKey
    ? String(idempotencyKey).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
    : null;

  if (safeKey) {
    let txOutcome;
    try {
      txOutcome = await claimIdempotencyKey(db, safeKey, auth, recipientPhone);
    } catch (txError) {
      console.error('[WA] Idempotency transaction failed:', txError.message);
      throw new HttpsError('internal', 'Idempotency check failed. Please retry.');
    }
    if (txOutcome.type === 'cached') {
      console.log(`[WA] Idempotent replay for key ${safeKey} — returning cached result.`);
      return txOutcome.result;
    }
    if (txOutcome.type === 'concurrent') {
      console.log(`[WA] Concurrent claim for key ${safeKey} — refusing duplicate.`);
      throw new HttpsError(
        'already-exists',
        'A concurrent request for this idempotency key is in progress. Retry after a few seconds.',
      );
    }
  }

  if (mockActive) {
    const result = { success: true, simulated: true, mockMode: true, messageType: requestedType };
    if (safeKey) {
      await markIdempotency(db, safeKey, {
        result,
        status: 'mock',
        callerUid: auth.uid,
        phone: recipientPhone,
        templateName,
      });
    }
    await writeSendLog(db, {
      callerUid: auth.uid,
      phone: recipientPhone,
      messagePreview: preview,
      messageId: null,
      idempotencyKey: safeKey,
      messageType: requestedType,
      templateName,
      status: 'mock',
      sentAt: ts,
    });
    console.log(`[WA] Mock mode: would send ${requestedType} to ${maskPhone(recipientPhone)} by uid=${auth.uid}`);
    return result;
  }

  if (!hasCredentials(env)) {
    console.error('[WA] Missing WHATSAPP_API_TOKEN or WHATSAPP_PHONE_NUMBER_ID secret.');
    throw new HttpsError(
      'failed-precondition',
      'WhatsApp API is not configured. Set WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID via Firebase secrets.',
    );
  }

  let response;
  try {
    response = await postGraphMessage(httpClient, {
      token: env.WHATSAPP_API_TOKEN,
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
      payload,
    });
  } catch (error) {
    if (safeKey) {
      await markIdempotency(db, safeKey, {
        status: 'failed',
        errorCode: error.message?.slice(0, 200) || 'send_failed',
        callerUid: auth.uid,
        phone: recipientPhone,
      });
    }
    await writeSendLog(db, {
      callerUid: auth.uid,
      phone: recipientPhone,
      messagePreview: preview,
      messageId: null,
      idempotencyKey: safeKey,
      messageType: requestedType,
      templateName,
      status: 'failed',
      error: error.message?.slice(0, 300) || 'send_failed',
      sentAt: ts,
    });
    console.error('[WA] API error:', error.message);
    throw error;
  }

  const result = {
    success: true,
    messageId: extractMessageId(response),
    messageType: requestedType,
  };

  if (safeKey) {
    await markIdempotency(db, safeKey, {
      result,
      status: 'sent',
      callerUid: auth.uid,
      phone: recipientPhone,
      templateName,
    });
  }

  await writeSendLog(db, {
    callerUid: auth.uid,
    phone: recipientPhone,
    messagePreview: preview,
    messageId: result.messageId,
    idempotencyKey: safeKey,
    messageType: requestedType,
    templateName,
    status: 'sent',
    sentAt: ts,
  });

  console.log(`[WA] ${requestedType} message sent to ${maskPhone(recipientPhone)} by uid=${auth.uid}`);
  return result;
}

exports.sendWhatsAppMessage = onCall({
  region: 'asia-south1',
  secrets: WHATSAPP_SEND_SECRETS,
}, handler);

exports._handler = handler;
exports._assertAdminRole = assertAdminRole;
