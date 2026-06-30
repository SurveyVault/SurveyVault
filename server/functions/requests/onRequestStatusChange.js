const functions = require('firebase-functions');
const admin = require('firebase-admin');

const db = admin.firestore();

exports.onRequestStatusChange = functions.firestore
  .document('service_requests/{requestId}')
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();
    const requestId = context.params.requestId;

    // Only proceed if status actually changed
    if (beforeData.status === afterData.status) return null;

    try {
      const userDoc = await db.collection('users').doc(afterData.client_id).get();
      if (!userDoc.exists) return null;
      
      const userData = userDoc.data();
      if (!userData.email) return null;

      const { sendEmail } = require('../email/sendEmail');
      const { requestApprovedTemplate, requestRejectedTemplate, surveyCompletedTemplate } = require('../email/templates');

      const requestNumber = afterData.request_number || requestId;

      if (afterData.status === 'approved') {
        await sendEmail(
          userData.email,
          `Service Request Approved - ${requestNumber}`,
          requestApprovedTemplate(requestNumber),
          'request_approved'
        );
      } else if (afterData.status === 'rejected') {
        await sendEmail(
          userData.email,
          `Service Request Rejected - ${requestNumber}`,
          requestRejectedTemplate(requestNumber, afterData.rejection_reason || 'Not specified'),
          'request_rejected'
        );
      } else if (afterData.status === 'completed') {
        await sendEmail(
          userData.email,
          `Survey Completed - ${requestNumber}`,
          surveyCompletedTemplate(requestNumber),
          'survey_completed'
        );
      }
      
      return null;
    } catch (error) {
      console.error('Error sending request status email:', error);
      return null;
    }
  });
