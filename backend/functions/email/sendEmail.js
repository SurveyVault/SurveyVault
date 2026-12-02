const admin = require('firebase-admin');
const axios = require('axios');
const { checkAndLogQuota } = require('./quotaCheck');
const nodemailer = require('nodemailer');
const { SENDER_API_KEY, SMTP_PASSWORD } = require('../secrets');

const SENDER_ENDPOINT = 'https://api.sender.net/v2/message/send';
const FROM_EMAIL = process.env.SMTP_FROM_EMAIL || 'no-reply@thesurveyvault.com';
const FROM_NAME = process.env.SMTP_FROM_NAME || 'SurveyVault';

async function sendViaSmtp({ to, subject, htmlContent, smtpPassword }) {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.hostinger.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: process.env.SMTP_SECURE !== 'false',
    auth: {
      user: process.env.SMTP_USER || FROM_EMAIL,
      pass: smtpPassword,
    },
  });

  return transporter.sendMail({
    from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
    to,
    subject,
    html: htmlContent,
  });
}

exports.sendEmail = async (to, subject, htmlContent, eventType) => {
  if (!to || !to.includes('@')) return false;

  try {
    const settingsDoc = await admin.firestore().collection('settings').doc('email_settings').get();
    const settings = settingsDoc.exists ? settingsDoc.data() : { enabled: true };

    if (settings.enabled === false || settings[eventType] === false) {
      console.log(`[Sender] Skipped ${eventType} to ${to} (disabled in settings)`);
      return false;
    }

    const token = SENDER_API_KEY.value();
    if (!token) {
      console.error('[Email Service] SENDER_API_KEY secret is not configured.');
      return false;
    }

    const payload = {
      from: {
        email: FROM_EMAIL,
        name: FROM_NAME,
      },
      to: {
        email: to,
      },
      subject,
      html: htmlContent,
    };

    try {
      await axios.post(SENDER_ENDPOINT, payload, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      });

      await admin.firestore().collection('email_logs').add({
        to,
        subject,
        type: eventType,
        status: 'success',
        messageId: 'sender-api',
        sent_at: admin.firestore.FieldValue.serverTimestamp(),
      });

      checkAndLogQuota().catch(console.error);
      return true;
    } catch (senderErr) {
      console.warn(`[Sender] Failed to send to ${to}, attempting NodeMailer fallback...`);

      const smtpPassword = SMTP_PASSWORD.value();
      if (!smtpPassword) {
        throw new Error(
          `Sender API failed and SMTP_PASSWORD is not configured: ${senderErr.message}`,
        );
      }

      const info = await sendViaSmtp({ to, subject, htmlContent, smtpPassword });

      console.log('[NodeMailer Fallback] Sent:', info.messageId);

      await admin.firestore().collection('email_logs').add({
        to,
        subject,
        type: eventType,
        status: 'success',
        messageId: info.messageId,
        provider: 'nodemailer_fallback',
        sent_at: admin.firestore.FieldValue.serverTimestamp(),
      });

      checkAndLogQuota().catch(console.error);
      return true;
    }
  } catch (error) {
    console.error(`[Email Service] Failed to send ${eventType} to ${to}:`, error.message);

    await admin.firestore().collection('email_logs').add({
      to,
      subject,
      type: eventType,
      status: 'error',
      error: error.message,
      sent_at: admin.firestore.FieldValue.serverTimestamp(),
    });

    return false;
  }
};
