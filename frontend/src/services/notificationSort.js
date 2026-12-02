function notificationTime(notif = {}) {
  const raw = notif.createdAt !== undefined && notif.createdAt !== null
    ? notif.createdAt
    : notif.created_at;
  if (raw === undefined || raw === null) return 0;
  if (typeof raw.toMillis === 'function') return raw.toMillis();
  if (typeof raw.getTime === 'function') return raw.getTime();
  if (typeof raw.seconds === 'number') {
    return raw.seconds * 1000 + Math.floor((raw.nanoseconds || 0) / 1000000);
  }
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? numeric : 0;
}

export function sortNotificationsDesc(notifications = []) {
  return [...notifications].sort((a, b) => notificationTime(b) - notificationTime(a));
}
