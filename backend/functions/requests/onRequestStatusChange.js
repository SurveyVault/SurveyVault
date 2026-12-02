'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify } = require('../utils/notify');
const {
  requestApprovedTemplate,
  requestRejectedTemplate,
  surveyCompletedTemplate,
} = require('../email/templates');
const { readClient } = require('../files/onFileCreate');

function isValidDocId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function safeLabel(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^[A-Za-z0-9 _\-/:.,]{1,120}$/.test(trimmed) ? trimmed : fallback;
}

async function readAssignee(db, uid) {
  if (!isValidDocId(uid)) return null;
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  if (data.role && data.role !== 'subadmin') return null;
  return uid;
}

async function _handler(change, context, deps = {}) {
  const db = deps.db || admin.firestore();
  const notifyFn = deps.notify || notify;
  const beforeData = change.before.data() || {};
  const afterData = change.after.data() || {};
  const requestId = context && context.params ? context.params.requestId : change.after.id;

  if (beforeData.status !== afterData.status) {
    const requestNumber = safeLabel(afterData.request_number || requestId, requestId);
    let title = '';
    let message = '';
    let htmlContent = null;
    let type = 'request_update';

    if (afterData.status === 'approved') {
      title = `Service Request Approved - ${requestNumber}`;
      message = `Your service request ${requestNumber} has been approved.`;
      htmlContent = requestApprovedTemplate(requestNumber);
    } else if (afterData.status === 'rejected') {
      const reason = safeLabel(afterData.rejection_reason, 'Not specified');
      title = `Service Request Rejected - ${requestNumber}`;
      message = `Your service request ${requestNumber} has been rejected. Reason: ${reason}`;
      htmlContent = requestRejectedTemplate(requestNumber, reason);
    } else if (afterData.status === 'completed') {
      title = `Survey Completed - ${requestNumber}`;
      message = `Your survey for request ${requestNumber} has been completed.`;
      htmlContent = surveyCompletedTemplate(requestNumber);
    } else if (afterData.status === 'in_progress') {
      title = `Service Request In Progress - ${requestNumber}`;
      message = `Your service request ${requestNumber} is now in progress.`;
    }

    if (title) {
      const client = await readClient(db, afterData.client_id);
      if (client) {
        await notifyFn(db, {
          userIds: [client.id],
          title,
          message,
          type,
          link: '/client/requests',
          sendEmail: Boolean(htmlContent),
          htmlContent,
          createdBy: 'system',
          idempotencyKey: `request-status-${requestId}-${afterData.status}`,
        });
      }
    }
  }

  if (beforeData.assigned_to !== afterData.assigned_to && afterData.assigned_to) {
    const assignee = await readAssignee(db, afterData.assigned_to);
    if (assignee) {
      const requestNumber = safeLabel(afterData.request_number || requestId, requestId);
      await notifyFn(db, {
        userIds: [assignee],
        title: 'New Task Assigned',
        message: `You have been assigned to service request ${requestNumber}.`,
        type: 'task_assigned',
        link: '/subadmin/requests',
        sendEmail: true,
        createdBy: 'system',
        idempotencyKey: `request-assigned-${requestId}-${assignee}`,
      });
    }
  }

  return null;
}

exports.onRequestStatusChange = functions.firestore
  .document('service_requests/{requestId}')
  .onUpdate((change, context) => _handler(change, context));

exports._handler = _handler;
