'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler } = require('../onFileStatusChange');

function change(before, after) {
  return {
    before: { data: () => before },
    after: { id: 'file1', data: () => after },
  };
}

function context(fileId = 'file1') {
  return { params: { fileId } };
}

function makeDb(users = { client1: { role: 'client' } }, failRead = null) {
  return {
    collection(name) {
      assert.equal(name, 'users');
      return {
        doc: (id) => ({
          get: async () => {
            if (failRead === id) throw new Error('firestore unavailable');
            const data = users[id];
            return { exists: data !== undefined, data: () => data };
          },
        }),
      };
    },
  };
}

describe('onFileStatusChange notification behavior', () => {
  test('notifies the client once when a pending file becomes approved', async () => {
    const calls = [];
    await _handler(change(
      { status: 'pending_approval', client_id: 'client1' },
      { status: 'approved', client_id: 'client1', category: 'ownership' },
    ), context(), {
      db: makeDb(),
      notify: async (db, params) => calls.push(params),
    });

    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].userIds, ['client1']);
    assert.equal(calls[0].title, 'New Document Available');
    assert.equal(calls[0].createdBy, 'system');
    assert.equal(calls[0].idempotencyKey, 'file-approved-file1');
  });

  test('sanitizes dangerous category values in the client message', async () => {
    const calls = [];
    await _handler(change(
      { status: 'pending_approval', client_id: 'client1' },
      { status: 'approved', client_id: 'client1', category: '"><img src=x onerror=alert(1)>' },
    ), context(), {
      db: makeDb(),
      notify: async (db, params) => calls.push(params),
    });
    assert.equal(calls.length, 1);
    assert.doesNotMatch(calls[0].message, /onerror|img/);
  });

  test('does not notify for unrelated status changes or invalid clients', async () => {
    const calls = [];
    const notify = async (db, params) => calls.push(params);
    await _handler(change(
      { status: 'approved', client_id: 'client1' },
      { status: 'rejected', client_id: 'client1' },
    ), context(), { db: makeDb(), notify });
    await _handler(change(
      { status: 'pending_approval', client_id: 'admin1' },
      { status: 'approved', client_id: 'admin1' },
    ), context(), { db: makeDb({ admin1: { role: 'admin' } }), notify });
    await _handler(change(
      { status: 'pending_approval', client_id: 'missing' },
      { status: 'approved', client_id: 'missing' },
    ), context(), { db: makeDb(), notify });
    assert.equal(calls.length, 0);
  });

  test('propagates Firestore and notify failures', async () => {
    await assert.rejects(
      () => _handler(change(
        { status: 'pending_approval', client_id: 'client1' },
        { status: 'approved', client_id: 'client1' },
      ), context(), {
        db: makeDb({ client1: { role: 'client' } }, 'client1'),
        notify: async () => {},
      }),
      /firestore unavailable/,
    );

    await assert.rejects(
      () => _handler(change(
        { status: 'pending_approval', client_id: 'client1' },
        { status: 'approved', client_id: 'client1' },
      ), context(), {
        db: makeDb(),
        notify: async () => { throw new Error('notify down'); },
      }),
      /notify down/,
    );
  });
});
