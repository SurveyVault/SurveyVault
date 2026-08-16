const admin = require('firebase-admin');
const functions = require('firebase-functions');
const axios = require('axios');
const { checkAndLogQuota } = require('./quotaCheck');
const nodemailer = require('nodemailer');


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
    const token = functions.config().sender?.api_key || process.env.VITE_SENDER_API_KEY || process.env.SENDER_API_KEY || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIxIiwianRpIjoiNDJhYzE1YWNmMzc5ZWMzYWFmZGM0ZjczNTk0OTg5MWVjY2MxMTMyNDIyZDkwYzY2NGIwOGE3NzI3OTQzNjA5ZmFhNmNjZGZmY2NlMGE1MTgiLCJpYXQiOjE3ODI5MTQ2MjAuOTA2NzE5LCJuYmYiOjE3ODI5MTQ2MjAuOTA2NzIzLCJleHAiOjQ5MzY1MTQ2MjAuOTAzNDQ4LCJzdWIiOiIxMDgzMjY5Iiwic2NvcGVzIjpbXX0.kU0WIpASZUcKMSVs2WNYYHihkjUToqji7N_iwQAcGjmG1VtXMgish8v0tm5175adpeckRFQaquIBl3M4b6vcpdG5HY2rR8IOXl1K3Rl34XAsQfFJJU3LNoqQdg5fDj558sSgiWsUnHVpiKKdVVaQcuVeHG5CZPmFdwzyHKvZKfBsBz9yVoHxw3HVMy8Pnb5MbCCgYFeCBH-GuizV6pML4a8EKgzQlv6vQxgNxq090fZ9YsYlM8G0Pb6EkPASH9IzdevjCwbyu-7yo2zN2a2ri3r-hd8DTTiCi9jTEMoXxz5DK0LL41EaDPxRB7vgG5GTbAtpV_imXbuIO7sDuG30AzcbnCkYf8XPdclm-kuvDO4IOUvCBVfGiThVPqqHroEBG1UZJ7JMLxp6mGc3LHeZxCtDU73RoWde1vcAxuu8aiIxQRX8GbeoHhiFmQ3pv77dgqCGh8RiYalRgLwGDxZc2IgdRUN7-xx1UY4bQCna6Oc7LS18vEaVGn5EvHj2y3uHVIDeFtTlFuxnGxnOrA35mX28QuzYHxWN5GcWnjiJ4If5SBbT44x5Cspmo8Z_RJYNRWykZRSA_vnzEFs-9h3oWmCCFlYlOQ2QX8vI56N6cjD6HVaNRWROzyv6Mja8O4bodlophhiTWvZ1eCHDgMcp4TPEHANYJeEztQsqUysLCNo';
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
    try {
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
    } catch (senderErr) {
      console.warn(`[Sender] Failed to send to ${to}, attempting NodeMailer fallback...`);
      
      // Fallback to Nodemailer if Sender API fails (e.g. suppression list)
      const transporter = nodemailer.createTransport({
        host: 'smtp.hostinger.com',
        port: 465,
        secure: true,
        auth: {
          user: 'no-reply@thesurveyvault.com', // Using standard no-reply
          pass: 'Survey@2025' // From previous configurations in the repo
        }
      });

      const info = await transporter.sendMail({
        from: '"SurveyVault" <no-reply@thesurveyvault.com>',
        to: to,
        subject: subject,
        html: htmlContent
      });

      console.log('[NodeMailer Fallback] Sent:', info.messageId);

      await admin.firestore().collection('email_logs').add({
        to,
        subject,
        type: eventType,
        status: 'success',
        messageId: info.messageId,
        provider: 'nodemailer_fallback',
        sent_at: admin.firestore.FieldValue.serverTimestamp()
      });

      return true;
    }

  } catch (error) {
    console.error(`[Email Service] Failed to send ${eventType} to ${to}:`, error.message);
    
    // Log failure
    await admin.firestore().collection('email_logs').add({
      to,
      subject,
      type: eventType,
      status: 'error',
      error: error.message,
      sent_at: admin.firestore.FieldValue.serverTimestamp()
    });

    return false;
  }
};
