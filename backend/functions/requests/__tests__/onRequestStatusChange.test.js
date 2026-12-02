'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler } = require('../onRequestStatusChange');

function makeDb(users = { client1: { role: 'client' }, sub1: { role: 'subadmin' } }, failRead = null) {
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

function change(before, after) {
  return { before: { data: () => before }, after: { id: 'req1', data: () => after } };
}

function context() {
  return { params: { requestId: 'req1' } };
}

describe('onRequestStatusChange notification behavior', () => {
  test('notifies the client with deterministic keys and system authorship', async () => {
    const calls = [];
    await _handler(change(
      { status: 'pending' },
      { status: 'approved', client_id: 'client1', request_number: 'REQ-26-001' },
    ), context(), {
      db: makeDb(),
      notify: async (db, params) => calls.push(params),
    });

    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].userIds, ['client1']);
    assert.equal(calls[0].createdBy, 'system');
    assert.equal(calls[0].idempotencyKey, 'request-status-req1-approved');
    assert.equal(calls[0].sendEmail, true);
  });

  test('notifies an assigned subadmin with a deterministic key', async () => {
    const calls = [];
    await _handler(change(
      { status: 'approved', assigned_to: null },
      { status: 'approved', assigned_to: 'sub1', request_number: 'REQ-26-001' },
    ), context(), {
      db: makeDb(),
      notify: async (db, params) => calls.push(params),
    });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].type, 'task_assigned');
    assert.equal(calls[0].createdBy, 'system');
    assert.equal(calls[0].idempotencyKey, 'request-assigned-req1-sub1');
  });

  test('skips invalid clients and assignment targets', async () => {
    const calls = [];
    await _handler(change(
      { status: 'pending' },
      { status: 'approved', client_id: 'admin1', request_number: 'REQ-26-001' },
    ), context(), {
      db: makeDb({ admin1: { role: 'admin' } }),
      notify: async (db, params) => calls.push(params),
    });
    await _handler(change(
      { status: 'approved', assigned_to: null },
      { status: 'approved', assigned_to: 'missing' },
    ), context(), {
      db: makeDb(),
      notify: async (db, params) => calls.push(params),
    });
    assert.equal(calls.length, 0);
  });

  test('sanitizes dangerous request numbers and rejection reasons', async () => {
    const calls = [];
    await _handler(change(
      { status: 'pending' },
      {
        status: 'rejected',
        client_id: 'client1',
        request_number: '<script>alert(1)</script>',
        rejection_reason: '<img src=x onerror=alert(1)>',
      },
    ), context(), {
      db: makeDb(),
      notify: async (db, params) => calls.push(params),
    });

    assert.equal(calls.length, 1);
    assert.doesNotMatch(calls[0].message, /script|onerror/);
    assert.match(calls[0].message, /Not specified/);
  });

  test('propagates lookup and notification failures', async () => {
    await assert.rejects(
      () => _handler(change(
        { status: 'pending' },
        { status: 'approved', client_id: 'client1' },
      ), context(), {
        db: makeDb({ client1: { role: 'client' } }, 'client1'),
        notify: async () => {},
      }),
      /firestore unavailable/,
    );

    await assert.rejects(
      () => _handler(change(
        { status: 'pending' },
        { status: 'approved', client_id: 'client1' },
      ), context(), {
        db: makeDb(),
        notify: async () => { throw new Error('notify down'); },
      }),
      /notify down/,
    );
  });
});
