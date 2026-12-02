'use strict';
const crypto = require('crypto');
const admin = require('firebase-admin');
const { HttpsError } = require('firebase-functions/v2/https');

const DEFAULT_GRAPH_VERSION = 'v25.0';
const MAX_TEXT_LENGTH = 1024;
const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const OPT_OUT_KEYWORDS = new Set([
  'STOP', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT',
]);
const OPT_IN_REQUEST_KEYWORDS = new Set([
  'START', 'SUBSCRIBE', 'OPTIN', 'OPT IN', 'UNSTOP',
]);
const OPT_IN_CONFIRM_KEYWORDS = new Set(['YES', 'CONFIRM']);
const OPT_IN_PENDING_MS = 24 * 60 * 60 * 1000;
const VALID_CATEGORIES = ['transactional', 'promotional', 'birthday', 'festival', 'utility'];

function getGraphApiVersion() {
  const candidate = process.env.WHATSAPP_GRAPH_API_VERSION || DEFAULT_GRAPH_VERSION;
  return /^v\d+\.\d+$/.test(candidate) ? candidate : DEFAULT_GRAPH_VERSION;
}

function graphUrl(path) {
  return `https://graph.facebook.com/${getGraphApiVersion()}/${String(path).replace(/^\/+/, '')}`;
}

function normalizePhone(raw) {
  if (raw === null || raw === undefined) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return normalizePhone(digits.slice(1));
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 13 && digits.startsWith('091')) return digits.slice(1);
  return null;
}

function phoneVariants(raw) {
  const variants = new Set();
  const normalized = normalizePhone(raw);
  if (normalized) {
    variants.add(normalized);
    variants.add(normalized.slice(-10));
    variants.add(`+${normalized}`);
  }
  const digits = String(raw === null || raw === undefined ? '' : raw).replace(/\D/g, '');
  if (digits) {
    variants.add(digits);
    if (digits.length === 10) variants.add(`91${digits}`);
  }
  return [...variants].filter(Boolean);
}

function maskPhone(phone) {
  const value = String(phone || '');
  if (value.length <= 4) return value;
  return `${'•'.repeat(Math.min(value.length - 4, 10))}${value.slice(-4)}`;
}

function normalizeInboundText(text) {
  return String(text || '')
    .trim()
    .toUpperCase()
    .replace(/[.,!?;:'"()[\]{}\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderTemplate(body, context = {}) {
  return String(body || '').replace(/\{\{(\w+)\}\}/g, (_, key) =>
    Object.prototype.hasOwnProperty.call(context, key) ? context[key] : `{{${key}}}`,
  );
}

function extractVariables(body) {
  const vars = [];
  const re = /\{\{(\w+)\}\}/g;
  let match;
  while ((match = re.exec(String(body || ''))) !== null) {
    if (!vars.includes(match[1])) vars.push(match[1]);
  }
  return vars;
}

function slugifyTemplateName(name) {
  let slug = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 512);
  if (!slug) slug = 'template';
  if (/^[0-9]/.test(slug)) slug = `t_${slug}`;
  return slug;
}

function templateMetaName(template) {
  return template?.metaName || slugifyTemplateName(template?.name);
}

function templateLanguage(template) {
  return template?.language || 'en';
}

function validateLanguage(language) {
  return /^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(String(language || ''));
}

function validateTemplateDefinition(template) {
  const { name, body, category, language, metaName } = template || {};
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw new HttpsError('invalid-argument', 'name must be at least 2 characters.');
  }
  if (!body || typeof body !== 'string' || body.trim().length < 5) {
    throw new HttpsError('invalid-argument', 'body must be at least 5 characters.');
  }
  if (body.length > 1024) {
    throw new HttpsError('invalid-argument', 'body must not exceed 1024 characters.');
  }
  if (!category || !VALID_CATEGORIES.includes(category)) {
    throw new HttpsError(
      'invalid-argument',
      `category must be one of: ${VALID_CATEGORIES.join(', ')}.`,
    );
  }
  const lang = language || 'en';
  if (!validateLanguage(lang)) {
    throw new HttpsError('invalid-argument', 'language must be a valid language code such as en or en_US.');
  }
  const meta = metaName || slugifyTemplateName(name);
  if (!/^[a-z0-9_]{1,512}$/.test(meta)) {
    throw new HttpsError('invalid-argument', 'metaName must contain only lowercase letters, numbers and underscores.');
  }
}

function assertTemplateSendable(template, { requireApproved } = {}) {
  if (!template) {
    throw new HttpsError('failed-precondition', 'A WhatsApp message template is required.');
  }
  if (template.archived) {
    throw new HttpsError('failed-precondition', 'The selected template is archived.');
  }
  const metaName = templateMetaName(template);
  const language = templateLanguage(template);
  if (!/^[a-z0-9_]{1,512}$/.test(metaName)) {
    throw new HttpsError('failed-precondition', `Template metaName "${metaName}" is invalid.`);
  }
  if (!validateLanguage(language)) {
    throw new HttpsError('failed-precondition', `Template language "${language}" is invalid.`);
  }
  if (requireApproved && template.metaStatus !== 'approved') {
    throw new HttpsError(
      'failed-precondition',
      `Template "${template.name || metaName}" is not approved by Meta (status: ${template.metaStatus || 'draft'}). Sync its approval status before sending live messages.`,
    );
  }
  return { metaName, language };
}

