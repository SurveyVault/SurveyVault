import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { sortNotificationsDesc } from '../notificationSort.js';

describe('canonical notification sorting', () => {
  test('sorts canonical createdAt timestamps newest first', () => {
    const notifications = [
      { id: 'old', createdAt: { toMillis: () => 1000 } },
      { id: 'new', createdAt: { toMillis: () => 3000 } },
      { id: 'mid', createdAt: { toMillis: () => 2000 } },
    ];
    assert.deepEqual(
      sortNotificationsDesc(notifications).map(n => n.id),
      ['new', 'mid', 'old'],
    );
  });

  test('falls back to legacy created_at and seconds timestamps', () => {
    const notifications = [
      { id: 'legacy', created_at: { seconds: 5 } },
      { id: 'canonical', createdAt: { seconds: 7, nanoseconds: 500000000 } },
      { id: 'missing' },
    ];
    assert.deepEqual(
      sortNotificationsDesc(notifications).map(n => n.id),
      ['canonical', 'legacy', 'missing'],
    );
  });

  test('accepts Date values and does not mutate the input', () => {
    const notifications = [
      { id: 'date', createdAt: new Date('2024-03-01T00:00:00Z') },
      { id: 'millis', createdAt: Date.parse('2024-04-01T00:00:00Z') },
    ];
    const sorted = sortNotificationsDesc(notifications);
    assert.deepEqual(sorted.map(n => n.id), ['millis', 'date']);
    assert.deepEqual(notifications.map(n => n.id), ['date', 'millis']);
  });
});
