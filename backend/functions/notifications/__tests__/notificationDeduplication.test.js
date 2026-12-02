'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { notify } = require('../../utils/notify');
const { _handler: createNotification } = require('../createNotification');
const { _handler: onSubscriptionCreate } = require('../onSubscriptionCreate');

const TIMESTAMP = { serverTimestamp: true };

function makeDb({ users = {} } = {}) {
  const docs = new Map();
  for (const [uid, data] of Object.entries(users)) docs.set(`users/${uid}`, data);
  const writes = [];
  let generated = 0;

  function makeRef(collectionName, id) {
    const docId = id || `generated-${++generated}`;
    return { collectionName, id: docId, path: `${collectionName}/${docId}` };
  }

  return {
    docs,
    writes,
    collection(name) {
      return {
        doc: (id) => {
          const ref = makeRef(name, id);
          return {
            ...ref,
            get: async () => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
            set: async (data) => {
              docs.set(ref.path, data);
              writes.push(ref.path);
            },
            update: async (data) => {
              docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
            },
          };
        },
        where: (field, operator, value) => ({
          get: async () => ({
            docs: Object.keys(users)
              .filter((uid) => users[uid][field] === value)
              .map((uid) => ({ id: uid })),
          }),
        }),
      };
    },
    runTransaction: async (callback) => {
      const pending = [];
      const tx = {
        get: async (ref) => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
        set: (ref, data) => {
          pending.push(() => {
            docs.set(ref.path, data);
            writes.push(ref.path);
          });
        },
      };
      const result = await callback(tx);
      for (const apply of pending) apply();
      return result;
    },
  };
}

function docsIn(db, prefix) {
  return [...db.docs.keys()].filter((path) => path.startsWith(prefix));
}

describe('notification deduplication behavior', () => {
  test('notify replay preserves read state and does not duplicate mail', async () => {
    const db = makeDb({ users: { client1: { email: 'client@example.com' } } });
    const params = {
      userIds: ['client1'],
      title: 'Title',
      message: 'Message',
      sendEmail: true,
      idempotencyKey: 'dedupe-notify',
    };

    await notify(db, params);
    const notifPath = docsIn(db, 'notifications/')[0];
    await db.collection('notifications').doc(notifPath.split('/')[1]).update({ read: true, is_read: true });
    await notify(db, params);

    assert.equal(docsIn(db, 'notifications/').length, 1);
    assert.equal(docsIn(db, 'mail/').length, 1);
    assert.equal(db.docs.get(notifPath).read, true);
    assert.equal(db.docs.get(notifPath).is_read, true);
  });

  test('callable replay writes one notification and returns the same id', async () => {
    const db = makeDb({ users: { admin1: { role: 'admin' }, client1: { role: 'client' } } });
    const payload = {
      userId: 'client1',
      title: 'Title',
      message: 'Message',
      type: 'general',
      idempotencyKey: 'dedupe-callable',
    };
    const auth = { auth: { uid: 'admin1' } };

    const first = await createNotification(payload, auth, { db, timestamp: () => TIMESTAMP });
    const second = await createNotification(payload, auth, { db, timestamp: () => TIMESTAMP });

    assert.equal(first.id, second.id);
    assert.match(first.id, /^n1_[0-9a-f]{64}$/);
    assert.equal(docsIn(db, 'notifications/').length, 1);
  });

  test('subscription replay writes one notification per admin', async () => {
    const db = makeDb({
      users: {
        admin1: { role: 'admin' },
        admin2: { role: 'admin' },
      },
    });
    const event = { id: 'subscription-dedupe', data: () => ({ client_name: 'Client', service_name: 'Plan' }) };
    const triggerContext = { params: { subscriptionId: 'subscription-dedupe' } };

    await onSubscriptionCreate(event, triggerContext, { db, timestamp: () => TIMESTAMP });
    await onSubscriptionCreate(event, triggerContext, { db, timestamp: () => TIMESTAMP });

    assert.equal(docsIn(db, 'notifications/').length, 2);
    assert.deepEqual(db.writes.length, 2);
  });
});
