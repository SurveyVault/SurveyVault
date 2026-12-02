import { buildNotificationCallablePayload } from './notificationPayload.js';

export const CLIENT_DOCUMENT_UPLOAD_TEMPLATE = 'client_document_uploaded';

export function shouldNotifyClientUpload({ isAdmin = false, isSubAdmin = false } = {}) {
  return !isAdmin && !isSubAdmin;
}

export function clientUploadIdempotencyKey(fileDocId) {
  return fileDocId ? `client-upload:${fileDocId}` : null;
}

export function buildClientUploadNotification(options = {}) {
  if (!shouldNotifyClientUpload(options)) return null;
  const idempotencyKey = clientUploadIdempotencyKey(options.fileDocId);
  return buildNotificationCallablePayload({
    template: CLIENT_DOCUMENT_UPLOAD_TEMPLATE,
    category: options.category,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
}
