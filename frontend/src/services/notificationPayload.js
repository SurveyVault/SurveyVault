export function buildNotificationCallablePayload({
  userId,
  title,
  message,
  type = 'general',
  link = '/',
  template,
  category,
  idempotencyKey,
} = {}) {
  if (template !== undefined) {
    const payload = { template };
    if (category !== undefined) {
      payload.category = category;
    }
    if (idempotencyKey !== undefined && idempotencyKey !== null) {
      payload.idempotencyKey = idempotencyKey;
    }
    return payload;
  }

  const payload = { userId, title, message, type, link };
  if (idempotencyKey !== undefined && idempotencyKey !== null) {
    payload.idempotencyKey = idempotencyKey;
  }
  return payload;
}
