'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { assertAdminRole } = require('./utils');

const SETTINGS_DOC = 'wa_birthday';

exports.getBirthdaySettings = onCall({ region: 'asia-south1' }, async (request) => {
  await assertAdminRole(request.auth, admin.firestore());
  const db = admin.firestore();
  const snap = await db.collection('settings').doc(SETTINGS_DOC).get();
  if (!snap.exists) {
    return { enabled: false, templateId: null, daysBefore: 0 };
  }
  const data = snap.data();
  return {
    enabled: data.enabled === true,
    templateId: data.templateId || null,
    daysBefore: typeof data.daysBefore === 'number' ? data.daysBefore : 0,
  };
});

exports.setBirthdaySettings = onCall({ region: 'asia-south1' }, async (request) => {
  await assertAdminRole(request.auth, admin.firestore());
  const { enabled, templateId, daysBefore } = request.data;

  if (typeof enabled !== 'boolean') {
    throw new HttpsError('invalid-argument', 'enabled must be a boolean.');
  }
  const db_val = typeof daysBefore === 'number' ? daysBefore : 0;
  if (db_val < 0 || db_val > 7) {
    throw new HttpsError('invalid-argument', 'daysBefore must be between 0 and 7.');
  }

  const db = admin.firestore();
  const updates = {
    enabled,
    daysBefore: db_val,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (templateId !== undefined) updates.templateId = templateId || null;

  await db.collection('settings').doc(SETTINGS_DOC).set(updates, { merge: true });
  return { success: true, enabled, daysBefore: db_val };
});
