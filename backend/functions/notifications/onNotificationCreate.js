'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { isAllowedNotificationLink } = require('./notificationLinks');

if (!admin.apps.length) {
  admin.initializeApp();
}

const MULTICAST_CHUNK_SIZE = 500;
const MAX_TOKENS = 1000;
const MAX_TOKEN_LENGTH = 2048;

const INVALID_TOKEN_CODES = new Set([
  'messaging/invalid-registration-token',
  'messaging/registration-token-not-registered',
  'messaging/invalid-argument',
]);

const TRANSIENT_CODES = new Set([
  'ETIMEDOUT',
  'ECONNRESET',
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ERR_NETWORK',
  'DEADLINE_EXCEEDED',
  'UNAVAILABLE',
  'ABORTED',
  'RESOURCE_EXHAUSTED',
  'MESSAGING/INTERNAL-ERROR',
  'MESSAGING/SERVER-UNAVAILABLE',
  'MESSAGING/TOO-MANY-REQUESTS',
  'MESSAGING/QUOTA-EXCEEDED',
  '4',
  '8',
  '10',
  '14',
  '429',
  '500',
  '502',
  '503',
  '504',
]);

function safeText(value, fallback, maxLength) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : fallback;
}

function safeLink(value) {
  return isAllowedNotificationLink(value) ? value : '/';
}

function isValidToken(value) {
  if (typeof value !== 'string') return false;
  const token = value.trim();
  return Boolean(token) && token.length <= MAX_TOKEN_LENGTH && !/[\u0000-\u001f\u007f]/.test(token);
}

function chunkTokens(tokens) {
  const chunks = [];
  for (let index = 0; index < tokens.length; index += MULTICAST_CHUNK_SIZE) {
    chunks.push(tokens.slice(index, index + MULTICAST_CHUNK_SIZE));
  }
  return chunks;
}

function arraysEqual(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function isTransientError(error) {
  const code = typeof error === 'string'
    ? error
    : (error && (error.code || (error.error && error.error.code)));
  if (code === null || code === undefined) return false;
  const normalized = String(code).toUpperCase();
  if (TRANSIENT_CODES.has(normalized)) return true;
  return /^(5\d{2}|429)$/.test(String(code));
}

async function _handler(snap, context, deps = {}) {
  const notification = snap.data() || {};
  const userId = notification.userId;

  if (typeof userId !== 'string' || !userId.trim() || userId.length > 128) {
    console.log('[FCM] Invalid userId on notification, skipping push.');
    return null;
  }

  try {
    const db = deps.db || admin.firestore();
    const messaging = deps.messaging || admin.messaging();
    const userRef = db.collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      console.log(`[FCM] User ${userId} not found in Firestore, skipping push.`);
      return null;
    }

    const userData = userDoc.data() || {};
    const rawTokens = Array.isArray(userData.fcmTokens) ? userData.fcmTokens : [];
    const rawLastToken = userData.lastUsedToken;
    const lastTokenPresent = Object.prototype.hasOwnProperty.call(userData, 'lastUsedToken');
    const lastToken = isValidToken(rawLastToken) ? rawLastToken.trim() : null;
    const storedTokens = [...new Set(rawTokens.filter(isValidToken).map((token) => token.trim()))]
      .slice(0, MAX_TOKENS);

    if (lastToken && !storedTokens.includes(lastToken) && storedTokens.length < MAX_TOKENS) {
      storedTokens.push(lastToken);
    }

    const tokens = storedTokens.slice(0, MAX_TOKENS);
    const lastTokenInvalid = lastTokenPresent && !lastToken;
    const invalidTokens = [];
    const transientErrors = [];

    if (tokens.length > 0) {
      const message = {
        notification: {
          title: safeText(notification.title, 'SurveyVault', 200),
          body: safeText(notification.message, 'You have a new notification', 2000),
        },
        data: {
          notificationId: context && context.params ? context.params.notificationId || '' : '',
          type: safeText(notification.type, 'general', 64),
          link: safeLink(notification.link),
          click_action: 'FLUTTER_NOTIFICATION_CLICK',
        },
        android: {
          priority: 'high',
          notification: {
            channelId: 'surveyvault_default',
            icon: 'ic_notification',
            color: '#f59e0b',
            sound: 'default',
          },
        },
      };

      console.log(`[FCM] Sending push to ${tokens.length} token(s) for user ${userId}`);

      for (const tokenChunk of chunkTokens(tokens)) {
        let response;
        try {
          response = await messaging.sendEachForMulticast({
            tokens: tokenChunk,
            ...message,
          });
        } catch (error) {
          if (isTransientError(error)) throw error;
          console.error('[FCM] Error sending push notification:', error);
          return null;
        }

        const responses = Array.isArray(response.responses) ? response.responses : [];
        responses.forEach((resp, index) => {
          if (!resp || resp.success) return;
          const errorCode = resp.error && resp.error.code;
          if (INVALID_TOKEN_CODES.has(errorCode)) {
            invalidTokens.push(tokenChunk[index]);
            return;
          }
          if (isTransientError(resp.error)) {
            transientErrors.push(resp.error);
            return;
          }
          console.error('[FCM] Token failed:', errorCode, resp.error && resp.error.message);
        });
      }
    }

    if (transientErrors.length > 0) {
      const error = new Error('Transient FCM failure');
      error.code = transientErrors[0].code || 'messaging/server-unavailable';
      throw error;
    }

    const finalTokens = tokens.filter((token) => !invalidTokens.includes(token));
    const lastTokenRejected = Boolean(lastToken && invalidTokens.includes(lastToken));
    const storedTokensChanged = !arraysEqual(rawTokens, finalTokens);
    if (storedTokensChanged || lastTokenInvalid || lastTokenRejected) {
      const update = {};
      if (storedTokensChanged) update.fcmTokens = finalTokens;
      if (lastTokenInvalid || lastTokenRejected) {
        update.lastUsedToken = admin.firestore.FieldValue.delete();
      }
      await userRef.update(update);
    }

    console.log(`[FCM] Push completed for user ${userId}`);
    return null;
  } catch (error) {
    if (isTransientError(error)) {
      console.error('[FCM] Transient error, retrying:', error);
      throw error;
    }
    console.error('[FCM] Error sending push notification:', error);
    return null;
  }
}

exports.onNotificationCreate = functions
  .region('asia-south1')
  .firestore
  .document('notifications/{notificationId}')
  .onCreate((snap, context) => _handler(snap, context));

exports._handler = _handler;
exports.MULTICAST_CHUNK_SIZE = MULTICAST_CHUNK_SIZE;
exports.MAX_TOKENS = MAX_TOKENS;
exports.isTransientError = isTransientError;
