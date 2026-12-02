'use strict';

const admin = require('firebase-admin');
const { isAllowedNotificationLink } = require('../notifications/notificationLinks');
const { escapeHtml } = require('../email/templates');
const { notificationId, mailId } = require('../notifications/notificationIds');

const TRANSACTION_CHUNK_SIZE = 100;

function chunkArray(items, size) {
  const limit = Math.max(1, Math.min(size || TRANSACTION_CHUNK_SIZE, TRANSACTION_CHUNK_SIZE));
  const chunks = [];
  for (let index = 0; index < items.length; index += limit) {
    chunks.push(items.slice(index, index + limit));
  }
  return chunks;
}

function normalizeRecipients(userIds) {
  const values = Array.isArray(userIds) ? userIds : [userIds];
  const seen = new Set();
  const recipients = [];
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const uid = String(value);
    if (!uid.trim() || seen.has(uid)) continue;
    seen.add(uid);
    recipients.push(uid);
  }
  return recipients;
}

function fallbackEmailHtml(title, message, link) {
  const safeUrl = `https://thesurveyvault.com${link}`;
  return `
    <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
      <h2 style="color: #f59e0b;">${escapeHtml(title)}</h2>
      <p>${escapeHtml(message)}</p>
      <a href="${escapeHtml(safeUrl)}" style="display: inline-block; padding: 10px 20px; background-color: #f59e0b; color: #fff; text-decoration: none; border-radius: 5px; margin-top: 20px;">View Details</a>
    </div>
  `;
}

async function writeNotifications(db, params = {}, deps = {}) {
  const {
    userIds,
    title = '',
    message = '',
    type = 'general',
    link = '/',
    createdBy = 'system',
    sendEmail = false,
    isAdmin = false,
    htmlContent = null,
    idempotencyKey = null,
  } = params;

  const timestamp = deps.timestamp || (() => admin.firestore.FieldValue.serverTimestamp());
  const createdAt = timestamp();
  const safeLink = isAllowedNotificationLink(link) ? link : '/';
  const key = idempotencyKey === null || idempotencyKey === undefined ? null : String(idempotencyKey);
  const shouldEmail = Boolean(isAdmin || sendEmail);
  const emailHtml = htmlContent === null || htmlContent === undefined
    ? fallbackEmailHtml(title, message, safeLink)
    : htmlContent;
  const recipients = normalizeRecipients(userIds);

  const writtenNotificationIds = [];
  const resolvedNotificationIds = [];
  let written = 0;
  let skipped = 0;
  let mailWritten = 0;

  for (const chunk of chunkArray(recipients, deps.chunkSize)) {
    const result = await db.runTransaction(async (tx) => {
      const plans = [];
      for (const uid of chunk) {
        const notificationRef = key
          ? db.collection('notifications').doc(notificationId(key, uid))
          : db.collection('notifications').doc();
        const notificationSnap = await tx.get(notificationRef);
        let email = null;
        let mailRef = null;
        let mailExists = false;

        if (shouldEmail && !notificationSnap.exists) {
          const userSnap = await tx.get(db.collection('users').doc(uid));
          if (userSnap.exists) {
            const userData = userSnap.data() || {};
            email = userData.email || null;
          }
          if (email) {
            mailRef = key
              ? db.collection('mail').doc(mailId(key, uid))
              : db.collection('mail').doc();
            const mailSnap = await tx.get(mailRef);
            mailExists = Boolean(mailSnap && mailSnap.exists);
          }
        }

        plans.push({ uid, notificationRef, exists: Boolean(notificationSnap.exists), email, mailRef, mailExists });
      }

      const chunkWrittenIds = [];
      const chunkResolvedIds = [];
      let chunkWritten = 0;
      let chunkSkipped = 0;
      let chunkMailWritten = 0;

      for (const plan of plans) {
        chunkResolvedIds.push(plan.notificationRef.id);
        if (plan.exists) {
          chunkSkipped += 1;
          continue;
        }

        tx.set(plan.notificationRef, {
          userId: plan.uid,
          title,
          message,
          type,
          link: safeLink,
          read: false,
          is_read: false,
          createdAt,
          created_at: createdAt,
          createdBy,
          ...(key ? { idempotencyKey: key } : {}),
        });
        chunkWritten += 1;
        chunkWrittenIds.push(plan.notificationRef.id);

        if (shouldEmail && plan.email && plan.mailRef && !plan.mailExists) {
          tx.set(plan.mailRef, {
            to: plan.email,
            message: {
              subject: title,
              html: emailHtml,
            },
            created_at: createdAt,
          });
          chunkMailWritten += 1;
        }
      }

      return { chunkWritten, chunkSkipped, chunkMailWritten, chunkWrittenIds, chunkResolvedIds };
    });

    written += result.chunkWritten;
    skipped += result.chunkSkipped;
    mailWritten += result.chunkMailWritten;
    writtenNotificationIds.push(...result.chunkWrittenIds);
    resolvedNotificationIds.push(...result.chunkResolvedIds);
  }

  return {
    written,
    skipped,
    notificationIds: writtenNotificationIds,
    writtenNotificationIds,
    resolvedNotificationIds,
    mailWritten,
  };
}

module.exports = {
  writeNotifications,
  chunkArray,
  fallbackEmailHtml,
  TRANSACTION_CHUNK_SIZE,
};
