'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler } = require('../createNotification');

const TIMESTAMP = { serverTimestamp: true };

function makeDb({ users = {} } = {}) {
  let generated = 0;
  const writes = [];
  const docs = new Map();
  for (const [uid, data] of Object.entries(users)) docs.set(`users/${uid}`, data);

  function makeRef(collectionName, id) {
    const docId = id || `notification-${++generated}`;
    return { collectionName, id: docId, path: `${collectionName}/${docId}` };
  }

  return {
    writes,
    docs,
    collection(name) {
      return {
        doc: (id) => {
          const ref = makeRef(name, id);
          return {
            ...ref,
            get: async () => ({
              exists: docs.has(ref.path),
              data: () => docs.get(ref.path),
            }),
            update: async (data) => {
              docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
            },
          };
        },
      };
    },
    runTransaction: async (callback) => {
      const pending = [];
      const tx = {
        get: async (ref) => ({
          exists: docs.has(ref.path),
          data: () => docs.get(ref.path),
        }),
        set: (ref, data) => {
          pending.push(() => {
            docs.set(ref.path, data);
            writes.push({ id: ref.id, data });
          });
        },
      };
      const result = await callback(tx);
      for (const apply of pending) apply();
      return result;
    },
  };
}

function context(uid) {
  return uid ? { auth: { uid } } : { auth: null };
}

const BASE = {
  userId: 'client1',
  title: 'Test title',
  message: 'Test message',
  type: 'general',
};

