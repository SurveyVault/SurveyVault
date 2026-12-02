'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const axios = require('axios');
const { WHATSAPP_API_TOKEN } = require('../secrets');
const { assertAdminRole } = require('./utils');
const {
  VALID_CATEGORIES,
  extractVariables,
  slugifyTemplateName,
  validateLanguage,
  validateTemplateDefinition,
  graphUrl,
  safeMetaErrorMessage,
} = require('./waShared');

const VALID_META_STATUSES = ['draft', 'pending', 'approved', 'rejected'];

function validateTemplate(data) {
  validateTemplateDefinition({
    name: data?.name,
    body: data?.body,
    category: data?.category,
    language: data?.language,
    metaName: data?.metaName,
  });
}

function metaNameFor(name, metaName) {
  if (metaName) {
    const normalized = String(metaName).trim().toLowerCase();
    if (!/^[a-z0-9_]{1,512}$/.test(normalized)) {
      throw new HttpsError(
        'invalid-argument',
        'metaName must contain only lowercase letters, numbers and underscores.',
      );
    }
    return normalized;
  }
  return slugifyTemplateName(name);
}

/**
 * createWATemplate — admin callable
 *
 * Creates a local template draft. Meta approval is never set by the client;
 * use syncWATemplateStatus after submitting the template in WhatsApp Manager.
 *
 * Payload: { name, body, category, language?, metaName? }
 * Returns: { success: true, id, template }
 */
exports.createWATemplate = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);
  validateTemplate(data);

  const { name, body, category, language = 'en' } = data;
  const metaName = metaNameFor(name, data.metaName);
  const variables = extractVariables(body);
  const ts = admin.firestore.FieldValue.serverTimestamp();

  const docRef = await db.collection('wa_templates').add({
    name: name.trim(),
    body: body.trim(),
    category,
    language,
    metaName,
    variables,
    metaStatus: 'draft',
    archived: false,
    createdAt: ts,
    updatedAt: ts,
    createdBy: auth.uid,
  });

  const snap = await docRef.get();
  return { success: true, id: docRef.id, template: { id: docRef.id, ...snap.data() } };
});

/**
 * updateWATemplate — admin callable
 *
 * Payload: { id, name?, body?, category?, language?, metaName? }
 * Returns: { success: true, id }
 */
exports.updateWATemplate = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const { id, metaStatus, ...fields } = data;
  if (!id || typeof id !== 'string') {
    throw new HttpsError('invalid-argument', 'id is required.');
  }
  if (metaStatus !== undefined) {
    throw new HttpsError(
      'permission-denied',
      'Meta approval status cannot be set manually. Use syncWATemplateStatus after Meta reviews the template.',
    );
  }

  const docRef = db.collection('wa_templates').doc(id);
  const existing = await docRef.get();
  if (!existing.exists) {
    throw new HttpsError('not-found', 'Template not found.');
  }
  if (existing.data().archived) {
    throw new HttpsError('failed-precondition', 'Cannot edit an archived template.');
  }

  const merged = { ...existing.data(), ...fields };
  validateTemplate(merged);

  const update = {};
  if (fields.name !== undefined) update.name = String(fields.name).trim();
  if (fields.metaName !== undefined) update.metaName = metaNameFor(merged.name, fields.metaName);
  if (fields.body !== undefined) {
    update.body = String(fields.body).trim();
    update.variables = extractVariables(update.body);
    update.metaStatus = 'draft';
    update.metaTemplateId = admin.firestore.FieldValue.delete();
  }
  if (fields.category !== undefined) update.category = fields.category;
  if (fields.language !== undefined) {
    if (!validateLanguage(fields.language)) {
      throw new HttpsError('invalid-argument', 'language must be a valid language code such as en or en_US.');
    }
    update.language = fields.language;
  }
  if (!existing.data().metaName && update.name !== undefined) {
    update.metaName = metaNameFor(update.name);
  }
  update.updatedAt = admin.firestore.FieldValue.serverTimestamp();

  await docRef.update(update);
  return { success: true, id };
});

/**
 * syncWATemplateStatus — admin callable
 *
 * Reads template statuses from Meta and copies them onto local template docs.
 * Never accepts a status from the caller. Requires WHATSAPP_WABA_ID and
 * WHATSAPP_API_TOKEN (preferably provided as Firebase secrets).
 *
 * Payload: { templateId?: string }
 * Returns: { success, matched, updated, total }
 */
