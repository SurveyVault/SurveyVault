import { buildClientUploadNotification } from './clientUploadNotification.js';

export async function notifyDocumentUpload({
  fileDocId,
  isAdmin = false,
  isSubAdmin = false,
  category,
  createNotification,
} = {}) {
  const notification = buildClientUploadNotification({ isAdmin, isSubAdmin, category, fileDocId });
  if (!notification) return { notified: false };
  if (typeof createNotification !== 'function') {
    throw new Error('createNotification is required for client uploads.');
  }
  try {
    await createNotification(notification);
  } catch (error) {
    const failure = error instanceof Error ? error : new Error(String(error));
    failure.notificationFailed = true;
    throw failure;
  }
  return { notified: true, idempotencyKey: notification.idempotencyKey };
}

export async function completeDocumentUpload({
  createFileRecord,
  notify = notifyDocumentUpload,
  file,
  uploader = {},
} = {}) {
  if (typeof createFileRecord !== 'function') {
    throw new Error('createFileRecord is required.');
  }
  const fileDocRef = await createFileRecord();
  const notification = await notify({
    fileDocId: fileDocRef && fileDocRef.id,
    isAdmin: uploader.isAdmin,
    isSubAdmin: uploader.isSubAdmin,
    category: file && file.category,
    createNotification: uploader.createNotification,
  });
  return { fileDocId: fileDocRef && fileDocRef.id, notification };
}