function buildTextPayload(to, body) {
  const text = String(body || '').trim();
  if (!text) throw new HttpsError('invalid-argument', 'message must not be empty.');
  if (text.length > MAX_TEXT_LENGTH) {
    throw new HttpsError('invalid-argument', `message must not exceed ${MAX_TEXT_LENGTH} characters.`);
  }
  return {
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { body: text },
  };
}

function buildTemplatePayload(to, template, params = {}) {
  const { metaName, language } = assertTemplateSendable(template);
  const variables = template.variables && template.variables.length
    ? template.variables
    : extractVariables(template.body);
  const parameters = variables.map((variable) => {
    const value = params[variable];
    if (value === null || value === undefined || String(value).trim() === '') {
      throw new HttpsError(
        'failed-precondition',
        `Template "${template.name || metaName}" requires parameter "${variable}".`,
      );
    }
    const text = String(value);
    if (text.length > 1024) {
      throw new HttpsError('invalid-argument', `Template parameter "${variable}" is too long.`);
    }
    return { type: 'text', text };
  });

  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: metaName,
      language: { code: language },
    },
  };
  if (parameters.length > 0) {
    payload.template.components = [{ type: 'body', parameters }];
  }
  return payload;
}

function hasCredentials(env = process.env) {
  return Boolean(env.WHATSAPP_API_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
}

function assertCredentials(env = process.env) {
  if (!hasCredentials(env)) {
    throw new HttpsError(
      'failed-precondition',
      'WhatsApp API is not configured. Set WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID via Firebase secrets.',
    );
  }
}

function safeMetaErrorMessage(error) {
  const apiError = error?.response?.data?.error;
  const code = apiError?.code || error?.response?.status;
  const detail = apiError?.message || 'WhatsApp API request failed.';
  return `WhatsApp API error${code ? ` (${code})` : ''}: ${detail}`;
}

async function postGraphMessage(httpClient, { token, phoneNumberId, payload }) {
  if (!token || !phoneNumberId) {
    throw new HttpsError('failed-precondition', 'WhatsApp API credentials are not configured.');
  }
  try {
    return await httpClient.post(
      graphUrl(`${phoneNumberId}/messages`),
      payload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      },
    );
  } catch (error) {
    throw new HttpsError('internal', safeMetaErrorMessage(error));
  }
}

function extractMessageId(response) {
  return response?.data?.messages?.[0]?.id ?? null;
}

function evaluateConsent(user) {
  if (!user) {
    return { allowed: false, reason: 'consent_record_not_found' };
  }
  if (user.whatsapp_opted_out === true) {
    return { allowed: false, reason: 'opted_out', user };
  }
  if (user.whatsapp_consent !== true) {
    return { allowed: false, reason: 'no_consent', user };
  }
  return { allowed: true, reason: null, user };
}

async function findCustomersByPhone(db, rawPhone) {
  const variants = phoneVariants(rawPhone);
  const found = new Map();
  for (const variant of variants) {
    const snap = await db.collection('users').where('phone', '==', variant).get();
    snap.docs.forEach((doc) => {
      found.set(doc.id, { id: doc.id, ...doc.data() });
    });
  }
  return [...found.values()];
}

async function resolveRecipientConsent(db, { userId, phone } = {}) {
  if (userId) {
    const snap = await db.collection('users').doc(String(userId)).get();
    if (snap.exists) {
      const user = { id: snap.id || String(userId), ...snap.data() };
      return evaluateConsent(user);
    }
    if (!phone) {
      return { allowed: false, reason: 'consent_record_not_found', user: null };
    }
  }
  if (phone) {
    const matches = await findCustomersByPhone(db, phone);
    if (matches.length === 0) {
      return { allowed: false, reason: 'consent_record_not_found', user: null };
    }
    if (matches.length > 1) {
      return { allowed: false, reason: 'ambiguous_phone', user: null };
    }
    return evaluateConsent(matches[0]);
  }
  return { allowed: false, reason: 'consent_record_not_found', user: null };
}

async function getFreshUserConsent(db, userId) {
  const snap = await db.collection('users').doc(String(userId)).get();
  if (!snap.exists) {
    return { allowed: false, reason: 'consent_record_not_found', user: null };
  }
  const user = { id: snap.id || String(userId), ...snap.data() };
  return evaluateConsent(user);
}

function consentReasonMessage(reason) {
  switch (reason) {
    case 'no_consent':
      return 'Recipient has not given WhatsApp consent.';
    case 'opted_out':
      return 'Recipient has opted out of WhatsApp messages.';
    case 'ambiguous_phone':
      return 'Phone number matches more than one customer. Refusing to send.';
    default:
      return 'No authoritative WhatsApp consent record was found for this recipient.';
  }
}

