'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolveGiftCharge } = require('../giftPricing');

const GIFT = { id: 'g1', name: 'Bluetooth Speaker', pointsRequired: 500 };
const GIFT2 = { id: 'g2', name: 'Power Bank', pointsRequired: '250' };

test('uses the server-configured cost, ignoring a tampered client cost', () => {
  const result = resolveGiftCharge(
    { id: 'g1', name: 'Bluetooth Speaker', pointsRequired: 0 },
    [GIFT, GIFT2]
  );
  assert.deepEqual(result, { pointsRequired: 500, name: 'Bluetooth Speaker' });
});

test('matches by name and normalizes numeric strings', () => {
  const result = resolveGiftCharge(
    { name: 'Power Bank', pointsRequired: 1 },
    [GIFT, GIFT2]
  );
  assert.deepEqual(result, { pointsRequired: 250, name: 'Power Bank' });
});

test('uses the configured name even when the client sends a different label', () => {
  const result = resolveGiftCharge(
    { id: 'g1', name: 'Bluetooth Speaker', pointsRequired: 0 },
    [GIFT]
  );
  assert.equal(result.name, 'Bluetooth Speaker');
});

test('rejects an unknown gift when a catalogue exists', () => {
  assert.throws(
    () => resolveGiftCharge({ name: 'Free iPhone', pointsRequired: 0 }, [GIFT]),
    /Unknown gift/
  );
});

test('allows a custom request (0 points) when no catalogue is configured', () => {
  const result = resolveGiftCharge({ name: 'Custom Request', pointsRequired: 0 }, []);
  assert.deepEqual(result, { pointsRequired: 0, name: 'Custom Request' });
});

test('rejects a malformed configured cost', () => {
  assert.throws(
    () => resolveGiftCharge({ id: 'bad', name: 'Bad Gift' }, [
      { id: 'bad', name: 'Bad Gift', pointsRequired: 'lots' },
    ]),
    /misconfigured/
  );
});

test('rejects a negative configured cost', () => {
  assert.throws(
    () => resolveGiftCharge({ id: 'neg', name: 'Negative Gift' }, [
      { id: 'neg', name: 'Negative Gift', pointsRequired: -10 },
    ]),
    /misconfigured/
  );
});

test('rejects a missing gift name', () => {
  assert.throws(() => resolveGiftCharge({}, []), /Invalid gift/);
});

function makeRedeemDb({ userData, referrals = {} } = {}) {
  const docs = new Map([
    ['users/user1', userData],
    ['settings/referrals', referrals],
  ]);
  const writes = [];
  let transactionCount = 0;
  let generated = 0;

  function makeRef(collectionName, id) {
    const docId = id || `generated-${++generated}`;
    return { collectionName, id: docId, path: `${collectionName}/${docId}` };
  }

  return {
    docs,
    writes,
    get transactionCount() {
      return transactionCount;
    },
    collection(name) {
      return { doc: (id) => makeRef(name, id) };
    },
    runTransaction: async (callback) => {
      transactionCount += 1;
      const pending = [];
      const tx = {
        get: async (ref) => ({
          exists: docs.has(ref.path),
          data: () => docs.get(ref.path),
        }),
        update: (ref, data) => pending.push(() => {
          docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
          writes.push({ type: 'update', ref, data });
        }),
        set: (ref, data) => pending.push(() => {
          docs.set(ref.path, data);
          writes.push({ type: 'set', ref, data });
        }),
      };
      const result = await callback(tx);
      for (const apply of pending) apply();
      return result;
    },
  };
}

test('gift redemption deducts server-configured points inside a transaction', async () => {
  const { _processRedemption } = require('../redeemPoints');
  const db = makeRedeemDb({
    userData: { name: 'Client', phone: '5555555555', totalPointsBalance: 1000 },
    referrals: { gifts: [{ id: 'g1', name: 'Bluetooth Speaker', pointsRequired: 500 }] },
  });

  const result = await _processRedemption(
    db,
    'user1',
    { type: 'gift', gift: { id: 'g1', name: 'Bluetooth Speaker', pointsRequired: 1 } },
    () => 'timestamp',
  );

  assert.equal(db.transactionCount, 1);
  assert.equal(db.docs.get('users/user1').totalPointsBalance, 500);
  const giftRequest = db.writes.find((write) => write.ref.collectionName === 'gift_requests').data;
  const pointTransaction = db.writes.find((write) => write.ref.collectionName === 'point_transactions').data;
  assert.equal(giftRequest.pointsUsed, 500);
  assert.equal(pointTransaction.amount, 500);
  assert.equal(result.success, true);
});

test('insufficient points are rejected using the authoritative catalogue cost', async () => {
  const { _processRedemption } = require('../redeemPoints');
  const db = makeRedeemDb({
    userData: { totalPointsBalance: 100 },
    referrals: { gifts: [{ id: 'g1', name: 'Bluetooth Speaker', pointsRequired: 500 }] },
  });

  await assert.rejects(
    _processRedemption(
      db,
      'user1',
      { type: 'gift', gift: { id: 'g1', name: 'Bluetooth Speaker', pointsRequired: 1 } },
      () => 'timestamp',
    ),
    /Insufficient points/,
  );
  assert.equal(db.writes.length, 0);
});
