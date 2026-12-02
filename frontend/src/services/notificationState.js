/**
 * Shared helpers for reading the unread state of client notifications.
 *
 * Notification documents written by the backend include both `read` and the
 * legacy `is_read` flag. Older documents may only have one of them, so a
 * notification is considered read only when one of the flags is explicitly
 * `true`.
 */
export function isNotificationUnread(notification = {}) {
  return notification.read !== true && notification.is_read !== true;
}

export function countUnreadNotifications(notifications = []) {
  return notifications.reduce(
    (count, notification) => count + (isNotificationUnread(notification) ? 1 : 0),
    0,
  );
}

export function getUnreadNotificationIds(notifications = []) {
  return notifications
    .filter(isNotificationUnread)
    .map((notification) => notification.id)
    .filter(Boolean);
}
