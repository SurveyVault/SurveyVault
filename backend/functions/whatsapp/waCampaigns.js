'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const axios = require('axios');
const { WHATSAPP_SEND_SECRETS } = require('../secrets');
const { assertAdminRole, isMockMode } = require('./utils');
const {
  normalizePhone,
  renderTemplate,
  assertTemplateSendable,
  buildTemplatePayload,
  postGraphMessage,
  extractMessageId,
  hasCredentials,
  maskPhone,
} = require('./waShared');

async function loadCampaignTemplate(db, campaign) {
  if (campaign.templateId) {
    const snap = await db.collection('wa_templates').doc(campaign.templateId).get();
    if (snap.exists) {
      return { id: snap.id || campaign.templateId, ...snap.data() };
    }
  }
  const snapshot = campaign.templateSnapshot;
  if (!snapshot) return null;
  return {
    id: campaign.templateId || null,
    name: snapshot.name,
    body: snapshot.body,
    variables: snapshot.variables || [],
    category: snapshot.category,
    metaName: snapshot.metaName,
    language: snapshot.language,
    metaStatus: snapshot.metaStatus,
  };
}

function toMillis(value) {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
}

const STALE_RUNNING_MS = 15 * 60 * 1000;

function evaluateCampaignRecipient(user) {
  if (!user) return 'user_not_found';
  if (user.whatsapp_opted_out === true) return 'opted_out';
  if (user.whatsapp_consent !== true) return 'no_consent';
  if (user.role && user.role !== 'client') return 'not_client';
  if (!normalizePhone(user.phone)) return 'no_phone';
  return null;
}

/**
 * createWACampaign — admin callable
 *
 * Resolves recipients server-side from Firestore (never trusts client-supplied phones).
 * Filters out opted-out users and users with no phone or no consent.
 * Stores a wa_campaign_recipients subcollection, one doc per eligible recipient.
 * Does NOT send any messages — only creates a draft campaign.
 *
 * Payload: {
 *   name: string,
 *   templateId: string,
 *   recipientUserIds: string[],   // user IDs to include
 * }
 * Returns: { success: true, campaignId, recipientCount, skippedCount }
 */
