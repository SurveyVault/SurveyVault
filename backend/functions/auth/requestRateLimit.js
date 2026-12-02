'use strict';

const crypto = require('node:crypto');

function rateLimitKey(namespace, parts) {
  return crypto.createHash('sha256')
    .update([namespace, ...parts].join('|'))
    .digest('hex');
}

async function consumeRequestRateLimit({
  db,
  key,
  now,
  windowMs,
  cooldownMs,
  maxRequests,
  collection = 'otp_rate_limits',
  cooldownMessage = 'Please wait before requesting another code.',
  limitMessage = 'Too many verification requests. Please try again later.',
}) {
  const ref = db.collection(collection).doc(key);
  const currentMs = now.getTime();

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const data = snapshot?.exists && typeof snapshot.data === 'function' ? snapshot.data() : {};
    const windowStart = Number(data.windowStartMs);
    const count = Number(data.count || 0);
    const lastRequest = Number(data.lastRequestMs);
    const inWindow = Number.isFinite(windowStart) && currentMs - windowStart < windowMs;
    const requests = inWindow ? count : 0;

    if (Number.isFinite(lastRequest) && currentMs - lastRequest < cooldownMs) {
      return { code: 'resource-exhausted', message: cooldownMessage };
    }
    if (requests >= maxRequests) {
      return { code: 'resource-exhausted', message: limitMessage };
    }

    transaction.set(ref, {
      windowStartMs: inWindow ? windowStart : currentMs,
      count: requests + 1,
      lastRequestMs: currentMs,
    }, { merge: true });
    return null;
  });
}

module.exports = { rateLimitKey, consumeRequestRateLimit };