describe('createNotification callable authorization', () => {
  test('requires authentication', async () => {
    await assert.rejects(
      () => _handler(BASE, context(null), { db: makeDb(), timestamp: () => TIMESTAMP }),
      (error) => error.code === 'unauthenticated',
    );
  });

  test('denies ordinary clients', async () => {
    const db = makeDb({
      users: {
        client0: { role: 'client', phone: '5555555555' },
        client1: { role: 'client' },
      },
    });
    await assert.rejects(
      () => _handler(BASE, context('client0'), { db, timestamp: () => TIMESTAMP }),
      (error) => error.code === 'permission-denied',
    );
  });

  test('lets an admin notify any existing user and controls server fields', async () => {
    const db = makeDb({
      users: {
        admin1: { role: 'admin' },
        client1: { role: 'client' },
      },
    });
    const result = await _handler(
      { ...BASE, link: '/client/dashboard' },
      context('admin1'),
      { db, timestamp: () => TIMESTAMP },
    );
    assert.equal(db.writes.length, 1);
    assert.equal(result.id, db.writes[0].id);
    assert.deepEqual(db.writes[0].data, {
      userId: 'client1',
      title: 'Test title',
      message: 'Test message',
      type: 'general',
      link: '/client/dashboard',
      read: false,
      is_read: false,
      createdAt: TIMESTAMP,
      created_at: TIMESTAMP,
      createdBy: 'admin1',
    });
  });

  test('rejects unsupported fields instead of storing injected content', async () => {
    const db = makeDb({ users: { admin1: { role: 'admin' }, client1: { role: 'client' } } });
    await assert.rejects(
      () => _handler({ ...BASE, userId2: 'admin1' }, context('admin1'), { db, timestamp: () => TIMESTAMP }),
      (error) => error.code === 'invalid-argument',
    );
  });

  test('lets a subadmin notify an admin', async () => {
    const db = makeDb({
      users: {
        subadmin1: { role: 'subadmin', phone: '5555555562' },
        admin1: { role: 'admin' },
      },
    });
    await _handler({ ...BASE, userId: 'admin1' }, context('subadmin1'), {
      db,
      timestamp: () => TIMESTAMP,
    });
    assert.equal(db.writes[0].data.userId, 'admin1');
  });

  test('lets a subadmin notify an assigned client by uid or phone id', async () => {
    const db = makeDb({
      users: {
        subadmin1: { role: 'subadmin', phone: '+915555555562' },
        client1: { role: 'client', assigned_subadmins: ['subadmin1'] },
        client2: { role: 'client', assigned_subadmins: ['phone_5555555562'] },
      },
    });
    await _handler(BASE, context('subadmin1'), { db, timestamp: () => TIMESTAMP });
    await _handler({ ...BASE, userId: 'client2' }, context('subadmin1'), {
      db,
      timestamp: () => TIMESTAMP,
    });
    assert.equal(db.writes.length, 2);
  });

  test('denies a subadmin notification to an unassigned client', async () => {
    const db = makeDb({
      users: {
        subadmin1: { role: 'subadmin', phone: '5555555562' },
        client1: { role: 'client', assigned_subadmins: [] },
      },
    });
    await assert.rejects(
      () => _handler(BASE, context('subadmin1'), { db, timestamp: () => TIMESTAMP }),
      (error) => error.code === 'permission-denied',
    );
  });

  test('requires the recipient to exist', async () => {
    const db = makeDb({ users: { admin1: { role: 'admin' } } });
    await assert.rejects(
      () => _handler(BASE, context('admin1'), { db, timestamp: () => TIMESTAMP }),
      (error) => error.code === 'not-found',
    );
  });

  test('validates notification content and local links', async () => {
    const users = { admin1: { role: 'admin' }, client1: { role: 'client' } };
    const opts = (data) => _handler(data, context('admin1'), {
      db: makeDb({ users }),
      timestamp: () => TIMESTAMP,
    });
    await assert.rejects(() => opts({ ...BASE, title: '' }), (error) => error.code === 'invalid-argument');
    await assert.rejects(() => opts({ ...BASE, type: 'danger' }), (error) => error.code === 'invalid-argument');
    await assert.rejects(() => opts({ ...BASE, link: 'https://example.com' }), (error) => error.code === 'invalid-argument');
    await assert.rejects(() => opts({ ...BASE, link: '//example.com' }), (error) => error.code === 'invalid-argument');
    await assert.rejects(() => opts({ ...BASE, link: '/vault' }), (error) => error.code === 'invalid-argument');
    await assert.rejects(() => opts({ ...BASE, link: '/payments' }), (error) => error.code === 'invalid-argument');
  });

  test('lets a client create a server-authored document notification to self', async () => {
    const db = makeDb({ users: { client0: { role: 'client' } } });
    await _handler(
      { template: 'client_document_uploaded', category: 'ownership' },
      context('client0'),
      { db, timestamp: () => TIMESTAMP },
    );
    assert.equal(db.writes.length, 1);
    assert.equal(db.writes[0].data.userId, 'client0');
    assert.equal(db.writes[0].data.title, 'New Document Uploaded');
    assert.equal(
      db.writes[0].data.message,
      'A new document (OWNERSHIP DOCUMENTS) has been added to your account.',
    );
    assert.equal(db.writes[0].data.type, 'file_uploaded');
    assert.equal(db.writes[0].data.link, '/client/vault');
    assert.equal(db.writes[0].data.createdBy, 'client0');
  });

  test('client self-template flow rejects recipient, content and category injection', async () => {
    const db = makeDb({
      users: { client0: { role: 'client' }, admin1: { role: 'admin' } },
    });
    const opts = (data) => _handler(data, context('client0'), {
      db,
      timestamp: () => TIMESTAMP,
    });
    await assert.rejects(
      () => opts({ template: 'client_document_uploaded', userId: 'admin1' }),
      (error) => error.code === 'invalid-argument',
    );
    await assert.rejects(
      () => opts({ template: 'client_document_uploaded', title: 'Injected' }),
      (error) => error.code === 'invalid-argument',
    );
    await assert.rejects(
      () => opts({ template: 'client_document_uploaded', category: 'arbitrary' }),
      (error) => error.code === 'invalid-argument',
    );
    await assert.rejects(
      () => opts({ template: 'unknown_template' }),
      (error) => error.code === 'invalid-argument',
    );
    assert.equal(db.writes.length, 0);
  });

  test('rejects self-template calls from non-clients', async () => {
    const db = makeDb({
      users: {
        admin1: { role: 'admin' },
        subadmin1: { role: 'subadmin', phone: '5555555562' },
      },
    });

    await assert.rejects(
      () => _handler(
        { template: 'client_document_uploaded', category: 'ownership' },
        context('admin1'),
        { db, timestamp: () => TIMESTAMP },
      ),
      (error) => error.code === 'permission-denied',
    );
    await assert.rejects(
      () => _handler(
        { template: 'client_document_uploaded', category: 'ownership' },
        context('subadmin1'),
        { db, timestamp: () => TIMESTAMP },
      ),
      (error) => error.code === 'permission-denied',
    );
    assert.equal(db.writes.length, 0);
  });

  test('repeated staff calls with the same idempotencyKey write once', async () => {
    const db = makeDb({ users: { admin1: { role: 'admin' }, client1: { role: 'client' } } });
    const payload = { ...BASE, link: '/client/dashboard', idempotencyKey: 'staff-notice-1' };

    const first = await _handler(payload, context('admin1'), { db, timestamp: () => TIMESTAMP });
    const notificationPath = `notifications/${first.id}`;
    await db.collection('notifications').doc(first.id).update({ read: true, is_read: true });
    const second = await _handler(payload, context('admin1'), { db, timestamp: () => TIMESTAMP });

    assert.match(first.id, /^n1_[0-9a-f]{64}$/);
    assert.equal(second.id, first.id);
    assert.equal(db.writes.length, 1);
    assert.equal(db.docs.get(notificationPath).read, true);
    assert.equal(db.docs.get(notificationPath).is_read, true);
  });

  test('repeated client upload notifications with the same key write once', async () => {
    const db = makeDb({ users: { client0: { role: 'client' } } });
    const payload = {
      template: 'client_document_uploaded',
      category: 'ownership',
      idempotencyKey: 'client-upload:file-1',
    };

    const first = await _handler(payload, context('client0'), { db, timestamp: () => TIMESTAMP });
    const notificationPath = `notifications/${first.id}`;
    await db.collection('notifications').doc(first.id).update({ read: true, is_read: true });
    const second = await _handler(payload, context('client0'), { db, timestamp: () => TIMESTAMP });

    assert.equal(second.id, first.id);
    assert.equal(db.writes.length, 1);
    assert.equal(db.writes[0].data.idempotencyKey, 'client-upload:file-1');
    assert.equal(db.docs.get(notificationPath).read, true);
  });

  test('rejects idempotency keys with control characters', async () => {
    const db = makeDb({ users: { admin1: { role: 'admin' }, client1: { role: 'client' } } });
    await assert.rejects(
      () => _handler(
        { ...BASE, idempotencyKey: 'notice\n1' },
        context('admin1'),
        { db, timestamp: () => TIMESTAMP },
      ),
      (error) => error.code === 'invalid-argument',
    );
  });
});
