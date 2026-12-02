'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify } = require('../utils/notify');
const { readClient, safeCategory } = require('./onFileCreate');

async function _handler(change, context, deps = {}) {
  const before = change.before.data() || {};
  const after = change.after.data() || {};
  if (before.status !== 'pending_approval' || after.status !== 'approved') {
    return null;
  }

  const db = deps.db || admin.firestore();
  const notifyFn = deps.notify || notify;
  const fileId = context && context.params ? context.params.fileId : change.after.id;
  const client = await readClient(db, after.client_id);
  if (!client) return null;

  await notifyFn(db, {
    userIds: [client.id],
    title: 'New Document Available',
    message: `A new document (${safeCategory(after.category)}) has been added to your account.`,
    type: 'file_uploaded',
    link: '/client/vault',
    sendEmail: false,
    createdBy: 'system',
    idempotencyKey: `file-approved-${fileId}`,
  });

  return null;
}

exports.onFileStatusChange = functions.firestore
  .document('files/{fileId}')
  .onUpdate((change, context) => _handler(change, context));

exports._handler = _handler;
