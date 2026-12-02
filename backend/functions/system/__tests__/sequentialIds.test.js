'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildSequentialId, buildInvoiceNumber } = require('../../invoices/invoiceNumber');
const { _handler, reservationHash } = require('../allocateSequentialId');

const NOW = new Date('2026-11-17T10:00:00Z');

function counterSnap(values = {}) {
  return { exists: true, data: () => values };
}

function makeRef(db, path) {
  return {
    path,
    collection(name) {
      return { doc: (id) => makeRef(db, `${path}/${name}/${id}`) };
    },
  };
}

function makeDb({ users = {}, counters = {}, reservations = {}, rateLimits = {} } = {}) {
  const docs = new Map();
  docs.set('settings/counters', { ...counters });
  for (const [id, data] of Object.entries(reservations)) {
    docs.set(`settings/idReservations/reservations/${id}`, { ...data });
  }
  for (const [id, data] of Object.entries(rateLimits)) {
    docs.set(`settings/idReservations/rateLimits/${id}`, { ...data });
  }
  const writes = [];
  let queue = Promise.resolve();
  let transactionCount = 0;

  return {
    writes,
    docs,
    get transactionCount() {
      return transactionCount;
    },
    collection(name) {
      if (name === 'users') {
        return {
          doc: (uid) => ({
            get: async () => ({
              exists: users[uid] !== undefined,
              data: () => users[uid],
            }),
          }),
        };
      }
      assert.equal(name, 'settings');
      return { doc: (id) => makeRef(this, `settings/${id}`) };
    },
    runTransaction: async (callback) => {
      transactionCount += 1;
      const run = queue.then(async () => {
        const pending = [];
        const tx = {
          get: async (ref) => ({
            exists: docs.has(ref.path),
            data: () => docs.get(ref.path),
          }),
          set: (ref, data, options) => {
            pending.push(() => {
              const updated = options && options.merge
                ? { ...(docs.get(ref.path) || {}), ...data }
                : data;
              docs.set(ref.path, updated);
              writes.push({ ref, data, options });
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

function context(uid) {
  return uid ? { auth: { uid } } : { auth: null };
}

function counterWrites(db) {
  return db.writes.filter((write) => write.ref.path === 'settings/counters');
}

describe('sequential id helpers', () => {
  test('builds yearly invoice and request ids', () => {
    assert.equal(
      buildSequentialId('invoice', counterSnap({ invoiceCount_2026: 41 }), NOW).id,
      'INV-26-042',
    );
    assert.equal(
      buildSequentialId('request', counterSnap({ requestCount_2026: 8 }), NOW).id,
      'REQ-26-009',
    );
  });

  test('builds client, admin and subadmin ids', () => {
    assert.equal(buildSequentialId('client', counterSnap({ client_seq_new: 100 }), NOW).id, 'BLS-0101');
    assert.equal(buildSequentialId('admin', counterSnap({ admin_seq: 9 }), NOW).id, 'ADM-010');
    assert.equal(buildSequentialId('subadmin', counterSnap({ subadmin_seq: 2 }), NOW).id, 'SUB-003');
  });

  test('preserves buildInvoiceNumber output', () => {
    assert.deepEqual(buildInvoiceNumber(counterSnap({ invoiceCount_2026: 0 }), NOW), {
      counterKey: 'invoiceCount_2026',
      count: 1,
      invoiceNumber: 'INV-26-001',
    });
  });

  test('rejects unknown id kinds', () => {
    assert.throws(() => buildSequentialId('unknown', counterSnap(), NOW), /Unknown sequential id kind/);
  });
});

describe('allocateSequentialId handler', () => {
  test('requires authentication and supported kinds', async () => {
    await assert.rejects(
      () => _handler({ kind: 'client' }, context(null), { db: makeDb(), now: NOW }),
      (error) => error.code === 'unauthenticated',
    );

    const db = makeDb({ users: { admin1: { role: 'admin' } } });
    await assert.rejects(
      () => _handler({ kind: 'counters' }, context('admin1'), { db, now: NOW }),
      (error) => error.code === 'invalid-argument',
    );
  });

  test('allocates ids inside a transaction without changing the numbering format', async () => {
    const db = makeDb();
    const result = await _handler({ kind: 'client' }, context('new-client'), { db, now: NOW });
    assert.equal(result.id, 'BLS-0001');
    assert.equal(db.transactionCount, 1);
    assert.deepEqual(counterWrites(db)[0].data, { client_seq_new: 1 });
    assert.deepEqual(counterWrites(db)[0].options, { merge: true });

    const invoiceDb = makeDb({
      users: { staff1: { role: 'subadmin' } },
      counters: { invoiceCount_2026: 3 },
    });
    const invoiceResult = await _handler({ kind: 'invoice' }, context('staff1'), { db: invoiceDb, now: NOW });
    assert.equal(invoiceResult.id, 'INV-26-004');
    assert.deepEqual(counterWrites(invoiceDb)[0].data, { invoiceCount_2026: 4 });
  });

  test('keeps existing authorization rules', async () => {
    const existingClient = makeDb({
      users: { client1: { role: 'client', client_id: 'BLS-0001' } },
    });
    await assert.rejects(
      () => _handler({ kind: 'client' }, context('client1'), { db: existingClient, now: NOW }),
      (error) => error.code === 'permission-denied',
    );

    const blocked = makeDb({ users: { client1: { role: 'client', status: 'blocked' } } });
    await assert.rejects(
      () => _handler({ kind: 'request' }, context('client1'), { db: blocked, now: NOW }),
      (error) => error.code === 'permission-denied',
    );

    const clientDb = makeDb({ users: { client1: { role: 'client' } } });
    await assert.rejects(
      () => _handler({ kind: 'invoice' }, context('client1'), { db: clientDb, now: NOW }),
      (error) => error.code === 'permission-denied',
    );
  });

  test('duplicate idempotency keys reuse the reservation without incrementing the counter', async () => {
    const db = makeDb({ users: { client1: { role: 'client', status: 'active' } } });
    const first = await _handler({
      kind: 'request',
      idempotencyKey: 'client-1-request',
      resourceId: 'request-draft-1',
    }, context('client1'), { db, now: NOW });
    const second = await _handler({
      kind: 'request',
      idempotencyKey: 'client-1-request',
      resourceId: 'request-draft-1',
    }, context('client1'), { db, now: NOW });

    assert.equal(first.id, 'REQ-26-001');
    assert.equal(second.id, first.id);
    assert.equal(second.reused, true);
    assert.equal(counterWrites(db).length, 1);

    const hash = reservationHash('client1', 'request', 'client-1-request');
    const reservation = db.docs.get(`settings/idReservations/reservations/${hash}`);
    assert.equal(reservation.id, first.id);
    assert.equal(reservation.resourceId, 'request-draft-1');
    assert.equal(reservation.uid, 'client1');
    assert.equal(new Date(reservation.expiresAt).getTime(), NOW.getTime() + 24 * 60 * 60 * 1000);
  });

  test('concurrent duplicate calls return the same id', async () => {
    const db = makeDb({ users: { client1: { role: 'client', status: 'active' } } });
    const payload = { kind: 'request', idempotencyKey: 'concurrent-request' };
    const [first, second] = await Promise.all([
      _handler(payload, context('client1'), { db, now: NOW }),
      _handler(payload, context('client1'), { db, now: NOW }),
    ]);
    assert.equal(first.id, second.id);
    assert.equal(counterWrites(db).length, 1);
  });

  test('replaying after failed resource creation returns the reserved id', async () => {
    const db = makeDb({ users: { client1: { role: 'client', status: 'active' } } });
    const payload = { kind: 'request', resourceId: 'failed-request-doc' };
    const first = await _handler(payload, context('client1'), { db, now: NOW });
    assert.equal(first.id, 'REQ-26-001');
    assert.equal(first.reserved, true);

    const replay = await _handler(payload, context('client1'), { db, now: NOW });
    assert.equal(replay.id, first.id);
    assert.equal(replay.reused, true);
    assert.equal(counterWrites(db).length, 1);
  });

  test('expired reservations allocate a fresh id', async () => {
    const expired = new Date(NOW.getTime() - 1000).toISOString();
    const hash = reservationHash('client1', 'request', 'stale-key');
    const db = makeDb({
      users: { client1: { role: 'client', status: 'active' } },
      reservations: {
        [hash]: {
          uid: 'client1',
          kind: 'request',
          id: 'REQ-26-001',
          count: 1,
          counterKey: 'requestCount_2026',
          expiresAt: expired,
          expiration: expired,
        },
      },
      counters: { requestCount_2026: 4 },
    });

    const result = await _handler({ kind: 'request', idempotencyKey: 'stale-key' }, context('client1'), {
      db,
      now: NOW,
    });
    assert.equal(result.id, 'REQ-26-005');
    assert.equal(result.reused, false);
    assert.equal(db.docs.get(`settings/idReservations/reservations/${hash}`).id, 'REQ-26-005');
    assert.deepEqual(counterWrites(db)[0].data, { requestCount_2026: 5 });
  });

  test('honors a provided reservation lifetime', async () => {
    const db = makeDb({ users: { client1: { role: 'client', status: 'active' } } });
    const result = await _handler({
      kind: 'request',
      idempotencyKey: 'short-lived',
      expiration: 60000,
    }, context('client1'), { db, now: NOW });
    assert.equal(new Date(result.expiration).getTime(), NOW.getTime() + 60000);
  });

  test('rate limits allocations per user and kind inside the transaction', async () => {
    const db = makeDb({ users: { client1: { role: 'client', status: 'active' } } });
    for (let index = 0; index < 10; index += 1) {
      await _handler({ kind: 'request' }, context('client1'), { db, now: NOW });
    }

    await assert.rejects(
      () => _handler({ kind: 'request' }, context('client1'), { db, now: NOW }),
      (error) => error.code === 'resource-exhausted',
    );
    assert.equal(counterWrites(db).length, 10);

    const otherKind = await _handler({ kind: 'invoice' }, context('client1'), {
      db: makeDb({ users: { client1: { role: 'admin' } } }),
      now: NOW,
    });
    assert.equal(otherKind.id, 'INV-26-001');
  });
});
