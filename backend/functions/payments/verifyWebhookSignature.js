const crypto = require('crypto');

/**
 * Computes the Cashfree webhook signature.
 * Per Cashfree docs: base64( HMAC-SHA256( timestamp + rawBody, secretKey ) ).
 *
 * @param {string} timestamp  - value of the `x-webhook-timestamp` header
 * @param {string} rawBody    - the raw request body as a string
 * @param {string} secretKey  - Cashfree secret key
 * @returns {string} base64-encoded signature
 */
function computeWebhookSignature(timestamp, rawBody, secretKey) {
  return crypto
    .createHmac('sha256', secretKey)
    .update(timestamp + rawBody)
    .digest('base64');
}

/**
 * Verifies an incoming Cashfree webhook signature in constant time.
 * Returns false when any required input is missing.
 *
 * @param {{ timestamp?: string, signature?: string, rawBody?: string, secretKey?: string }} params
 * @returns {boolean}
 */
function verifyWebhookSignature({ timestamp, signature, rawBody, secretKey }) {
  if (!timestamp || !signature || !rawBody || !secretKey) {
    return false;
  }

  const expected = computeWebhookSignature(timestamp, rawBody, secretKey);
  const providedBuf = Buffer.from(String(signature), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

module.exports = { computeWebhookSignature, verifyWebhookSignature };
