const admin = require('firebase-admin');
const functions = require('firebase-functions');
const axios = require('axios');
const { checkAndLogQuota } = require('./quotaCheck');

const db = admin.firestore();

/**
 * Send an email using Maileroo
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} htmlContent - HTML body
 * @param {string} eventType - Event type for logging
 */
exports.sendEmail = async (to, subject, htmlContent, eventType) => {
  if (!to || !to.includes('@')) return false;

  try {
    // 1. Check Global Email Settings feature flag
    const settingsDoc = await db.collection('settings').doc('email_settings').get();
    const settings = settingsDoc.exists ? settingsDoc.data() : { enabled: true };
    
    // If master switch is off, or specific event is disabled, abort
    if (settings.enabled === false || settings[eventType] === false) {
      console.log(`[Maileroo] Skipped ${eventType} to ${to} (disabled in settings)`);
      return false;
    }

    // 2. Load API credentials from Functions config
    // To set: firebase functions:config:set maileroo.api_key="KEY"
    const apiKey = functions.config().maileroo?.api_key || process.env.MAILEROO_API_KEY;
    const fromName = functions.config().maileroo?.from_name || process.env.MAILEROO_FROM_NAME || 'SurveyVault';
    const fromEmail = functions.config().maileroo?.from_email || process.env.MAILEROO_FROM_EMAIL || 'mahendrababu2026@gmail.com';
    const replyTo = 'mahendrababu2026@gmail.com';

    if (!apiKey) {
      console.error('[Maileroo] Missing API Key');
      return false;
    }

    // 3. Maileroo API Payload
    const payload = {
      from: `${fromName} <${fromEmail}>`,
      to: to,
      subject: subject,
      html: htmlContent,
      reply_to: replyTo
    };

    // 4. Send request
    const response = await axios.post('https://smtp.maileroo.com/api/v1/send', payload, {
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json'
      }
    });

    // 5. Log success
    await db.collection('email_logs').add({
      to,
      subject,
      type: eventType,
      status: 'success',
      messageId: response.data?.message_id || 'unknown',
      sent_at: admin.firestore.FieldValue.serverTimestamp()
    });

    // 6. Check quota asynchronously
    checkAndLogQuota().catch(console.error);

    return true;

  } catch (error) {
    console.error(`[Maileroo] Failed to send ${eventType} to ${to}:`, error.response?.data || error.message);
    
    // Log failure
    await db.collection('email_logs').add({
      to,
      subject,
      type: eventType,
      status: 'error',
      error: error.response?.data || error.message,
      sent_at: admin.firestore.FieldValue.serverTimestamp()
    });

    return false;
  }
};
