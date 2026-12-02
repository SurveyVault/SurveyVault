'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { assertAdminRole } = require('./utils');
const { normalizePhone, maskPhone, recordConsentEvent } = require('./waShared');

/**
 * updateWAConsent — admin callable
 *
 * Sets or clears WhatsApp consent for a specific user.
 * Consent is stored on the user document so it travels with the record.
 * Every change is written to whatsapp_consent_events for audit.
 *
 * Payload: { userId: string, consent: boolean, source?: string }
 * Returns: { success: true, userId, consent }
 */
exports.updateWAConsent = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const { userId, consent } = data;
  if (!userId || typeof userId !== 'string') {
    throw new HttpsError('invalid-argument', 'userId is required.');
  }
  if (typeof consent !== 'boolean') {
    throw new HttpsError('invalid-argument', 'consent must be a boolean.');
  }

  const userRef = db.collection('users').doc(userId);
  const snap = await userRef.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'User not found.');
  }
  const user = snap.data();

  const update = {
    whatsapp_consent: consent,
    whatsapp_consent_at: admin.firestore.FieldValue.serverTimestamp(),
    whatsapp_consent_source: 'admin_dashboard',
    whatsapp_opted_out: !consent,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (consent) {
    update.whatsapp_opt_out_source = admin.firestore.FieldValue.delete();
    update.whatsapp_opt_out_at = admin.firestore.FieldValue.delete();
    update.whatsapp_opt_out_keyword = admin.firestore.FieldValue.delete();
  } else {
    update.whatsapp_opt_out_source = 'admin_dashboard';
    update.whatsapp_opt_out_at = admin.firestore.FieldValue.serverTimestamp();
  }

  await userRef.set(update, { merge: true });

  await recordConsentEvent(db, {
    userId,
    phoneMasked: maskPhone(normalizePhone(user.phone)),
    action: consent ? 'opt_in_admin' : 'opt_out_admin',
    source: 'admin_dashboard',
    actorUid: auth.uid,
  });

  console.log(`[WA Consent] ${consent ? 'Granted' : 'Revoked'} consent for ${userId} by uid=${auth.uid}`);
  return { success: true, userId, consent };
});

/**
 * getConsentedCustomers — admin callable
 *
 * Returns customers who have explicitly consented to WhatsApp messages
 * and have not opted out. Phone numbers are included (needed for campaigns)
 * but the response is admin-only so this is safe.
 *
 * Payload: { limit?: number }  max 200
 * Returns: { customers: [{ id, name, phone, whatsapp_consent_at }], total }
 */
exports.getConsentedCustomers = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const limit = Math.min(Math.max(parseInt(data?.limit ?? 200, 10) || 200, 1), 200);

  const snap = await db
    .collection('users')
    .where('role', '==', 'client')
    .where('whatsapp_consent', '==', true)
    .limit(limit)
    .get();

  const customers = snap.docs
    .map((d) => {
      const u = d.data();
      if (u.whatsapp_opted_out === true) return null;
      if (!normalizePhone(u.phone)) return null;
      return {
        id: d.id,
        name: u.name || u.displayName || '',
        phone: u.phone,
        whatsapp_consent_at: u.whatsapp_consent_at?.toDate?.()?.toISOString?.() ?? null,
      };
    })
    .filter(Boolean);

  return { customers, total: customers.length };
});
