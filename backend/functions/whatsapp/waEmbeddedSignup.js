'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const axios = require('axios');
const { WHATSAPP_SIGNUP_SECRETS } = require('../secrets');
const { assertAdminRole } = require('./utils');
const { graphUrl, safeMetaErrorMessage } = require('./waShared');

function pickSessionId(sessionInfo, ...keys) {
  for (const key of keys) {
    const value = sessionInfo?.[key];
    if (value) return String(value);
  }
  return null;
}

async function handler(request, deps = {}) {
  const { auth, data } = request;
  const db = deps.db || admin.firestore();
  const httpClient = deps.httpClient || axios;
  const env = deps.env || process.env;

  await assertAdminRole(auth, db);

  const code = data?.code;
  if (!code || typeof code !== 'string') {
    throw new HttpsError('invalid-argument', 'Embedded Signup code is required.');
  }

  const sessionInfo = data?.sessionInfo || data || {};
  const wabaId = pickSessionId(sessionInfo, 'wabaId', 'waba_id');
  const phoneNumberId = pickSessionId(sessionInfo, 'phoneNumberId', 'phone_number_id');
  const businessId = pickSessionId(sessionInfo, 'businessId', 'business_id');

  if (!wabaId) {
    throw new HttpsError(
      'invalid-argument',
      'WhatsApp Business Account ID (waba_id) is required from the Embedded Signup session.',
    );
  }

  if (!env.WHATSAPP_APP_ID || !env.WHATSAPP_APP_SECRET) {
    throw new HttpsError(
      'failed-precondition',
      'Embedded Signup is not configured. Set WHATSAPP_APP_ID and WHATSAPP_APP_SECRET via Firebase secrets.',
    );
  }

  let accessToken;
  try {
    const tokenResponse = await httpClient.get(graphUrl('oauth/access_token'), {
      params: {
        client_id: env.WHATSAPP_APP_ID,
        client_secret: env.WHATSAPP_APP_SECRET,
        code,
      },
    });
    accessToken = tokenResponse?.data?.access_token;
  } catch (error) {
    console.error('[WA Embedded Signup] Code exchange failed:', safeMetaErrorMessage(error));
    throw new HttpsError('permission-denied', safeMetaErrorMessage(error));
  }

  if (!accessToken) {
    throw new HttpsError('permission-denied', 'Meta did not return an access token for this code.');
  }

  try {
    await httpClient.post(
      graphUrl(`${wabaId}/subscribed_apps`),
      {},
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
  } catch (error) {
    console.error('[WA Embedded Signup] App subscription failed:', safeMetaErrorMessage(error));
    throw new HttpsError('failed-precondition', safeMetaErrorMessage(error));
  }

  let resolvedPhoneId = phoneNumberId;
  let phoneDisplayNumber = null;
  try {
    const phonesResponse = await httpClient.get(graphUrl(`${wabaId}/phone_numbers`), {
      params: { fields: 'id,display_phone_number,verified_name,quality_rating' },
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const phones = phonesResponse?.data?.data || [];
    const chosen = resolvedPhoneId
      ? phones.find((phone) => String(phone.id) === resolvedPhoneId)
      : phones[0];
    if (!chosen) {
      throw new HttpsError(
        'failed-precondition',
        'No phone number was found for this WhatsApp Business Account.',
      );
    }
    resolvedPhoneId = String(chosen.id);
    phoneDisplayNumber = chosen.display_phone_number || null;
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error('[WA Embedded Signup] Phone discovery failed:', safeMetaErrorMessage(error));
    throw new HttpsError('failed-precondition', safeMetaErrorMessage(error));
  }

  await db.collection('settings').doc('whatsapp').set({
    wabaId,
    phoneNumberId: resolvedPhoneId,
    phoneDisplayNumber,
    businessId: businessId || null,
    coexistence: true,
    embeddedSignupCompletedAt: admin.firestore.FieldValue.serverTimestamp(),
    embeddedSignupCompletedBy: auth.uid,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });

  console.log(
    `[WA Embedded Signup] Linked WABA ${wabaId} and phone ${resolvedPhoneId} by uid=${auth.uid}. ` +
    'The exchanged token was used once and was not stored — configure WHATSAPP_API_TOKEN secret.',
  );

  return {
    success: true,
    wabaId,
    phoneNumberId: resolvedPhoneId,
    phoneDisplayNumber,
    businessId: businessId || null,
    coexistence: true,
    tokenStored: false,
    nextStep: 'Create a permanent system-user token and store it as the WHATSAPP_API_TOKEN secret.',
  };
}

exports.exchangeWhatsAppEmbeddedSignup = onCall({
  region: 'asia-south1',
  secrets: WHATSAPP_SIGNUP_SECRETS,
}, handler);

exports._handler = handler;