exports.createWACampaign = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const { name, templateId, recipientUserIds } = data;

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw new HttpsError('invalid-argument', 'name must be at least 2 characters.');
  }
  if (!templateId || typeof templateId !== 'string') {
    throw new HttpsError('invalid-argument', 'templateId is required.');
  }
  if (!Array.isArray(recipientUserIds) || recipientUserIds.length === 0) {
    throw new HttpsError('invalid-argument', 'recipientUserIds must be a non-empty array.');
  }
  if (recipientUserIds.length > 500) {
    throw new HttpsError('invalid-argument', 'recipientUserIds must not exceed 500 entries.');
  }

  const templateSnap = await db.collection('wa_templates').doc(templateId).get();
  if (!templateSnap.exists) {
    throw new HttpsError('not-found', 'Template not found.');
  }
  const template = { id: templateSnap.id || templateId, ...templateSnap.data() };
  if (template.archived) {
    throw new HttpsError('failed-precondition', 'Cannot use an archived template.');
  }
  assertTemplateSendable(template, { requireApproved: false });

  const existingCampaigns = await db
    .collection('wa_campaigns')
    .where('name', '==', name.trim())
    .where('createdBy', '==', auth.uid)
    .limit(1)
    .get();
  if (!existingCampaigns.empty) {
    throw new HttpsError(
      'already-exists',
      'A campaign with this name already exists. Choose a different name.',
    );
  }

  const uniqueIds = [...new Set(recipientUserIds.map((id) => String(id).trim()).filter(Boolean))];
  const CHUNK = 30;
  const userDocs = [];
  for (let i = 0; i < uniqueIds.length; i += CHUNK) {
    const chunk = uniqueIds.slice(i, i + CHUNK);
    const snaps = await db
      .collection('users')
      .where(admin.firestore.FieldPath.documentId(), 'in', chunk)
      .get();
    snaps.docs.forEach((d) => userDocs.push({ id: d.id, ...d.data() }));
  }

  const ts = admin.firestore.FieldValue.serverTimestamp();
  const campaignRef = await db.collection('wa_campaigns').add({
    name: name.trim(),
    templateId,
    templateSnapshot: {
      name: template.name,
      body: template.body,
      variables: template.variables ?? [],
      category: template.category,
      metaName: template.metaName || null,
      language: template.language || 'en',
      metaStatus: template.metaStatus || 'draft',
    },
    status: 'draft',
    recipientCount: 0,
    skippedCount: 0,
    sentCount: 0,
    failedCount: 0,
    mockMode: null,
    createdAt: ts,
    executedAt: null,
    createdBy: auth.uid,
  });

  let recipientCount = 0;
  let skippedCount = 0;
  const batch = db.batch();

  for (const user of userDocs) {
    const phone = normalizePhone(user.phone);
    const skippedReason =
      !phone ? 'no_phone'
      : user.whatsapp_consent !== true ? 'no_consent'
      : user.whatsapp_opted_out === true ? 'opted_out'
      : user.role !== 'client' ? 'not_client'
      : null;

    const recipRef = campaignRef.collection('wa_campaign_recipients').doc(user.id);
    if (skippedReason) {
      batch.set(recipRef, {
        userId: user.id,
        name: user.name || '',
        phone: phone ?? user.phone ?? null,
        status: 'skipped',
        skippedReason,
        sentAt: null,
        messageId: null,
        error: null,
      });
      skippedCount++;
    } else {
      batch.set(recipRef, {
        userId: user.id,
        name: user.name || '',
        phone,
        status: 'pending',
        skippedReason: null,
        sentAt: null,
        messageId: null,
        error: null,
      });
      recipientCount++;
    }
  }

  await batch.commit();
  await campaignRef.update({ recipientCount, skippedCount });

  return {
    success: true,
    campaignId: campaignRef.id,
    recipientCount,
    skippedCount,
  };
});

/**
 * executeCampaign — admin callable
 *
 * Re-checks consent and opt-out for every recipient from the current user document,
 * sends approved Meta templates only in live mode, and records skipped/failed counts.
 *
 * Payload: { campaignId: string }
 * Returns: { success: true, campaignId, sent, failed, skipped, mockMode }
 */
