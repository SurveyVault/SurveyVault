const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { EMAIL_SECRETS } = require('../secrets');
const { sendEmail } = require('./sendEmail');

exports.onMailCreate = functions
  .runWith({ secrets: EMAIL_SECRETS })
  .region('asia-south1')
  .firestore
  .document('mail/{mailId}')
  .onCreate(async (snap, context) => {
    const data = snap.data();
    
    // Ignore if not pending
    if (data.status && data.status !== 'pending') return;

    try {
      const { to, message } = data;
      if (!to || !message) {
        throw new Error('Missing "to" or "message" field');
      }

      // We'll use 'custom_mail' as the eventType for quota checking
      const success = await sendEmail(to, message.subject, message.html, 'custom_mail');
      
      await snap.ref.update({
        status: success ? 'success' : 'failed',
        processedAt: admin.firestore.FieldValue.serverTimestamp()
      });
    } catch (error) {
      console.error('Error processing mail document:', error);
      await snap.ref.update({
        status: 'error',
        error: error.message,
        processedAt: admin.firestore.FieldValue.serverTimestamp()
      });
    }
  });