exports.syncWATemplateStatus = onCall({
  region: 'asia-south1',
  secrets: [WHATSAPP_API_TOKEN],
}, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const apiToken = WHATSAPP_API_TOKEN.value();
  let wabaId = process.env.WHATSAPP_WABA_ID;
  if (!wabaId) {
    const settingsSnap = await db.collection('settings').doc('whatsapp').get();
    wabaId = settingsSnap.exists ? settingsSnap.data()?.wabaId : null;
  }
  if (!wabaId) {
    throw new HttpsError(
      'failed-precondition',
      'WhatsApp Business Account ID is not configured. Set WHATSAPP_WABA_ID or complete Embedded Signup.',
    );
  }
  if (!apiToken) {
    throw new HttpsError(
      'failed-precondition',
      'WhatsApp API token is not configured. Set WHATSAPP_API_TOKEN via Firebase secrets.',
    );
  }

  let response;
  try {
    response = await axios.get(graphUrl(`${wabaId}/message_templates`), {
      params: {
        fields: 'id,name,status,language,components,category',
        limit: 200,
      },
      headers: { Authorization: `Bearer ${apiToken}` },
    });
  } catch (error) {
    console.error('[WA Templates] Meta status sync failed:', safeMetaErrorMessage(error));
    throw new HttpsError('internal', safeMetaErrorMessage(error));
  }

  const remote = response?.data?.data || [];
  const byKey = new Map();
  for (const item of remote) {
    const name = String(item.name || '').toLowerCase();
    const language = String(item.language || 'en');
    if (name) byKey.set(`${name}|${language}`, item);
  }

  let query = db.collection('wa_templates').where('archived', '==', false);
  if (data?.templateId) {
    query = db.collection('wa_templates').where(admin.firestore.FieldPath.documentId(), '==', data.templateId);
  }
  const snap = await query.get();

  let matched = 0;
  let updated = 0;
  for (const doc of snap.docs) {
    const template = doc.data();
    const metaName = String(template.metaName || slugifyTemplateName(template.name)).toLowerCase();
    const language = template.language || 'en';
    const item = byKey.get(`${metaName}|${language}`);
    if (!item) continue;
    matched++;

    const remoteStatus = String(item.status || '').toLowerCase();
    const metaStatus = VALID_META_STATUSES.includes(remoteStatus) ? remoteStatus : remoteStatus || 'pending';
    const update = {
      metaStatus,
      metaTemplateId: item.id || null,
      metaCategory: item.category || template.metaCategory || null,
      metaSyncedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (metaStatus !== template.metaStatus || item.id !== template.metaTemplateId) {
      await doc.ref.update(update);
      updated++;
    }
  }

  console.log(`[WA Templates] Synced ${matched}/${snap.size} templates (${updated} updated).`);
  return { success: true, matched, updated, total: snap.size };
});

/**
 * listWATemplates — admin callable
 *
 * Payload: { includeArchived?: boolean }
 * Returns: { templates: [...] }
 */
exports.listWATemplates = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const includeArchived = data?.includeArchived === true;

  let q = db.collection('wa_templates').orderBy('createdAt', 'desc');
  if (!includeArchived) {
    q = db.collection('wa_templates').where('archived', '==', false).orderBy('createdAt', 'desc');
  }

  const snap = await q.limit(100).get();
  const templates = snap.docs.map((d) => {
    const t = d.data();
    return {
      id: d.id,
      name: t.name,
      body: t.body,
      category: t.category,
      language: t.language || 'en',
      metaName: t.metaName || slugifyTemplateName(t.name),
      variables: t.variables ?? [],
      metaStatus: t.metaStatus,
      metaTemplateId: t.metaTemplateId ?? null,
      metaSyncedAt: t.metaSyncedAt?.toDate?.()?.toISOString?.() ?? null,
      archived: t.archived,
      createdAt: t.createdAt?.toDate?.()?.toISOString?.() ?? null,
      updatedAt: t.updatedAt?.toDate?.()?.toISOString?.() ?? null,
      createdBy: t.createdBy,
    };
  });

  return { templates };
});

/**
 * archiveWATemplate — admin callable
 *
 * Payload: { id }
 * Returns: { success: true, id }
 */
exports.archiveWATemplate = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const { id } = data;
  if (!id || typeof id !== 'string') {
    throw new HttpsError('invalid-argument', 'id is required.');
  }

  const docRef = db.collection('wa_templates').doc(id);
  const existing = await docRef.get();
  if (!existing.exists) {
    throw new HttpsError('not-found', 'Template not found.');
  }

  await docRef.update({
    archived: true,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { success: true, id };
});

exports._validateTemplate = validateTemplate;
exports._extractVariables = extractVariables;
exports._metaNameFor = metaNameFor;
exports._VALID_META_STATUSES = VALID_META_STATUSES;
exports.VALID_CATEGORIES = VALID_CATEGORIES;