async function executeCampaignHandler(request, deps = {}) {
  const { auth, data } = request;
  const db = deps.db || admin.firestore();
  const env = deps.env || process.env;
  const httpClient = deps.httpClient || axios;
  await assertAdminRole(auth, db);

  const { campaignId } = data;
  if (!campaignId || typeof campaignId !== 'string') {
    throw new HttpsError('invalid-argument', 'campaignId is required.');
  }

  const campaignRef = db.collection('wa_campaigns').doc(campaignId);
  const campaignSnap = await campaignRef.get();
  if (!campaignSnap.exists) {
    throw new HttpsError('not-found', 'Campaign not found.');
  }
  const campaign = campaignSnap.data();

  const staleRunning = campaign.status === 'running'
    && Date.now() - toMillis(campaign.executedAt) > STALE_RUNNING_MS;

  if (campaign.status !== 'draft' && !staleRunning) {
    throw new HttpsError(
      'failed-precondition',
      `Campaign is already in status '${campaign.status}'. Only draft campaigns can be executed.`,
    );
  }

  const mockActive = await isMockMode(db);
  const template = await loadCampaignTemplate(db, campaign);
  if (template) {
    assertTemplateSendable(template, { requireApproved: !mockActive });
  } else if (!mockActive) {
    throw new HttpsError('failed-precondition', 'Campaign template not found.');
  }

  if (!mockActive && !hasCredentials(env)) {
    throw new HttpsError(
      'failed-precondition',
      'WhatsApp API is not configured. Set WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID via Firebase secrets.',
    );
  }

  const ts = admin.firestore.FieldValue.serverTimestamp();
  await campaignRef.update({ status: 'running', executedAt: ts, mockMode: mockActive });

  let recipSnap;
  try {
    recipSnap = await campaignRef
      .collection('wa_campaign_recipients')
      .where('status', '==', 'pending')
      .get();
  } catch (error) {
    await campaignRef.update({
      status: 'failed',
      lastError: error.message?.slice(0, 300) || 'recipient_load_failed',
    }).catch(() => {});
    throw error;
  }

  let sent = Number(campaign.sentCount) || 0;
  let failed = Number(campaign.failedCount) || 0;
  let skipped = Number(campaign.skippedCount) || 0;

  for (const recipDoc of recipSnap.docs) {
    const recip = recipDoc.data();
    const recipRef = recipDoc.ref;

    try {
      const freshSnap = await db.collection('users').doc(recip.userId).get();
      const freshUser = freshSnap.exists ? { id: recip.userId, ...freshSnap.data() } : null;
      const reason = evaluateCampaignRecipient(freshUser);
      if (reason) {
        await recipRef.update({
          status: 'skipped',
          skippedReason: reason,
          sentAt: null,
          messageId: null,
          error: null,
        });
        skipped++;
        continue;
      }

      const phone = normalizePhone(freshUser.phone);
      const params = { name: freshUser.name || recip.name || 'Customer' };
      const payload = template
        ? buildTemplatePayload(phone, template, params)
        : null;
      if (!payload) {
        throw new Error('Template not configured.');
      }

      if (mockActive) {
        await recipRef.update({ status: 'mock', phone, sentAt: ts, messageId: null, error: null });
        console.log(`[WA Campaign] Mock: would send to ${maskPhone(phone)} (${campaignId})`);
        sent++;
        continue;
      }

      const response = await postGraphMessage(httpClient, {
        token: env.WHATSAPP_API_TOKEN,
        phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
        payload,
      });
      const messageId = extractMessageId(response);
      await recipRef.update({ status: 'sent', phone, sentAt: ts, messageId, error: null });
      console.log(`[WA Campaign] Sent to ${maskPhone(phone)} (${campaignId})`);
      sent++;
    } catch (err) {
      await recipRef.update({
        status: 'failed',
        error: err.message?.slice(0, 300) || 'Unknown error',
        sentAt: ts,
      });
      failed++;
    }
  }

  const finalStatus = failed === 0 ? 'done' : sent === 0 ? 'failed' : 'done';
  await campaignRef.update({
    status: finalStatus,
    sentCount: sent,
    failedCount: failed,
    skippedCount: skipped,
  });

  return { success: true, campaignId, sent, failed, skipped, mockMode: mockActive };
}

exports.executeCampaign = onCall({
  region: 'asia-south1',
  secrets: WHATSAPP_SEND_SECRETS,
}, (request) => executeCampaignHandler(request));

/**
 * listWACampaigns — admin callable
 *
 * Returns recent campaigns ordered by creation time.
 * Payload: { limit?: number }
 * Returns: { campaigns: [...] }
 */
exports.listWACampaigns = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const limit = Math.min(Math.max(parseInt(data?.limit ?? 50, 10) || 50, 1), 100);
  const snap = await db
    .collection('wa_campaigns')
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .get();

  const campaigns = snap.docs.map((d) => {
    const c = d.data();
    return {
      id: d.id,
      name: c.name,
      status: c.status,
      templateId: c.templateId,
      templateSnapshot: c.templateSnapshot,
      recipientCount: c.recipientCount,
      skippedCount: c.skippedCount,
      sentCount: c.sentCount,
      failedCount: c.failedCount,
      mockMode: c.mockMode,
      createdAt: c.createdAt?.toDate?.()?.toISOString?.() ?? null,
      executedAt: c.executedAt?.toDate?.()?.toISOString?.() ?? null,
      createdBy: c.createdBy,
    };
  });

  return { campaigns };
});

exports._normalizePhone = normalizePhone;
exports._renderTemplate = renderTemplate;
exports._evaluateCampaignRecipient = evaluateCampaignRecipient;
exports._executeCampaignHandler = executeCampaignHandler;
