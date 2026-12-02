'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify, notifyAdmins } = require('../utils/notify');

const STAFF_UPLOADERS = new Set(['admin', 'subadmin']);

function isValidDocId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function safeCategory(value) {
  if (typeof value !== 'string') return 'Document';
  const trimmed = value.trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(trimmed) ? trimmed : 'Document';
}

async function readClient(db, clientId) {
  if (!isValidDocId(clientId)) return null;
  const snap = await db.collection('users').doc(clientId).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  if (data.role && data.role !== 'client') return null;
  return { id: clientId, data };
}

async function readStaffUploader(db, fileData, clientData = null) {
  const uid = fileData.uploaded_by_uid;
  if (!isValidDocId(uid)) return null;
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  const role = data.role || '';
  if (!STAFF_UPLOADERS.has(role)) return null;
  for (const declared of [fileData.uploaded_by, fileData.uploadedBy]) {
    if (declared !== undefined && declared !== role) return null;
  }
  if (role === 'subadmin' && clientData && !isSubadminAssigned(clientData, uid)) return null;
  return { uid, role, data };
}

function isSubadminAssigned(clientData, subadminUid) {
  const assigned = clientData.assigned_subadmins;
  if (Array.isArray(assigned) && assigned.includes(subadminUid)) return true;
  return clientData.assigned_subadmin_id === subadminUid;
}

async function notifyPendingApproval(db, deps, fileId, client, uploader) {
  if (!uploader) return null;
  const notifyAdminsFn = deps.notifyAdmins || notifyAdmins;
  await notifyAdminsFn(db, {
    title: 'Document Approval Required',
    message: `A document uploaded for ${client.id} is awaiting approval.`,
    type: 'file_pending_approval',
    link: '/admin/requests',
    sendEmail: false,
    createdBy: 'system',
    idempotencyKey: `file-pending-approval-${fileId}`,
  }, deps);
}

async function _handler(snap, context, deps = {}) {
  const fileData = snap.data() || {};
  const db = deps.db || admin.firestore();
  const notifyFn = deps.notify || notify;
  const fileId = context && context.params ? context.params.fileId : snap.id;
  const client = await readClient(db, fileData.client_id);
  if (!client) return null;

  if (fileData.status === 'pending_approval') {
    const pendingUploader = await readStaffUploader(db, fileData, client.data);
    await notifyPendingApproval(db, deps, fileId, client, pendingUploader);
    return null;
  }

  if (fileData.status !== 'approved') return null;

  const uploader = await readStaffUploader(db, fileData, client.data);
  if (!uploader) return null;

  await notifyFn(db, {
    userIds: [client.id],
    title: 'New Document Available',
    message: `A new document (${safeCategory(fileData.category)}) has been added to your account.`,
    type: 'file_uploaded',
    link: '/client/vault',
    sendEmail: false,
    createdBy: 'system',
    idempotencyKey: `file-approved-${fileId}`,
  });

  return null;
}

exports.onFileCreate = functions.firestore
  .document('files/{fileId}')
  .onCreate((snap, context) => _handler(snap, context));

exports._handler = _handler;
exports.readClient = readClient;
exports.readStaffUploader = readStaffUploader;
exports.safeCategory = safeCategory;
exports.isSubadminAssigned = isSubadminAssigned;
