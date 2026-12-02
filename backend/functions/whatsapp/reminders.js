const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');
const { WHATSAPP_SEND_SECRETS } = require('../secrets');
const { isMockMode } = require('./utils');
const {
  daysBetweenIST,
  istCalendarKey,
  normalizePhone,
  resolveRecipientConsent,
  consentReasonMessage,
  assertTemplateSendable,
  buildTextPayload,
  buildTemplatePayload,
  postGraphMessage,
  extractMessageId,
  hasCredentials,
  claimIdempotency,
  markIdempotency,
  writeSendLog,
  maskPhone,
} = require('./waShared');

const MILESTONES = [3, 6, 9];

function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dueCalendarKey(dueDate) {
  return new Date(istCalendarKey(dueDate)).toISOString().slice(0, 10);
}

function invoiceUserId(invoice) {
  return invoice.client_id || invoice.clientId || invoice.userId || invoice.user_id || null;
}

async function loadTemplate(db, templateId) {
  if (!templateId) return null;
  const snap = await db.collection('wa_templates').doc(String(templateId)).get();
  if (!snap.exists) return null;
  return { id: snap.id || String(templateId), ...snap.data() };
}

async function reminderHandler(context, deps = {}) {
  const db = deps.db || admin.firestore();
  const httpClient = deps.httpClient || axios;
  const env = deps.env || process.env;
  const now = deps.now || new Date();
  const mockActive = deps.mockMode !== undefined ? deps.mockMode : await isMockMode(db);

  const counts = { considered: 0, sent: 0, skipped: 0, failed: 0 };
  console.log(`[WA Reminders] Starting run (mockMode=${mockActive}).`);

  try {
    const snapshot = await db.collection('invoices').where('status', '==', 'pending').get();
    if (snapshot.empty) {
      console.log('[WA Reminders] No pending invoices found.');
      return counts;
    }

    const settingsSnap = await db.collection('settings').doc('whatsapp').get();
    const templateId = settingsSnap.exists ? settingsSnap.data().invoiceReminderTemplateId : null;
    const template = await loadTemplate(db, templateId);
    if (template) {
      assertTemplateSendable(template, { requireApproved: !mockActive });
    } else {
      console.warn('[WA Reminders] No invoiceReminderTemplateId configured in settings/whatsapp.');
    }

    if (!mockActive && !hasCredentials(env)) {
      console.error('[WA Reminders] WhatsApp API credentials missing. Skipping live reminders.');
      counts.skipped += snapshot.size;
      return counts;
    }

    for (const doc of snapshot.docs) {
      const invoice = doc.data();
      counts.considered++;

      const dueDate = toDate(invoice.due_date);
      if (!dueDate) {
        counts.skipped++;
        continue;
      }

      const daysOverdue = daysBetweenIST(dueDate, now);
      if (daysOverdue < 0 || !MILESTONES.includes(daysOverdue)) {
        continue;
      }

      const idKey = `invoice-reminder-${doc.id}-${dueCalendarKey(dueDate)}-d${daysOverdue}`;
      const claim = await claimIdempotency(db, idKey, {
        invoiceId: doc.id,
        milestone: daysOverdue,
      });
      if (!claim.claimed) {
        console.log(`[WA Reminders] Already handled ${idKey} — skipping.`);
        counts.skipped++;
        continue;
      }

      try {
        const consent = await resolveRecipientConsent(db, {
          userId: invoiceUserId(invoice),
          phone: invoice.client_phone || invoice.clientPhone,
        });
        if (!consent.allowed) {
          await markIdempotency(db, idKey, { status: 'skipped', reason: consent.reason });
          await writeSendLog(db, {
            callerUid: 'system/sendInvoiceReminders',
            phone: invoice.client_phone || invoice.clientPhone || null,
            messagePreview: `Invoice reminder skipped: ${doc.id}`,
            idempotencyKey: idKey,
            status: 'skipped',
            error: consentReasonMessage(consent.reason),
          });
          counts.skipped++;
          continue;
        }

        const recipientPhone = normalizePhone(consent.user.phone)
          || normalizePhone(invoice.client_phone || invoice.clientPhone);
        if (!recipientPhone) {
          await markIdempotency(db, idKey, { status: 'skipped', reason: 'no_phone' });
          counts.skipped++;
          continue;
        }

        const params = {
          name: invoice.client_name || consent.user.name || 'Client',
          amount: invoice.amount ?? '',
          days: daysOverdue,
          invoice_id: doc.id,
          due_date: dueCalendarKey(dueDate),
        };
        const messageText = `Hello ${params.name}, this is a gentle reminder from Bharat Land Surveyours that your invoice for ₹${params.amount} is overdue by ${daysOverdue} days. Please clear the payment at your earliest convenience to avoid any delays in receiving your final documents.`;

        if (!mockActive && !template) {
          await markIdempotency(db, idKey, { status: 'skipped', reason: 'template_not_configured' });
          await writeSendLog(db, {
            callerUid: 'system/sendInvoiceReminders',
            phone: recipientPhone,
            messagePreview: `Invoice reminder skipped: ${doc.id}`,
            idempotencyKey: idKey,
            status: 'skipped',
            error: 'No approved invoice reminder template configured.',
          });
          counts.skipped++;
          continue;
        }

        const payload = template
          ? buildTemplatePayload(recipientPhone, template, params)
          : buildTextPayload(recipientPhone, messageText);
        const preview = template
          ? `Template: ${template.name || template.metaName}`
          : messageText.slice(0, 100);

        if (mockActive) {
          await writeSendLog(db, {
            callerUid: 'system/sendInvoiceReminders',
            phone: recipientPhone,
            messagePreview: preview,
            idempotencyKey: idKey,
            messageType: template ? 'template' : 'text',
            status: 'mock',
          });
          await markIdempotency(db, idKey, { status: 'mock', phone: recipientPhone });
          console.log(`[WA Reminders] Mock: would send reminder for ${doc.id} to ${maskPhone(recipientPhone)}`);
          counts.sent++;
          continue;
        }

        const response = await postGraphMessage(httpClient, {
          token: env.WHATSAPP_API_TOKEN,
          phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
          payload,
        });
        const messageId = extractMessageId(response);
        await writeSendLog(db, {
          callerUid: 'system/sendInvoiceReminders',
          phone: recipientPhone,
          messagePreview: preview,
          messageId,
          idempotencyKey: idKey,
          messageType: template ? 'template' : 'text',
          status: 'sent',
        });
        await markIdempotency(db, idKey, { status: 'sent', phone: recipientPhone, messageId });
        console.log(`[WA Reminders] Sent reminder for ${doc.id} to ${maskPhone(recipientPhone)}`);
        counts.sent++;
      } catch (error) {
        console.error(`[WA Reminders] Failed for invoice ${doc.id}:`, error.message);
        await markIdempotency(db, idKey, {
          status: 'failed',
          errorCode: error.message?.slice(0, 200) || 'reminder_failed',
        });
        await writeSendLog(db, {
          callerUid: 'system/sendInvoiceReminders',
          phone: invoice.client_phone || null,
          messagePreview: `Invoice reminder failed: ${doc.id}`,
          idempotencyKey: idKey,
          status: 'failed',
          error: error.message?.slice(0, 300) || 'reminder_failed',
        });
        counts.failed++;
      }
    }

    console.log(
      `[WA Reminders] Done: considered=${counts.considered}, sent=${counts.sent}, skipped=${counts.skipped}, failed=${counts.failed}, mockMode=${mockActive}`,
    );
    return counts;
  } catch (error) {
    console.error('[WA Reminders] Run failed:', error.message);
    return counts;
  }
}

exports.sendInvoiceReminders = functions
  .runWith({ secrets: WHATSAPP_SEND_SECRETS })
  .region('asia-south1')
  .pubsub
  .schedule('0 9 * * *')
  .timeZone('Asia/Kolkata')
  .onRun((context) => reminderHandler(context));

exports._reminderHandler = reminderHandler;
exports._MILESTONES = MILESTONES;
