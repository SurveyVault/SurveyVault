'use strict';
const admin = require('firebase-admin');
const axios = require('axios');
const { isMockMode } = require('./utils');
const {
  normalizePhone,
  resolveRecipientConsent,
  assertTemplateSendable,
  buildTemplatePayload,
  postGraphMessage,
  extractMessageId,
  hasCredentials,
  claimIdempotency,
  markIdempotency,
  writeSendLog,
  maskPhone,
} = require('./waShared');

async function loadTemplate(db, templateId) {
  if (!templateId) return null;
  const snap = await db.collection('wa_templates').doc(String(templateId)).get();
  if (!snap.exists) return null;
  return { id: snap.id || String(templateId), ...snap.data() };
}

async function sendSystemTemplate({
  db = admin.firestore(),
  httpClient = axios,
  env = process.env,
  userId,
  phone,
  templateId,
  templateParams = {},
  idempotencyKey,
  callerUid = 'system/whatsapp',
  logLabel = 'System WhatsApp message',
} = {}) {
  const recipientPhone = normalizePhone(phone);
  const baseLog = {
    callerUid,
    phone: recipientPhone || phone || null,
    messagePreview: logLabel,
    idempotencyKey: idempotencyKey || null,
    messageType: 'template',
  };

  if (!recipientPhone) {
    await writeSendLog(db, {
      ...baseLog,
      status: 'skipped',
      error: 'No valid recipient phone number.',
    });
    return { sent: false, skipped: true, reason: 'no_phone' };
  }

  const consent = await resolveRecipientConsent(db, { userId, phone: recipientPhone });
  if (!consent.allowed) {
    await writeSendLog(db, {
      ...baseLog,
      status: 'skipped',
      error: `Consent check failed: ${consent.reason}`,
    });
    return { sent: false, skipped: true, reason: consent.reason };
  }

  const authoritativePhone = normalizePhone(consent.user.phone);
  if (!authoritativePhone || authoritativePhone !== recipientPhone) {
    await writeSendLog(db, {
      ...baseLog,
      status: 'skipped',
      error: 'Recipient phone does not match the authoritative customer record.',
    });
    return { sent: false, skipped: true, reason: 'phone_mismatch' };
  }

  if (!templateId) {
    await writeSendLog(db, {
      ...baseLog,
      status: 'skipped',
      error: 'No approved WhatsApp template is configured for this notification.',
    });
    return { sent: false, skipped: true, reason: 'template_not_configured' };
  }

  const template = await loadTemplate(db, templateId);
  if (!template) {
    await writeSendLog(db, {
      ...baseLog,
      status: 'skipped',
      error: 'Configured WhatsApp template was not found.',
    });
    return { sent: false, skipped: true, reason: 'template_not_found' };
  }

  const mockActive = await isMockMode(db);
  assertTemplateSendable(template, { requireApproved: !mockActive });

  let claim = null;
  if (idempotencyKey) {
    claim = await claimIdempotency(db, idempotencyKey, {
      userId,
      phone: authoritativePhone,
      callerUid,
    });
    if (!claim.claimed) {
      return { sent: false, skipped: true, reason: 'duplicate' };
    }
  }

  let payload;
  try {
    payload = buildTemplatePayload(authoritativePhone, template, templateParams);
  } catch (error) {
    if (claim) {
      await markIdempotency(db, idempotencyKey, {
        status: 'skipped',
        reason: 'invalid_template_payload',
      });
    }
    throw error;
  }

  const templateName = payload.template.name;
  const preview = `Template: ${template.name || templateName}`;

  if (mockActive) {
    await writeSendLog(db, {
      ...baseLog,
      messagePreview: preview,
      templateName,
      status: 'mock',
      messageId: null,
    });
    if (claim) {
      await markIdempotency(db, idempotencyKey, {
        status: 'mock',
        phone: authoritativePhone,
        templateName,
      });
    }
    console.log(`[WA] Mock: would send system template to ${maskPhone(authoritativePhone)}`);
    return { sent: false, skipped: true, mock: true, reason: 'mock_mode' };
  }

  if (!hasCredentials(env)) {
    await writeSendLog(db, {
      ...baseLog,
      messagePreview: preview,
      templateName,
      status: 'skipped',
      messageId: null,
      error: 'WhatsApp API credentials are not configured.',
    });
    if (claim) {
      await markIdempotency(db, idempotencyKey, {
        status: 'skipped',
        reason: 'missing_credentials',
      });
    }
    return { sent: false, skipped: true, reason: 'missing_credentials' };
  }

  try {
    const response = await postGraphMessage(httpClient, {
      token: env.WHATSAPP_API_TOKEN,
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
      payload,
    });
    const messageId = extractMessageId(response);
    await writeSendLog(db, {
      ...baseLog,
      messagePreview: preview,
      templateName,
      status: 'sent',
      messageId,
    });
    if (claim) {
      await markIdempotency(db, idempotencyKey, {
        status: 'sent',
        phone: authoritativePhone,
        templateName,
        messageId,
      });
    }
    console.log(`[WA] System template sent to ${maskPhone(authoritativePhone)}`);
    return { sent: true, messageId };
  } catch (error) {
    await writeSendLog(db, {
      ...baseLog,
      messagePreview: preview,
      templateName,
      status: 'failed',
      messageId: null,
      error: error.message?.slice(0, 300) || 'send_failed',
    });
    if (claim) {
      await markIdempotency(db, idempotencyKey, {
        status: 'failed',
        errorCode: error.message?.slice(0, 200) || 'send_failed',
      });
    }
    throw error;
  }
}

async function sendAccountBlockedWhatsApp({
  db,
  httpClient,
  env,
  userId,
  phone,
  eventId,
  userName,
} = {}) {
  const settingsSnap = await db.collection('settings').doc('whatsapp').get();
  const templateId = settingsSnap.exists
    ? settingsSnap.data()?.accountBlockedTemplateId
    : null;

  return sendSystemTemplate({
    db,
    httpClient,
    env,
    userId,
    phone,
    templateId,
    templateParams: { name: userName || 'Customer' },
    idempotencyKey: `account-blocked-${userId}-${eventId || 'manual'}`,
    callerUid: 'system/onUserStatusChange',
    logLabel: 'Account blocked notice',
  });
}

module.exports = {
  sendSystemTemplate,
  sendAccountBlockedWhatsApp,
  _loadTemplate: loadTemplate,
};
