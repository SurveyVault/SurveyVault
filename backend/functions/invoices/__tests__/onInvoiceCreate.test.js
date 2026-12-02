'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler } = require('../onInvoiceCreate');

function makeDb({ exists = true, userData = { role: 'client' }, failRead = false } = {}) {
  return {
    collection(name) {
      assert.equal(name, 'users');
      return {
        doc: (id) => {
          assert.equal(id, 'client1');
          return {
            get: async () => {
              if (failRead) throw new Error('firestore unavailable');
              return { exists, data: () => userData };
            },
          };
        },
      };
    },
  };
}

function snap(data) {
  return { id: 'invoice1', data: () => data };
}

function context(invoiceId = 'invoice1') {
  return { params: { invoiceId } };
}

describe('onInvoiceCreate notification behavior', () => {
  test('emits one deterministic invoice notification to the client', async () => {
    const calls = [];
    await _handler(snap({
      client_id: 'client1',
      request_id: 'REQ-26-001',
      total_amount: 12500,
      items: [{ description: 'Survey service' }],
    }), context(), {
      db: makeDb({ userData: { role: 'client', name: 'Client One' } }),
      notify: async (db, params) => calls.push(params),
    });

    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].userIds, ['client1']);
    assert.equal(calls[0].type, 'invoice_added');
    assert.equal(calls[0].link, '/client/invoice');
    assert.equal(calls[0].createdBy, 'system');
    assert.equal(calls[0].idempotencyKey, 'invoice-created-invoice1');
    assert.equal(calls[0].sendEmail, true);
    assert.equal(typeof calls[0].htmlContent, 'string');
  });

  test('dangerous invoice fields do not leak into the notification message', async () => {
    const calls = [];
    await _handler(snap({
      client_id: 'client1',
      request_id: '<script>alert(1)</script>',
      total_amount: '<img src=x onerror=alert(1)>',
    }), context(), {
      db: makeDb(),
      notify: async (db, params) => calls.push(params),
    });

    assert.equal(calls.length, 1);
    assert.doesNotMatch(calls[0].message, /script|onerror/);
    assert.match(calls[0].message, /₹0/);
  });

  test('skips missing or invalid client documents but propagates Firestore failures', async () => {
    const calls = [];
    const notify = async (db, params) => calls.push(params);
    await _handler(snap({ client_id: 'client1', total_amount: 100 }), context(), {
      db: makeDb({ exists: false }),
      notify,
    });
    await _handler(snap({ client_id: 'admin1', total_amount: 100 }), context(), {
      db: {
        collection: () => ({
          doc: () => ({ get: async () => ({ exists: true, data: () => ({ role: 'admin' }) }) }),
        }),
      },
      notify,
    });
    await _handler(snap({ client_id: '../../admin', total_amount: 100 }), context(), {
      db: makeDb(),
      notify,
    });
    assert.equal(calls.length, 0);

    await assert.rejects(
      () => _handler(snap({ client_id: 'client1', total_amount: 100 }), context(), {
        db: makeDb({ failRead: true }),
        notify,
      }),
      /firestore unavailable/,
    );
  });

  test('propagates notify failures', async () => {
    await assert.rejects(
      () => _handler(snap({ client_id: 'client1', total_amount: 100 }), context(), {
        db: makeDb(),
        notify: async () => { throw new Error('notify down'); },
      }),
      /notify down/,
    );
  });
});
