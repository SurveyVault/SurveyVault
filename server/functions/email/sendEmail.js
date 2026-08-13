const admin = require('firebase-admin');
const functions = require('firebase-functions');
const axios = require('axios');
const { checkAndLogQuota } = require('./quotaCheck');


/**
 * Send an email using Sender.net
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} htmlContent - HTML body
 * @param {string} eventType - Event type for logging
 */
exports.sendEmail = async (to, subject, htmlContent, eventType) => {
  if (!to || !to.includes('@')) return false;

  try {
    // 1. Check Global Email Settings feature flag
    const settingsDoc = await admin.firestore().collection('settings').doc('email_settings').get();
    const settings = settingsDoc.exists ? settingsDoc.data() : { enabled: true };
    
    // If master switch is off, or specific event is disabled, abort
    if (settings.enabled === false || settings[eventType] === false) {
      console.log(`[Sender] Skipped ${eventType} to ${to} (disabled in settings)`);
      return false;
    }

    // 2. Load API credentials from Functions config
    const token = functions.config().sender?.api_key || process.env.VITE_SENDER_API_KEY || process.env.SENDER_API_KEY;
    const fromEmail = 'gademahendrababu@thesurveyvault.com';
    const fromName = 'SurveyVault';

    if (!token) {
      console.error('[Sender] Missing API Key');
      return false;
    }

    // 3. Sender.net API Payload
    const payload = {
      from: {
        email: fromEmail,
        name: fromName
      },
      to: {
        email: to
      },
      subject: subject,
      html: htmlContent
    };

    // 4. Send request
    const response = await axios.post('https://api.sender.net/v2/message/send', payload, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });

    // 5. Log success
    await admin.firestore().collection('email_logs').add({
      to,
      subject,
      type: eventType,
      status: 'success',
      messageId: 'sender-api',
      sent_at: admin.firestore.FieldValue.serverTimestamp()
    });

    // 6. Check quota asynchronously
    checkAndLogQuota().catch(console.error);

    return true;

  } catch (error) {
    console.error(`[Sender] Failed to send ${eventType} to ${to}:`, error.response?.data || error.message);
    
    // Log failure
    await admin.firestore().collection('email_logs').add({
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
