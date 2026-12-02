import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

// ── Phase 3 ───────────────────────────────────────────────────────────────────

/**
 * Send a WhatsApp message (admin only).
 * Text: sendWhatsApp(phone, message, key)
 * Template: sendWhatsApp(phone, null, key, { messageType: 'template', templateId, templateParams })
 * Returns { success, simulated?, mockMode?, messageId?, messageType? }.
 */
export async function sendWhatsApp(phone, message, idempotencyKey, options = {}) {
  const fn = httpsCallable(functions, 'sendWhatsAppMessage');
  const payload = { phone, idempotencyKey };
  if (options.messageType === 'template') {
    payload.messageType = 'template';
    payload.templateId = options.templateId;
    payload.templateParams = options.templateParams || {};
  } else {
    payload.message = message;
  }
  const res = await fn(payload);
  return res.data;
}

/** Fetch current WA config status (admin only). Returns { mockMode, credentialsConfigured, ...safe flags }. */
export async function getWAStatus() {
  const fn = httpsCallable(functions, 'getWhatsAppStatus');
  const res = await fn({});
  return res.data;
}

/** Toggle mock mode (admin only). Returns { success, mockMode }. */
export async function setWAMockMode(mockMode) {
  const fn = httpsCallable(functions, 'setWhatsAppMockMode');
  const res = await fn({ mockMode });
  return res.data;
}

/** Fetch send logs (admin only). Phone numbers masked server-side. Returns { logs, total }. */
export async function getWALogs(limit = 50) {
  const fn = httpsCallable(functions, 'getWhatsAppLogs');
  const res = await fn({ limit });
  return res.data;
}

// ── Phase 4 — Consent ─────────────────────────────────────────────────────────

/** Set or clear WhatsApp consent for a user (admin only). Returns { success, userId, consent }. */
export async function updateWAConsent(userId, consent) {
  const fn = httpsCallable(functions, 'updateWAConsent');
  const res = await fn({ userId, consent });
  return res.data;
}

/** Fetch consented customers (admin only). Returns { customers, total }. */
export async function getConsentedCustomers(limit = 200) {
  const fn = httpsCallable(functions, 'getConsentedCustomers');
  const res = await fn({ limit });
  return res.data;
}

// ── Phase 4 — Templates ───────────────────────────────────────────────────────

/** Create a template (admin only). Returns { success, id, template }. */
export async function createWATemplate(payload) {
  const fn = httpsCallable(functions, 'createWATemplate');
  const res = await fn(payload);
  return res.data;
}

/** Update a template (admin only). Returns { success, id }. */
export async function updateWATemplate(payload) {
  const fn = httpsCallable(functions, 'updateWATemplate');
  const res = await fn(payload);
  return res.data;
}

/** List templates (admin only). Returns { templates }. */
export async function listWATemplates(includeArchived = false) {
  const fn = httpsCallable(functions, 'listWATemplates');
  const res = await fn({ includeArchived });
  return res.data;
}

/** Archive a template (admin only). Returns { success, id }. */
export async function archiveWATemplate(id) {
  const fn = httpsCallable(functions, 'archiveWATemplate');
  const res = await fn({ id });
  return res.data;
}

/** Pull Meta approval statuses from the WhatsApp Business Account (admin only). */
export async function syncWATemplateStatus(templateId) {
  const fn = httpsCallable(functions, 'syncWATemplateStatus');
  const res = await fn(templateId ? { templateId } : {});
  return res.data;
}

// ── Coexistence — Embedded Signup ────────────────────────────────────────────

/** Exchange an Embedded Signup code and link the existing WhatsApp Business number (admin only). */
export async function exchangeWhatsAppEmbeddedSignup({ code, sessionInfo }) {
  const fn = httpsCallable(functions, 'exchangeWhatsAppEmbeddedSignup');
  const res = await fn({ code, sessionInfo });
  return res.data;
}

// ── Phase 4 — Campaigns ───────────────────────────────────────────────────────

/** Create a draft campaign (admin only). Returns { success, campaignId, recipientCount, skippedCount }. */
export async function createWACampaign(payload) {
  const fn = httpsCallable(functions, 'createWACampaign');
  const res = await fn(payload);
  return res.data;
}

/** Execute a draft campaign (admin only). Returns { success, campaignId, sent, failed, mockMode }. */
export async function executeCampaign(campaignId) {
  const fn = httpsCallable(functions, 'executeCampaign');
  const res = await fn({ campaignId });
  return res.data;
}

/** List campaigns (admin only). Returns { campaigns }. */
export async function listWACampaigns(limit = 50) {
  const fn = httpsCallable(functions, 'listWACampaigns');
  const res = await fn({ limit });
  return res.data;
}

// ── Phase 5 — Birthday Automation ────────────────────────────────────────────

/** Get birthday automation settings (admin only). Returns { enabled, templateId, daysBefore }. */
export async function getBirthdaySettings() {
  const fn = httpsCallable(functions, 'getBirthdaySettings');
  const res = await fn({});
  return res.data;
}

/** Save birthday automation settings (admin only). Returns { success, enabled, daysBefore }. */
export async function setBirthdaySettings(payload) {
  const fn = httpsCallable(functions, 'setBirthdaySettings');
  const res = await fn(payload);
  return res.data;
}

// ── Phase 5 — Festival Automation ────────────────────────────────────────────

/** Create a festival event (admin only). Returns { success, id }. */
export async function createFestivalEvent(payload) {
  const fn = httpsCallable(functions, 'createFestivalEvent');
  const res = await fn(payload);
  return res.data;
}

/** Update a festival event (admin only). Returns { success, id }. */
export async function updateFestivalEvent(payload) {
  const fn = httpsCallable(functions, 'updateFestivalEvent');
  const res = await fn(payload);
  return res.data;
}

/** Archive a festival event (admin only). Returns { success, id }. */
export async function archiveFestivalEvent(id) {
  const fn = httpsCallable(functions, 'archiveFestivalEvent');
  const res = await fn({ id });
  return res.data;
}

/** List festival events (admin only). Returns { events, total }. */
export async function listFestivalEvents(includeArchived = false) {
  const fn = httpsCallable(functions, 'listFestivalEvents');
  const res = await fn({ includeArchived });
  return res.data;
}
