'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const {
  WHATSAPP_STATUS_SECRETS,
  WHATSAPP_API_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID,
  WHATSAPP_VERIFY_TOKEN,
  WHATSAPP_APP_SECRET,
} = require('../secrets');
const { assertAdminRole } = require('./utils');
const { getGraphApiVersion } = require('./waShared');

/**
 * getWhatsAppStatus — callable (admin only)
 *
 * Returns the current mock mode flag and whether API configuration is present.
 * Never returns secret values.
 */
exports.getWhatsAppStatus = onCall({
  region: 'asia-south1',
  secrets: WHATSAPP_STATUS_SECRETS,
}, async (request) => {
  const { auth } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const waSettings = await db.collection('settings').doc('whatsapp').get();
  const settings = waSettings.exists ? waSettings.data() : {};
  const mockMode = !waSettings.exists || settings?.mockMode !== false;

  return {
    mockMode,
    credentialsConfigured: Boolean(
      WHATSAPP_API_TOKEN.value() && WHATSAPP_PHONE_NUMBER_ID.value(),
    ),
    verifyTokenConfigured: Boolean(WHATSAPP_VERIFY_TOKEN.value()),
    appSecretConfigured: Boolean(WHATSAPP_APP_SECRET.value()),
    wabaConfigured: Boolean(process.env.WHATSAPP_WABA_ID || settings?.wabaId),
    phoneNumberConfigured: Boolean(
      WHATSAPP_PHONE_NUMBER_ID.value() || settings?.phoneNumberId,
    ),
    coexistenceEnabled: settings?.coexistence === true,
    graphApiVersion: getGraphApiVersion(),
  };
});

/**
 * setWhatsAppMockMode — callable (admin only)
 *
 * Persists the mock mode flag to settings/whatsapp.
 * Payload: { mockMode: boolean }
 */
exports.setWhatsAppMockMode = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const { mockMode } = data;
  if (typeof mockMode !== 'boolean') {
    throw new HttpsError('invalid-argument', 'mockMode must be a boolean.');
  }

  await db.collection('settings').doc('whatsapp').set({ mockMode }, { merge: true });
  console.log(`[WA Settings] Mock mode set to ${mockMode} by uid=${auth.uid}`);
  return { success: true, mockMode };
});
