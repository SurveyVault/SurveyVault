'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler } = require('../onSubscriptionCreate');

const TIMESTAMP = { serverTimestamp: true };

function snap(data, id = 'subscription1') {
  return { id, data: () => data };
}

function context(subscriptionId = 'subscription1') {
  return { params: { subscriptionId } };
}

function makeDb(adminIds) {
  const docs = new Map();
  for (const id of adminIds) docs.set(`users/${id}`, { role: 'admin' });

  const writes = [];
  const transactionSizes = [];
  let generated = 0;

  function makeRef(collectionName, id) {
    const docId = id || `generated-${++generated}`;
    return { collectionName, id: docId, path: `${collectionName}/${docId}` };
  }

  return {
    docs,
    writes,
    transactionSizes,
    get transactionCount() {
      return transactionSizes.length;
    },
    collection(name) {
      if (name === 'users') {
        return {
          doc: (id) => {
            const ref = makeRef(name, id);
            return {
              ...ref,
              get: async () => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
            };
          },
          where: () => ({
            get: async () => ({ docs: adminIds.map((id) => ({ id })) }),
          }),
        };
      }
      return {
        doc: (id) => {
          const ref = makeRef(name, id);
          return {
            ...ref,
            get: async () => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
            update: async (data) => {
              docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
            },
          };
        },
      };
    },
    runTransaction: async (callback) => {
      const pending = [];
      let setCount = 0;
      const tx = {
        get: async (ref) => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
        set: (ref, data) => {
          setCount += 1;
          pending.push(() => {
            docs.set(ref.path, data);
            writes.push({ id: ref.id, data });
          });
        },
      };
      const result = await callback(tx);
      for (const apply of pending) apply();
      transactionSizes.push(setCount);
      return result;
    },
  };
}

describe('onSubscriptionCreate canonical fan-out', () => {
  test('notifies admins through the canonical writer with deterministic ids', async () => {
    const db = makeDb(['admin1', 'admin2']);
    await _handler(
      snap({ client_name: 'Client One', service_name: 'Gold Plan' }),
      context('subscription1'),
      { db, timestamp: () => TIMESTAMP },
    );

    assert.equal(db.writes.length, 2);
    assert.equal(db.transactionCount, 1);
    assert.deepEqual(db.writes.map((write) => write.data.userId), ['admin1', 'admin2']);
    assert.equal(db.writes[0].data.type, 'subscription_created');
    assert.equal(db.writes[0].data.link, '/admin/dashboard');
    assert.equal(db.writes[0].data.createdAt, TIMESTAMP);
    assert.equal(db.writes[0].data.createdBy, 'system');
    assert.match(db.writes[0].id, /^n1_[0-9a-f]{64}$/);
  });

  test('does nothing when no admins exist', async () => {
    const db = makeDb([]);
    await _handler(snap({}), context(), { db, timestamp: () => TIMESTAMP });
    assert.equal(db.writes.length, 0);
    assert.equal(db.transactionCount, 0);
  });

  test('strips markup and control characters from notification text', async () => {
    const db = makeDb(['admin1']);
    await _handler(
      snap({ client_name: '  Client <script>alert(1)</script>  ', service_name: 'Gold\u0000Plan' }),
      context(),
      { db, timestamp: () => TIMESTAMP },
    );

    const message = db.writes[0].data.message;
    assert.doesNotMatch(message, /[<>]/);
    assert.doesNotMatch(message, /[\u0000-\u001f\u007f]/);
    assert.match(message, /Client script alert\(1\)/);
    assert.match(message, /Gold Plan/);
  });

  test('bounds oversized input', async () => {
    const db = makeDb(['admin1']);
    await _handler(
      snap({
        client_name: `${'A'.repeat(5000)}<script>alert(1)</script>`,
        service_name: `${'B'.repeat(4000)}\u0000`,
      }),
      context(),
      { db, timestamp: () => TIMESTAMP },
    );

    const message = db.writes[0].data.message;
    assert.ok(message.length < 250);
    assert.doesNotMatch(message, /<script>/);
    assert.doesNotMatch(message, /[\u0000-\u001f\u007f]/);
  });

  test('falls back for non-string notification fields', async () => {
    const db = makeDb(['admin1']);
    await _handler(
      snap({ client_name: { malicious: true }, service_name: 42 }),
      context(),
      { db, timestamp: () => TIMESTAMP },
    );

    assert.equal(db.writes[0].data.message, 'A client just subscribed to a subscription.');
  });

  test('replaying the same subscriptionId does not duplicate notifications', async () => {
    const db = makeDb(['admin1']);
    const event = snap({ client_name: 'Client One', service_name: 'Gold Plan' }, 'subscription-replay');
    const triggerContext = context('subscription-replay');

    await _handler(event, triggerContext, { db, timestamp: () => TIMESTAMP });
    const notificationId = db.writes[0].id;
    await db.collection('notifications').doc(notificationId).update({ read: true, is_read: true });
    await _handler(event, triggerContext, { db, timestamp: () => TIMESTAMP });

    assert.equal(db.writes.length, 1);
    assert.equal(db.docs.get(`notifications/${notificationId}`).read, true);
    assert.equal(db.docs.get(`notifications/${notificationId}`).is_read, true);
  });

  test('chunks many admins into bounded transactions', async () => {
    const adminIds = Array.from({ length: 250 }, (_, index) => `admin${index}`);
    const db = makeDb(adminIds);
    await _handler(snap({}), context('many-admins'), { db, timestamp: () => TIMESTAMP });

    assert.equal(db.writes.length, 250);
    assert.equal(db.transactionCount, 3);
    assert.deepEqual(db.transactionSizes, [100, 100, 50]);
  });
});
