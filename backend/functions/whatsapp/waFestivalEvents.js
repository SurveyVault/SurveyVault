'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { assertAdminRole } = require('./utils');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validateFestivalEvent({ name, date, templateId }) {
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw new HttpsError('invalid-argument', 'Festival name must be at least 2 characters.');
  }
  if (!date || !DATE_RE.test(date)) {
    throw new HttpsError('invalid-argument', 'date must be a YYYY-MM-DD string.');
  }
  // templateId is optional but must be a string if provided
  if (templateId !== undefined && templateId !== null && typeof templateId !== 'string') {
    throw new HttpsError('invalid-argument', 'templateId must be a string or null.');
  }
}

exports.createFestivalEvent = onCall({ region: 'asia-south1' }, async (request) => {
  await assertAdminRole(request.auth, admin.firestore());
  const { name, date, templateId } = request.data;
  validateFestivalEvent({ name, date, templateId });

  const db = admin.firestore();
  const ts = admin.firestore.FieldValue.serverTimestamp();
  const ref = await db.collection('wa_festival_events').add({
    name: name.trim(),
    date,
    templateId: templateId || null,
    archived: false,
    createdAt: ts,
    updatedAt: ts,
  });
  return { success: true, id: ref.id };
});

exports.updateFestivalEvent = onCall({ region: 'asia-south1' }, async (request) => {
  await assertAdminRole(request.auth, admin.firestore());
  const { id, name, date, templateId } = request.data;
  if (!id || typeof id !== 'string') {
    throw new HttpsError('invalid-argument', 'id is required.');
  }
  validateFestivalEvent({ name, date, templateId });

  const db = admin.firestore();
  const ref = db.collection('wa_festival_events').doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data().archived === true) {
    throw new HttpsError('not-found', 'Festival event not found.');
  }

  await ref.update({
    name: name.trim(),
    date,
    templateId: templateId || null,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return { success: true, id };
});

exports.archiveFestivalEvent = onCall({ region: 'asia-south1' }, async (request) => {
  await assertAdminRole(request.auth, admin.firestore());
  const { id } = request.data;
  if (!id || typeof id !== 'string') {
    throw new HttpsError('invalid-argument', 'id is required.');
  }

  const db = admin.firestore();
  const ref = db.collection('wa_festival_events').doc(id);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Festival event not found.');
  }

  await ref.update({
    archived: true,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return { success: true, id };
});

exports.listFestivalEvents = onCall({ region: 'asia-south1' }, async (request) => {
  await assertAdminRole(request.auth, admin.firestore());
  const includeArchived = request.data?.includeArchived === true;

  const db = admin.firestore();
  let q = db.collection('wa_festival_events').orderBy('date', 'asc');
  if (!includeArchived) {
    q = db.collection('wa_festival_events')
      .where('archived', '==', false)
      .orderBy('date', 'asc');
  }

  const snap = await q.get();
  const events = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return { events, total: events.length };
});

exports._validateFestivalEvent = validateFestivalEvent;
