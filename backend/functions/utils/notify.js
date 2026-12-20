'use strict';

const { writeNotifications, chunkArray, TRANSACTION_CHUNK_SIZE } = require('./notificationStore');

async function notify(db, params) {
  return writeNotifications(db, params);
}

async function notifyAdmins(db, params = {}, deps = {}) {
  const [adminsSnap, mastersSnap] = await Promise.all([
    db.collection('users').where('role', '==', 'admin').get(),
    db.collection('users').where('role', '==', 'master_admin').get(),
  ]);
  const adminIds = [...adminsSnap.docs, ...mastersSnap.docs]
    .map((doc) => doc.id)
    .filter((id, index, all) => id && all.indexOf(id) === index);

  let written = 0;
  let skipped = 0;
  let mailWritten = 0;
  const writtenNotificationIds = [];
  const resolvedNotificationIds = [];

  for (const adminChunk of chunkArray(adminIds, deps.adminChunkSize || TRANSACTION_CHUNK_SIZE)) {
    const result = await writeNotifications(db, {
      ...params,
      userIds: adminChunk,
      isAdmin: true,
    }, deps);

    written += result.written || 0;
    skipped += result.skipped || 0;
    mailWritten += result.mailWritten || 0;
    writtenNotificationIds.push(...(result.writtenNotificationIds || []));
    resolvedNotificationIds.push(...(result.resolvedNotificationIds || []));
  }

  return {
    written,
    skipped,
    notificationIds: writtenNotificationIds,
    writtenNotificationIds,
    resolvedNotificationIds,
    mailWritten,
  };
}

module.exports = {
  notify,
  notifyAdmins,
};
