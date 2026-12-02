'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  COLLECTION,
  outboxId,
  enqueueDelivery,
  _handler: processOutboxDelivery,
} = require('../../utils/notificationOutbox');
const { processInvoicePayment } = require('../paymentProcessors');
const { _handler: payInvoiceViaWallet } = require('../payInvoiceViaWallet');
const { _handler: updateInvoiceStatus } = require('../updateStatus');
const { invoiceSnapshot } = require('../paymentValidation');

function makeDb(initial = {}) {
  const docs = new Map(Object.entries(initial).map(([path, data]) => [path, { ...data }]));
  const writes = [];
  let queue = Promise.resolve();

  function refFor(path) {
    return {
      path,
      get: async () => ({
        exists: docs.has(path),
        data: () => docs.get(path),
        ref: { path },
      }),
      set: async (data, options) => {
        docs.set(path, options && options.merge ? { ...(docs.get(path) || {}), ...data } : { ...data });
        writes.push({ path, data, options });
      },
      update: async (data) => {
        docs.set(path, { ...(docs.get(path) || {}), ...data });
        writes.push({ path, data, options: { update: true } });
      },
      collection: (name) => ({ doc: (id) => refFor(`${path}/${name}/${id}`) }),
    };
  }

  return {
    docs,
    writes,
    collection(name) {
      return {
        doc: (id) => refFor(`${name}/${id}`),
        add: async (data) => {
          const path = `${name}/generated-${writes.length}`;
          docs.set(path, { ...data });
          writes.push({ path, data, options: { add: true } });
          return refFor(path);
        },
      };
    },
    runTransaction(callback) {
      const run = queue.then(async () => {
        const pending = [];
        const tx = {
          get: async (ref) => ({
            exists: docs.has(ref.path),
            data: () => docs.get(ref.path),
            ref,
          }),
          set: (ref, data, options) => {
            pending.push(() => {
              docs.set(ref.path, options && options.merge
                ? { ...(docs.get(ref.path) || {}), ...data }
                : { ...data });
              writes.push({ path: ref.path, data, options });
            });
          },
          update: (ref, data) => {
            pending.push(() => {
              docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
              writes.push({ path: ref.path, data, options: { update: true } });
            });
          },
        };
        const result = await callback(tx);
        for (const apply of pending) apply();
        return result;
      });
      queue = run.then(() => {}, () => {});
      return run;
    },
  };
}

function deliverySnap(db, id) {
  return {
    id,
    data: () => db.docs.get(`${COLLECTION}/${id}`),
  };
}

describe('notification outbox', () => {
  test('enqueueDelivery is deterministic and skips existing deliveries', async () => {
    const db = makeDb();
    const params = {
      userIds: ['client1'],
      title: 'Payment Received',
      idempotencyKey: 'payment:order1:inv1:client',
    };
    const first = await enqueueDelivery(db, params);
    const second = await enqueueDelivery(db, params);

    assert.equal(first.queued, true);
    assert.equal(second.queued, false);
    assert.equal(first.id, outboxId(params.idempotencyKey));
    const stored = db.docs.get(`${COLLECTION}/${first.id}`);
    assert.equal(stored.status, 'pending');
    assert.equal(stored.createdBy, 'system');
    assert.deepEqual(stored.userIds, ['client1']);
  });

  test('delivery marks success, records retryable failure, and can be retried', async () => {
    const id = 'delivery1';
    const db = makeDb({
      [`${COLLECTION}/${id}`]: {
        userIds: ['client1'],
        title: 'Payment Received',
        idempotencyKey: 'payment:order1:inv1:client',
        status: 'pending',
        attempts: 0,
        createdBy: 'system',
      },
    });
    let attempts = 0;
    const notify = async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('fcm unavailable');
      return { written: 1 };
    };

    await assert.rejects(
      () => processOutboxDelivery(deliverySnap(db, id), { params: { deliveryId: id } }, { db, notify }),
      /fcm unavailable/,
    );
    const failed = db.docs.get(`${COLLECTION}/${id}`);
    assert.equal(failed.status, 'failed');
    assert.equal(failed.attempts, 1);

    const result = await processOutboxDelivery(deliverySnap(db, id), { params: { deliveryId: id } }, { db, notify });
    assert.equal(result.delivered, true);
    const delivered = db.docs.get(`${COLLECTION}/${id}`);
    assert.equal(delivered.status, 'delivered');
    assert.equal(delivered.lastError, null);
  });

  test('admin deliveries are processed through notifyAdmins', async () => {
    const id = 'delivery-admin';
    const db = makeDb({
      [`${COLLECTION}/${id}`]: {
        admin: true,
        title: 'Payment Received',
        idempotencyKey: 'payment:order1:inv1:admins',
        status: 'pending',
        attempts: 0,
      },
    });
    const adminCalls = [];
    const result = await processOutboxDelivery(deliverySnap(db, id), { params: { deliveryId: id } }, {
      db,
      notify: async () => { throw new Error('should not use notify'); },
      notifyAdmins: async (usedDb, params) => adminCalls.push(params),
    });

    assert.equal(result.delivered, true);
    assert.equal(adminCalls.length, 1);
    assert.equal(adminCalls[0].createdBy, 'system');
    assert.equal(adminCalls[0].idempotencyKey, 'payment:order1:inv1:admins');
  });
});

