const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify } = require('../utils/notify');
const { requestApprovedTemplate, requestRejectedTemplate, surveyCompletedTemplate } = require('../email/templates');
const { handleReferralReward } = require('../utils/referrals');

const db = admin.firestore();

exports.onRequestStatusChange = functions.firestore
  .document('service_requests/{requestId}')
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();
    const requestId = context.params.requestId;

    // Check if status changed
    if (beforeData.status !== afterData.status) {
      try {
        const requestNumber = afterData.request_number || requestId;
        let title = '';
        let message = '';
        let htmlContent = null;
        let type = 'request_update';

        if (afterData.status === 'approved') {
          title = `Service Request Approved - ${requestNumber}`;
          message = `Your service request ${requestNumber} has been approved.`;
          htmlContent = requestApprovedTemplate(requestNumber);
        } else if (afterData.status === 'rejected') {
          title = `Service Request Rejected - ${requestNumber}`;
          message = `Your service request ${requestNumber} has been rejected. Reason: ${afterData.rejection_reason || 'Not specified'}`;
          htmlContent = requestRejectedTemplate(requestNumber, afterData.rejection_reason || 'Not specified');
        } else if (afterData.status === 'completed') {
          title = `Survey Completed - ${requestNumber}`;
          message = `Your survey for request ${requestNumber} has been completed.`;
          htmlContent = surveyCompletedTemplate(requestNumber);
          
          try {
            await handleReferralReward(afterData.client_id, requestId);
          } catch (e) {
            console.error('Referral reward error:', e);
          }
        } else if (afterData.status === 'in_progress') {
          title = `Service Request In Progress - ${requestNumber}`;
          message = `Your service request ${requestNumber} is now in progress.`;
        }

        if (title) {
          // Notify Client
          await notify(db, {
            userIds: [afterData.client_id],
            title,
            message,
            type,
            link: `/request/${requestId}`,
            sendEmail: !!htmlContent, // Only send email for major events (approved, rejected, completed)
            htmlContent
          });
        }
      } catch (error) {
        console.error('Error sending request status notification:', error);
      }
    }

    // Check if assigned_to changed
    if (beforeData.assigned_to !== afterData.assigned_to && afterData.assigned_to) {
      try {
        const requestNumber = afterData.request_number || requestId;
        
        // Notify the subadmin
        await notify(db, {
          userIds: [afterData.assigned_to],
          title: 'New Task Assigned',
          message: `You have been assigned to service request ${requestNumber}.`,
          type: 'task_assigned',
          link: '/admin/requests',
          sendEmail: true // Subadmins get emails for assignments
        });
      } catch (error) {
        console.error('Error notifying subadmin of assignment:', error);
      }
    }

    return null;
  });
