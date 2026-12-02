'use strict';
const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');
const { WHATSAPP_SEND_SECRETS } = require('../secrets');
const { isMockMode } = require('./utils');
const { _todayInIST } = require('./sendBirthdayGreetings');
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

async function loadTemplate(db, templateId) {
  if (!templateId) return null;
  const snap = await db.collection('wa_templates').doc(String(templateId)).get();
  if (!snap.exists || snap.data().archived) return null;
  return { id: snap.id || String(templateId), ...snap.data() };
}

async function festivalHandler(context, deps = {}, legacyNow) {
  const db = deps && typeof deps.collection === 'function' ? deps : (deps.db || admin.firestore());
  const now = legacyNow || deps.now || new Date();
  const httpClient = deps.httpClient || axios;
  const env = deps.env || process.env;

  const counts = { events: 0, considered: 0, sent: 0, skipped: 0, failed: 0 };

  const today = _todayInIST(now);
  const todayStr = today.yyyymmdd;
  const mockActive = await isMockMode(db);

  if (!mockActive && !hasCredentials(env)) {
    console.error('[WA Festival] Credentials missing. Cannot send live messages.');
    return counts;
  }

  const eventsSnap = await db.collection('wa_festival_events')
    .where('archived', '==', false)
    .where('date', '==', todayStr)
    .get();

  if (eventsSnap.empty) {
    console.log(`[WA Festival] No events scheduled for ${todayStr}.`);
    return counts;
  }

  const customersSnap = await db.collection('users')
    .where('whatsapp_consent', '==', true)
    .get();

  const candidateCustomers = customersSnap.docs.filter((d) => {
    const u = d.data();
    return u.role === 'client' && u.whatsapp_opted_out !== true && normalizePhone(u.phone);
  });

  if (candidateCustomers.length === 0) {
    console.log('[WA Festival] No eligible customers with consent.');
    return counts;
  }

  for (const eventDoc of eventsSnap.docs) {
    counts.events++;
    const event = eventDoc.data();
    const eventId = eventDoc.id;

    let template = null;
    try {
      template = await loadTemplate(db, event.templateId);
      if (template) {
        assertTemplateSendable(template, { requireApproved: !mockActive });
      }
    } catch (error) {
      console.error(`[WA Festival] Template invalid for event "${event.name}":`, error.message);
      counts.skipped += candidateCustomers.length;
      continue;
    }

    if (!mockActive && !template) {
      console.error(`[WA Festival] No approved template configured for event "${event.name}".`);
      counts.skipped += candidateCustomers.length;
      continue;
    }

    for (const userDoc of candidateCustomers) {
      counts.considered++;
      let idKey = null;
      try {
        const fresh = await db.collection('users').doc(userDoc.id).get();
        if (!fresh.exists) {
          counts.skipped++;
          continue;
        }
        const user = fresh.data();
        if (user.whatsapp_consent !== true || user.whatsapp_opted_out === true || user.role !== 'client') {
          counts.skipped++;
          continue;
        }
        const phone = normalizePhone(user.phone);
        if (!phone) {
          counts.skipped++;
          continue;
        }

        idKey = `festival-${eventId}-${userDoc.id}-${todayStr}`;
        const claim = await claimIdempotency(db, idKey, { phone });
        if (!claim.claimed) {
          counts.skipped++;
          continue;
        }

        const params = {
          name: user.name || 'Customer',
          festival: event.name || 'Festival',
        };
        const messageText = template
          ? renderTemplate(template.body, params)
          : `Happy ${params.festival}! 🎉 Warm wishes from SurveyVault.`;
        const payload = template
          ? buildTemplatePayload(phone, template, params)
          : buildTextPayload(phone, messageText);
        const preview = template
          ? `Template: ${template.name || template.metaName}`
          : messageText.slice(0, 100);

        if (mockActive) {
          await writeSendLog(db, {
            callerUid: 'system/sendFestivalGreetings',
            phone,
            messagePreview: preview,
            idempotencyKey: idKey,
            messageType: template ? 'template' : 'text',
            status: 'mock',
          });
          await markIdempotency(db, idKey, { status: 'mock', phone });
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
          callerUid: 'system/sendFestivalGreetings',
          phone,
          messagePreview: preview,
          messageId,
          idempotencyKey: idKey,
          messageType: template ? 'template' : 'text',
          status: 'sent',
        });
        await markIdempotency(db, idKey, { status: 'sent', phone, messageId });
        console.log(`[WA Festival] Sent to ${maskPhone(phone)} for "${event.name}"`);
        counts.sent++;
      } catch (error) {
        if (idKey) {
          await markIdempotency(db, idKey, {
            status: 'failed',
            errorCode: error.message?.slice(0, 200) || 'festival_send_failed',
          });
        }
        console.error(`[WA Festival] Failed for ${userDoc.id}/${eventId}:`, error.message);
        counts.failed++;
      }
    }

    console.log(`[WA Festival] Processed event "${event.name}" on ${todayStr}`);
  }

  console.log(
    `[WA Festival] Done: events=${counts.events}, considered=${counts.considered}, sent=${counts.sent}, skipped=${counts.skipped}, failed=${counts.failed}, mockMode=${mockActive}`,
  );
  return counts;
}

exports.sendFestivalGreetings = functions
  .runWith({ secrets: WHATSAPP_SEND_SECRETS })
  .region('asia-south1')
  .pubsub
  .schedule('0 8 * * *')
  .timeZone('Asia/Kolkata')
  .onRun((context) => festivalHandler({}));

exports._festivalHandler = festivalHandler;
