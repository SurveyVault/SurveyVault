'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { writeNotifications } = require('../../utils/notificationStore');
const { notificationId, mailId } = require('../../notifications/notificationIds');

const TIMESTAMP = { serverTimestamp: true };

function makeDb({ users = {}, notifications = {}, mail = {} } = {}) {
  const docs = new Map();
  for (const [uid, data] of Object.entries(users)) docs.set(`users/${uid}`, data);
  for (const [id, data] of Object.entries(notifications)) docs.set(`notifications/${id}`, data);
  for (const [id, data] of Object.entries(mail)) docs.set(`mail/${id}`, data);

  const writes = [];
  const transactionSizes = [];
  let generated = 0;

  function makeRef(collectionName, id) {
    const docId = id || `generated-${++generated}`;
    return { collectionName, id: docId, path: `${collectionName}/${docId}` };
  }

  const db = {
    docs,
    writes,
    transactionSizes,
    get transactionCount() {
      return transactionSizes.length;
    },
    collection: (name) => ({
      doc: (id) => {
        const ref = makeRef(name, id);
        return {
          ...ref,
          get: async () => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
        };
      },
    }),
    runTransaction: async (callback) => {
      const pending = [];
      let setCount = 0;
      const tx = {
        get: async (ref) => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
        set: (ref, data) => {
          setCount += 1;
          pending.push(() => {
            docs.set(ref.path, data);
            writes.push({ ref, data });
          });
        },
      };
      const result = await callback(tx);
      for (const apply of pending) apply();
      transactionSizes.push(setCount);
      return result;
    },
  };
  return db;
}

function docsIn(db, prefix) {
  return [...db.docs.entries()].filter(([path]) => path.startsWith(prefix));
}

describe('writeNotifications', () => {
  test('writes canonical fields with an injected timestamp', async () => {
    const db = makeDb();
    const result = await writeNotifications(db, {
      userIds: ['client1'],
      title: 'Title',
      message: 'Message',
      link: '/client/files',
    }, { timestamp: () => TIMESTAMP });

    assert.equal(result.written, 1);
    assert.deepEqual(db.writes[0].data, {
      userId: 'client1',
      title: 'Title',
      message: 'Message',
      type: 'general',
      link: '/client/files',
      read: false,
      is_read: false,
      createdAt: TIMESTAMP,
      created_at: TIMESTAMP,
      createdBy: 'system',
    });
  });

  test('records the idempotency key on created notifications', async () => {
    const db = makeDb();
    await writeNotifications(db, {
      userIds: ['client1'],
      title: 'Title',
      message: 'Message',
      idempotencyKey: 'upload-file-1',
    }, { timestamp: () => TIMESTAMP });

    assert.equal(db.writes[0].data.idempotencyKey, 'upload-file-1');
    assert.match(db.writes[0].ref.id, /^n1_[0-9a-f]{64}$/);
  });

  test('skips an existing notification without touching read flags', async () => {
    const id = notificationId('key-1', 'client1');
    const db = makeDb({
      notifications: {
        [id]: { userId: 'client1', read: true, is_read: true, title: 'Old' },
      },
    });

    const result = await writeNotifications(db, {
      userIds: ['client1'],
      title: 'New',
      message: 'New message',
      link: '/client/dashboard',
      idempotencyKey: 'key-1',
    }, { timestamp: () => TIMESTAMP });

    assert.equal(result.written, 0);
    assert.equal(result.skipped, 1);
    assert.equal(db.writes.length, 0);
    assert.equal(db.docs.get(`notifications/${id}`).title, 'Old');
    assert.equal(db.docs.get(`notifications/${id}`).read, true);
    assert.equal(db.docs.get(`notifications/${id}`).is_read, true);
  });

  test('creates deterministic mail ids and does not duplicate them on replay', async () => {
    const db = makeDb({ users: { admin1: { email: 'admin@example.com' } } });
    const params = {
      userIds: ['admin1'],
      title: 'Admin notice',
      message: 'Message',
      isAdmin: true,
      link: '/admin/dashboard',
      idempotencyKey: 'notice-1',
    };

    const first = await writeNotifications(db, params, { timestamp: () => TIMESTAMP });
    const second = await writeNotifications(db, params, { timestamp: () => TIMESTAMP });
    const mailDocId = mailId('notice-1', 'admin1');

    assert.equal(first.mailWritten, 1);
    assert.equal(second.mailWritten, 0);
    assert.equal(second.skipped, 1);
    assert.equal(docsIn(db, 'mail/').length, 1);
    assert.ok(db.docs.has(`mail/${mailDocId}`));
  });

  test('chunks recipients without exceeding 100 per transaction', async () => {
    const db = makeDb();
    const userIds = Array.from({ length: 155 }, (_, index) => `client${index}`);
    const result = await writeNotifications(db, {
      userIds,
      title: 'T',
      message: 'M',
    }, { timestamp: () => TIMESTAMP, chunkSize: 60 });

    assert.equal(result.written, 155);
    assert.equal(db.transactionCount, 3);
    assert.deepEqual(db.transactionSizes, [60, 60, 35]);
    assert.equal(docsIn(db, 'notifications/').length, 155);
  });

  test('falls back to / for an unsupported link and keeps custom html', async () => {
    const db = makeDb({ users: { client1: { email: 'client@example.com' } } });
    await writeNotifications(db, {
      userIds: ['client1'],
      title: 'T',
      message: 'M',
      link: 'https://example.com',
      sendEmail: true,
      htmlContent: '<b>custom</b>',
    }, { timestamp: () => TIMESTAMP });

    const notification = docsIn(db, 'notifications/')[0][1];
    const mail = docsIn(db, 'mail/')[0][1];
    assert.equal(notification.link, '/');
    assert.equal(mail.message.html, '<b>custom</b>');
  });
});
