import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  isNotificationUnread,
  countUnreadNotifications,
  getUnreadNotificationIds,
} from '../notificationState.js';

describe('notification unread state', () => {
  test('treats notifications without read flags as unread', () => {
    assert.equal(isNotificationUnread({ id: 'new' }), true);
    assert.equal(isNotificationUnread({ id: 'new', read: false }), true);
  });

  test('honours both canonical read and legacy is_read flags', () => {
    assert.equal(isNotificationUnread({ id: 'a', read: true }), false);
    assert.equal(isNotificationUnread({ id: 'b', is_read: true }), false);
    assert.equal(isNotificationUnread({ id: 'c', read: false, is_read: true }), false);
    assert.equal(isNotificationUnread({ id: 'd', read: true, is_read: false }), false);
  });

  test('counts unread notifications only', () => {
    assert.equal(
      countUnreadNotifications([
        { id: 'a' },
        { id: 'b', read: true },
        { id: 'c', is_read: true },
        { id: 'd', read: false },
      ]),
      2,
    );
    assert.equal(countUnreadNotifications([]), 0);
    assert.equal(countUnreadNotifications(), 0);
  });

  test('collects ids for unread notifications and skips missing ids', () => {
    assert.deepEqual(
      getUnreadNotificationIds([
        { id: 'a' },
        { id: 'b', read: true },
        { is_read: false },
        { id: 'c', is_read: true },
      ]),
      ['a'],
    );
  });
});
