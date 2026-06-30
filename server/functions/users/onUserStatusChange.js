const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');

const db = admin.firestore();

exports.onUserStatusChange = functions.firestore
  .document('users/{userId}')
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();
    const userId = context.params.userId;

    // Check if the status changed from something else TO "blocked"
    if (beforeData.status !== 'blocked' && afterData.status === 'blocked') {
      const phone = afterData.phone;
      const messageText = `⚠️ *Account Blocked Notice*\n\nYour data from Bharat Land Surveyors is going to be deleted in the next 7 days. Please back up your data for your future reference.\n\nభారత్ ల్యాండ్ సర్వేయర్స్ నుండి మీ డేటా రాబోయే 7 రోజుల్లో తొలగించబడుతుంది, కాబట్టి భవిష్యత్తు కోసం దయచేసి మీ డేటాను బ్యాకప్ చేసుకోండి.`;

      const promises = [];

      // 1. Create In-App Notification
      const notificationPromise = db.collection('notifications').add({
        userId: userId,
        title: 'Account Blocked Notice / ఖాతా నిరోధించబడింది',
        message: messageText,
        type: 'account_blocked',
        read: false,
        is_read: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        created_at: admin.firestore.FieldValue.serverTimestamp(),
      });
      promises.push(notificationPromise);

      // 2. Send WhatsApp Message
      if (phone) {
        const WHATSAPP_API_TOKEN = process.env.WHATSAPP_API_TOKEN || functions.config().whatsapp?.api_token;
        const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || functions.config().whatsapp?.phone_number_id;

        if (WHATSAPP_API_TOKEN && PHONE_NUMBER_ID) {
          const phoneFormatted = String(phone).startsWith('91') ? String(phone) : `91${phone}`;
          const whatsappPromise = axios.post(
            `https://graph.facebook.com/v17.0/${PHONE_NUMBER_ID}/messages`,
            {
              messaging_product: 'whatsapp',
              to: phoneFormatted,
              type: 'text',
              text: { body: messageText }
            },
            {
              headers: {
                'Authorization': `Bearer ${WHATSAPP_API_TOKEN}`,
                'Content-Type': 'application/json'
              }
            }
          ).then(() => {
            console.log(`Blocked notice WhatsApp sent to ${phoneFormatted}`);
          }).catch(err => {
            console.error('Failed to send WhatsApp blocked notice:', err.response?.data || err.message);
          });
          
          promises.push(whatsappPromise);
        } else {
          console.error('Missing WhatsApp API credentials for Blocked notice.');
        }

        // 3. Send Traditional SMS (Fast2SMS)
        const FAST2SMS_API_KEY = process.env.FAST2SMS_API_KEY || functions.config().fast2sms?.api_key;
        if (FAST2SMS_API_KEY) {
          const smsPromise = axios.post(
            'https://www.fast2sms.com/dev/bulkV2',
            {
              route: 'v3',
              sender_id: 'TXTIND',
              message: messageText,
              language: 'unicode',
              flash: 0,
              numbers: String(phone).replace(/\D/g, '').slice(-10)
            },
            {
              headers: {
                'authorization': FAST2SMS_API_KEY,
                'Content-Type': 'application/json'
              }
            }
          ).then(() => {
            console.log(`Blocked notice SMS sent to ${phone}`);
          }).catch(err => {
            console.error('Failed to send SMS blocked notice:', err.response?.data || err.message);
          });
          
          promises.push(smsPromise);
        } else {
          console.error('Missing Fast2SMS API key for Blocked notice.');
        }
      }

      if (afterData.email) {
        const { sendEmail } = require('../email/sendEmail');
        const { accountBlockedTemplate } = require('../email/templates');
        const emailPromise = sendEmail(
          afterData.email,
          'Account Suspended - SurveyVault',
          accountBlockedTemplate('Your data from Bharat Land Surveyors is going to be deleted in the next 7 days.'),
          'account_blocked'
        );
        promises.push(emailPromise);
      }

      await Promise.all(promises);
    } 
    // Check if status changed from blocked TO something else (Activated)
    else if (beforeData.status === 'blocked' && afterData.status !== 'blocked') {
      const promises = [];
      
      // Send Account Activated email
      if (afterData.email) {
        const { sendEmail } = require('../email/sendEmail');
        const { accountActivatedTemplate } = require('../email/templates');
        const emailPromise = sendEmail(
          afterData.email,
          'Account Activated - SurveyVault',
          accountActivatedTemplate(),
          'account_activated'
        );
        promises.push(emailPromise);
      }
      
      await Promise.all(promises);
    }

    // Check for "deleted" (Soft Delete)
    if (beforeData.status !== 'deleted' && afterData.status === 'deleted') {
      try {
        await admin.auth().updateUser(userId, { disabled: true });
        console.log(`Successfully disabled auth for deleted user: ${userId}`);
      } catch (err) {
        console.error(`Failed to disable auth for user ${userId}:`, err);
      }
    } else if (beforeData.status === 'deleted' && afterData.status !== 'deleted') {
      try {
        await admin.auth().updateUser(userId, { disabled: false });
        console.log(`Successfully re-enabled auth for restored user: ${userId}`);
      } catch (err) {
        console.error(`Failed to enable auth for user ${userId}:`, err);
      }
    }
  });
