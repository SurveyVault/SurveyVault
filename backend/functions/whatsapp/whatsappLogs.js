'use strict';
const { onCall } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { assertAdminRole } = require('./utils');
const { maskPhone } = require('./waShared');

/**
 * getWhatsAppLogs — callable (admin only)
 *
 * Returns paginated, read-only entries from whatsapp_send_log ordered newest first.
 * Phone numbers are masked — only the last 4 digits are returned.
 *
 * Payload: { limit?: number }   (max 100, default 50)
 */
exports.getWhatsAppLogs = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  const db = admin.firestore();
  await assertAdminRole(auth, db);

  const limit = Math.min(Math.max(parseInt(data?.limit ?? 50, 10) || 50, 1), 100);

  const snapshot = await db
    .collection('whatsapp_send_log')
    .orderBy('sentAt', 'desc')
    .limit(limit)
    .get();

  const logs = snapshot.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      callerUid: d.callerUid ?? null,
      phone: maskPhone(d.phone || d.phoneMasked),
      messagePreview: d.messagePreview ?? '',
      messageId: d.messageId ?? null,
      status: d.status ?? 'sent',
      messageType: d.messageType ?? 'text',
      templateName: d.templateName ?? null,
      error: d.error ?? null,
      idempotencyKey: d.idempotencyKey ?? null,
      sentAt: d.sentAt?.toDate?.()?.toISOString?.() ?? null,
    };
  });

  return { logs, total: snapshot.size };
});

exports._maskPhone = maskPhone;