function consentError(reason) {
  const code = reason === 'no_consent' || reason === 'opted_out'
    ? 'permission-denied'
    : 'failed-precondition';
  return new HttpsError(code, consentReasonMessage(reason));
}

async function recordConsentEvent(db, event) {
  try {
    await db.collection('whatsapp_consent_events').add({
      ...event,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.error('[WA] Failed to write consent audit event:', error.message);
  }
}

async function recordInboundWindow(db, rawPhone, now = new Date()) {
  const phone = normalizePhone(rawPhone);
  if (!phone) return;
  try {
    await db.collection('whatsapp_conversations').doc(phone).set({
      phoneMasked: maskPhone(phone),
      lastInboundAt: admin.firestore.Timestamp.fromDate(now),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
  } catch (error) {
    console.error('[WA] Failed to record inbound conversation window:', error.message);
  }
}

function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function isServiceWindowOpen(db, rawPhone, now = new Date()) {
  const phone = normalizePhone(rawPhone);
  if (!phone) return false;
  const snap = await db.collection('whatsapp_conversations').doc(phone).get();
  if (!snap.exists) return false;
  const lastInbound = toDate(snap.data()?.lastInboundAt);
  if (!lastInbound) return false;
  return now.getTime() - lastInbound.getTime() < SERVICE_WINDOW_MS;
}

function isAlreadyExistsError(error) {
  return error?.code === 6
    || error?.code === 'already-exists'
    || (typeof error?.message === 'string' && error.message.includes('ALREADY_EXISTS'));
}

async function claimIdempotency(db, key, meta = {}) {
  const ref = db.collection('whatsapp_idempotency').doc(key);

  if (typeof ref.get === 'function') {
    const existing = await ref.get();
    if (existing.exists && typeof existing.data === 'function') {
      const data = existing.data() || {};
      if (data.status === 'failed') {
        await ref.set({
          status: 'pending',
          attempts: (data.attempts || 0) + 1,
          lastRetryAt: admin.firestore.FieldValue.serverTimestamp(),
          ...meta,
        }, { merge: true });
        return { claimed: true, ref, retried: true };
      }
      return { claimed: false, ref, existing: data };
    }
  }

  try {
    await ref.create({
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      status: 'pending',
      attempts: 1,
      ...meta,
    });
    return { claimed: true, ref };
  } catch (error) {
    if (isAlreadyExistsError(error)) {
      return { claimed: false, ref };
    }
    throw error;
  }
}

async function markIdempotency(db, key, data) {
  try {
    await db.collection('whatsapp_idempotency').doc(key).set(
      { ...data, updatedAt: admin.firestore.FieldValue.serverTimestamp() },
      { merge: true },
    );
  } catch (error) {
    console.error('[WA] Failed to update idempotency record:', error.message);
  }
}

function maskLogEntry(entry) {
  return {
    ...entry,
    phoneMasked: entry.phoneMasked || maskPhone(entry.phone),
    phone: undefined,
    phoneLast4: String(entry.phone || '').slice(-4) || null,
  };
}

async function writeSendLog(db, entry) {
  try {
    const data = maskLogEntry(entry);
    delete data.phone;
    await db.collection('whatsapp_send_log').add({
      ...data,
      sentAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.error('[WA] Failed to write send log:', error.message);
  }
}

function istCalendarKey(date) {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
}

function daysBetweenIST(from, to) {
  return Math.round((istCalendarKey(to) - istCalendarKey(from)) / (24 * 60 * 60 * 1000));
}

function hashValue(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 32);
}

module.exports = {
  DEFAULT_GRAPH_VERSION,
  MAX_TEXT_LENGTH,
  SERVICE_WINDOW_MS,
  OPT_OUT_KEYWORDS,
  OPT_IN_REQUEST_KEYWORDS,
  OPT_IN_CONFIRM_KEYWORDS,
  OPT_IN_PENDING_MS,
  VALID_CATEGORIES,
  getGraphApiVersion,
  graphUrl,
  normalizePhone,
  phoneVariants,
  maskPhone,
  normalizeInboundText,
  renderTemplate,
  extractVariables,
  slugifyTemplateName,
  templateMetaName,
  templateLanguage,
  validateLanguage,
  validateTemplateDefinition,
  assertTemplateSendable,
  buildTextPayload,
  buildTemplatePayload,
  hasCredentials,
  assertCredentials,
  safeMetaErrorMessage,
  postGraphMessage,
  extractMessageId,
  evaluateConsent,
  findCustomersByPhone,
  resolveRecipientConsent,
  getFreshUserConsent,
  consentReasonMessage,
  consentError,
  recordConsentEvent,
  recordInboundWindow,
  toDate,
  isServiceWindowOpen,
  isAlreadyExistsError,
  claimIdempotency,
  markIdempotency,
  writeSendLog,
  istCalendarKey,
  daysBetweenIST,
  hashValue,
};