function failingEnqueue(deps = {}) {
  const attempts = [];
  return {
    attempts,
    safeEnqueueDelivery: async (db, params) => {
      attempts.push(params);
      throw new Error('notification infrastructure down');
    },
    ...deps,
  };
}

describe('payment notification failure isolation', () => {
  test('verified gateway payment succeeds when notification enqueue fails', async () => {
    const invoice = {
      invoice_id: 'inv1',
      client_id: 'client1',
      total_amount: 1000,
      advance_paid: 0,
      balance_due: 1000,
      status: 'pending',
      request_ids: [],
    };
    const order = {
      order_id: 'order1',
      amount: 1000,
      currency: 'INR',
      purpose: 'invoice',
      customer_uid: 'client1',
      allow_public: true,
      invoice_id: 'inv1',
      invoice_snapshot: invoiceSnapshot(invoice),
      status: 'pending',
    };
    const db = makeDb({
      'payment_orders/order1': order,
      'invoices/inv1': invoice,
      'users/client1': { role: 'client' },
    });
    const enqueue = failingEnqueue();

    const result = await processInvoicePayment({
      db,
      order,
      cashfreeOrder: { order_id: 'order1', order_status: 'PAID', order_amount: 1000, order_currency: 'INR' },
      deps: enqueue,
    });

    assert.equal(result.success, true);
    assert.equal(result.newInvoiceStatus, 'paid');
    assert.equal(db.docs.get('invoices/inv1').settlement_verified, true);
    assert.equal(enqueue.attempts.length, 2);
    assert.equal(enqueue.attempts[0].idempotencyKey, 'payment:order1:inv1:client');
    assert.equal(enqueue.attempts[1].idempotencyKey, 'payment:order1:inv1:admins');
    assert.equal(enqueue.attempts[0].createdBy, 'system');
  });

  test('wallet payment succeeds when notification enqueue fails', async () => {
    const db = makeDb({
      'users/client1': { role: 'client', vault_balance: 2000 },
      'invoices/inv1': {
        client_id: 'client1',
        total_amount: 1000,
        advance_paid: 0,
        balance_due: 1000,
        status: 'pending',
      },
      'settings/wallet': { discount_percentage: 0 },
    });
    const enqueue = failingEnqueue();

    const result = await payInvoiceViaWallet(
      { invoice_id: 'inv1' },
      { auth: { uid: 'client1' } },
      { db, ...enqueue },
    );

    assert.equal(result.success, true);
    assert.equal(result.newInvoiceStatus, 'paid');
    assert.equal(enqueue.attempts.length, 2);
    assert.equal(enqueue.attempts[0].idempotencyKey, 'wallet-payment:inv1:client');
  });

  test('manual settlement succeeds when notification enqueue fails', async () => {
    const db = makeDb({
      'users/admin1': { role: 'admin' },
      'users/client1': { role: 'client' },
      'invoices/inv1': {
        client_id: 'client1',
        total_amount: 1000,
        advance_paid: 0,
        balance_due: 1000,
        status: 'pending',
      },
    });
    const enqueue = failingEnqueue();

    const result = await updateInvoiceStatus(
      { invoice_id: 'inv1', amount_paid: 1000 },
      { auth: { uid: 'admin1' } },
      { db, ...enqueue },
    );

    assert.equal(result.success, true);
    assert.equal(result.newInvoiceStatus, 'paid');
    assert.equal(enqueue.attempts.length, 2);
    assert.equal(enqueue.attempts[0].idempotencyKey, 'manual-payment:inv1:1000:client');
  });
});
