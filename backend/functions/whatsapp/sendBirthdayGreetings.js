'use strict';
const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');
const { WHATSAPP_SEND_SECRETS } = require('../secrets');
const { isMockMode } = require('./utils');
const {
  normalizePhone,
  renderTemplate,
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

/**
 * Converts a UTC Date to the calendar date in IST (UTC+5:30).
 * Accepts an optional `now` for testability.
 */
function todayInIST(now = new Date()) {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const d = new Date(now.getTime() + IST_OFFSET_MS);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return { year, month, day, mmdd: `${month}-${day}`, yyyymmdd: `${year}-${month}-${day}` };
}

/**
 * Returns the IST calendar date `daysToAdd` days ahead of `istDate`.
 * Arithmetic is done in UTC to avoid DST glitches.
 */
function addDaysToIST(istDate, daysToAdd) {
  const d = new Date(Date.UTC(
    parseInt(istDate.year, 10),
    parseInt(istDate.month, 10) - 1,
    parseInt(istDate.day, 10) + daysToAdd,
  ));
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return { year, month, day, mmdd: `${month}-${day}`, yyyymmdd: `${year}-${month}-${day}` };
}

async function loadTemplate(db, templateId) {
  if (!templateId) return null;
  const snap = await db.collection('wa_templates').doc(templateId).get();
  if (!snap.exists || snap.data().archived) return null;
  return { id: snap.id || templateId, ...snap.data() };
}

async function birthdayHandler(context, deps = {}, legacyNow) {
  const db = deps && typeof deps.collection === 'function' ? deps : (deps.db || admin.firestore());
  const now = legacyNow || deps.now || new Date();
  const httpClient = deps.httpClient || axios;
  const env = deps.env || process.env;

  const counts = { considered: 0, sent: 0, skipped: 0, failed: 0 };

  const settingsSnap = await db.collection('settings').doc('wa_birthday').get();
  if (!settingsSnap.exists || settingsSnap.data().enabled !== true) {
    console.log('[WA Birthday] Automation not enabled. Skipping.');
    return counts;
  }

  const { templateId, daysBefore = 0 } = settingsSnap.data();
  const today = todayInIST(now);
  const target = daysBefore > 0 ? addDaysToIST(today, daysBefore) : today;
  const targetMmdd = target.mmdd;
  const currentYear = String(today.year);

  const mockActive = await isMockMode(db);
  const template = await loadTemplate(db, templateId);
  if (template) {
    assertTemplateSendable(template, { requireApproved: !mockActive });
  } else if (!mockActive) {
    console.error('[WA Birthday] No approved template configured. Cannot send live greetings.');
    return counts;
  }

  if (!mockActive && !hasCredentials(env)) {
    console.error('[WA Birthday] Credentials missing. Cannot send live messages.');
    return counts;
  }

  const snap = await db.collection('users')
    .where('dob_mmdd', '==', targetMmdd)
    .where('whatsapp_consent', '==', true)
    .get();

  if (snap.empty) {
    console.log(`[WA Birthday] No birthdays found for ${targetMmdd}.`);
    return counts;
  }

  for (const userDoc of snap.docs) {
    counts.considered++;
    let idKey = null;

    try {
      const fresh = await db.collection('users').doc(userDoc.id).get();
      if (!fresh.exists) {
        counts.skipped++;
        continue;
      }
      const user = fresh.data();
      if (user.whatsapp_consent !== true || user.whatsapp_opted_out === true) {
        counts.skipped++;
        continue;
      }
      if (user.role !== 'client') {
        counts.skipped++;
        continue;
      }

      const phone = normalizePhone(user.phone);
      if (!phone) {
        counts.skipped++;
        continue;
      }

      idKey = `birthday-${userDoc.id}-${currentYear}-${targetMmdd}`;
      const claim = await claimIdempotency(db, idKey, { phone });
      if (!claim.claimed) {
        console.log(`[WA Birthday] Duplicate skipped: ${idKey}`);
        counts.skipped++;
        continue;
      }

      const params = { name: user.name || 'Customer' };
      const messageText = template
        ? renderTemplate(template.body, params)
        : `Happy Birthday, ${params.name}! 🎂 Warm wishes from SurveyVault.`;
      const payload = template
        ? buildTemplatePayload(phone, template, params)
        : buildTextPayload(phone, messageText);
      const preview = template
        ? `Template: ${template.name || template.metaName}`
        : messageText.slice(0, 100);

      if (mockActive) {
        await writeSendLog(db, {
          callerUid: 'system/sendBirthdayGreetings',
          phone,
          messagePreview: preview,
          idempotencyKey: idKey,
          messageType: template ? 'template' : 'text',
          status: 'mock',
        });
        await markIdempotency(db, idKey, { status: 'mock', phone });
        console.log(`[WA Birthday] Mock: would send to ${maskPhone(phone)} (${idKey})`);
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
        callerUid: 'system/sendBirthdayGreetings',
        phone,
        messagePreview: preview,
        messageId,
        idempotencyKey: idKey,
        messageType: template ? 'template' : 'text',
        status: 'sent',
      });
      await markIdempotency(db, idKey, { status: 'sent', phone, messageId });
      console.log(`[WA Birthday] Sent to ${maskPhone(phone)} (${idKey})`);
      counts.sent++;
    } catch (error) {
      if (idKey) {
        await markIdempotency(db, idKey, {
          status: 'failed',
          errorCode: error.message?.slice(0, 200) || 'birthday_send_failed',
        });
      }
      console.error(`[WA Birthday] Failed for ${userDoc.id}:`, error.message);
      counts.failed++;
    }
  }

  console.log(
    `[WA Birthday] Done: considered=${counts.considered}, sent=${counts.sent}, skipped=${counts.skipped}, failed=${counts.failed}, targetMmdd=${targetMmdd}, mockMode=${mockActive}`,
  );
  return counts;
}

exports.sendBirthdayGreetings = functions
  .runWith({ secrets: WHATSAPP_SEND_SECRETS })
  .region('asia-south1')
  .pubsub
  .schedule('0 8 * * *')
  .timeZone('Asia/Kolkata')
  .onRun((context) => birthdayHandler({}));

exports._birthdayHandler = birthdayHandler;
exports._todayInIST = todayInIST;
exports._addDaysToIST = addDaysToIST;
