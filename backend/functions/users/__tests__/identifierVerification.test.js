'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler: updateUserIdentifiers } = require('../updateUserIdentifiers');
const { _handler: issueIdentifierChangeProof } = require('../issueIdentifierChangeProof');
const { createIdentifierProof } = require('../identifierProof');

const NOW = new Date('2026-01-01T00:00:00.000Z');

function makeDb(initial = {}) {
  const docs = new Map(Object.entries(initial).map(([path, data]) => [path, { ...data }]));
  let queue = Promise.resolve();

  function makeRef(path) {
    const snapshot = () => ({
      exists: docs.has(path),
      data: () => docs.get(path),
      ref: makeRef(path),
    });
    return {
      path,
      get: async () => snapshot(),
      set: async (data, options) => {
        docs.set(path, options?.merge ? { ...(docs.get(path) || {}), ...data } : { ...data });
      },
      create: async (data) => {
        if (docs.has(path)) throw new Error('already exists');
        docs.set(path, { ...data });
      },
      update: async (data) => {
        docs.set(path, { ...(docs.get(path) || {}), ...data });
      },
      delete: async () => {
        docs.delete(path);
      },
      collection: (name) => makeRef(`${path}/${name}`),
      doc: (id) => makeRef(`${path}/${id}`),
    };
  }

  return {
    docs,
    collection(name) {
      return makeRef(name);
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
          set: (ref, data, options) => pending.push(() => {
            docs.set(ref.path, options?.merge ? { ...(docs.get(ref.path) || {}), ...data } : { ...data });
          }),
          update: (ref, data) => pending.push(() => {
            docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
          }),
          delete: (ref) => pending.push(() => docs.delete(ref.path)),
        };
        const result = await callback(tx);
        for (const apply of pending) apply();
        return result;
      });
      queue = run.catch(() => {});
      return run;
    },
  };
}

function makeAuth(uid = 'user-1') {
  const updates = [];
  return {
    updates,
    getUser: async () => ({ uid, email: '919876543210@bls.surveyvault.app' }),
    updateUser: async (targetUid, data) => {
      updates.push({ uid: targetUid, data });
    },
  };
}

function baseDocs() {
  return {
    'users/user-1': {
      uid: 'user-1',
      phone: '9876543210',
      email: 'old@example.com',
      role: 'client',
      status: 'active',
    },
    'auth_users/9876543210': {
      uid: 'user-1',
      phone: '+919876543210',
      email: 'old@example.com',
      role: 'client',
      status: 'active',
      has_pin: true,
    },
  };
}

async function addProof(db, { uid = 'user-1', identifierType, identifier, expiresAtMs = NOW.getTime() + 60000, consumed = false }) {
  return createIdentifierProof(db, {
    uid,
    identifierType,
    identifier,
    operation: 'updateUserIdentifiers',
    now: NOW,
    ttlMs: expiresAtMs - NOW.getTime(),
    source: 'test',
  }).then(async (proof) => {
    if (consumed) db.docs.set(`identifier_change_proofs/${proof.nonce}`, {
      ...db.docs.get(`identifier_change_proofs/${proof.nonce}`),
      consumed: true,
    });
    return proof;
  });
}

describe('identifier change verification', () => {
  test('issues proof only for a phone linked to the authenticated account', async () => {
    const db = makeDb();
    const result = await issueIdentifierChangeProof({
      auth: { uid: 'user-1', token: { firebase: { identities: { phone: ['+919876543210'] } } } },
      data: { identifierType: 'phone', identifier: '9876543210' },
    }, { db, now: NOW });

    assert.equal(result.success, true);
    assert.equal(result.proof.length, 43);
    assert.equal(db.docs.get(`identifier_change_proofs/${result.proof}`).uid, 'user-1');
  });

  test('rejects proof request for a phone not linked to the account', async () => {
    await assert.rejects(
      issueIdentifierChangeProof({
        auth: { uid: 'user-1', token: { firebase: { identities: { phone: ['+919999999999'] } } } },
        data: { identifierType: 'phone', identifier: '9876543210' },
      }, { db: makeDb(), now: NOW }),
      (err) => err.code === 'permission-denied'
    );
  });

  test('rejects unauthenticated calls', async () => {
    await assert.rejects(
      updateUserIdentifiers({ auth: null, data: { newPhone: '9876543210' } }, { db: makeDb(), now: NOW }),
      (err) => err.code === 'unauthenticated'
    );
  });

  test('rejects phone change without a valid proof', async () => {
    await assert.rejects(
      updateUserIdentifiers({
        auth: { uid: 'user-1' },
        data: { newPhone: '9999999999', verificationProofs: { phone: 'missing' } },
      }, { db: makeDb(baseDocs()), now: NOW }),
      (err) => err.code === 'permission-denied'
    );
  });

  test('rejects proof issued for a different user', async () => {
    const db = makeDb(baseDocs());
    const proof = await addProof(db, { uid: 'attacker', identifierType: 'phone', identifier: '9999999999' });
    await assert.rejects(
      updateUserIdentifiers({
        auth: { uid: 'user-1' },
        data: { newPhone: '9999999999', verificationProofs: { phone: proof.nonce } },
      }, { db, now: NOW }),
      (err) => err.code === 'permission-denied'
    );
  });

  test('rejects expired and consumed proofs', async () => {
    for (const options of [
      { identifierType: 'phone', identifier: '9999999999', expiresAtMs: NOW.getTime() - 1 },
      { identifierType: 'phone', identifier: '9999999999', consumed: true },
    ]) {
      const db = makeDb(baseDocs());
      const proof = await addProof(db, options);
      await assert.rejects(
        updateUserIdentifiers({
          auth: { uid: 'user-1' },
          data: { newPhone: '9999999999', verificationProofs: { phone: proof.nonce } },
        }, { db, now: NOW }),
        (err) => err.code === 'permission-denied'
      );
    }
  });

  test('updates phone identifiers and consumes the proof', async () => {
    const db = makeDb(baseDocs());
    const auth = makeAuth();
    const proof = await addProof(db, { identifierType: 'phone', identifier: '9999999999' });
    const result = await updateUserIdentifiers({
      auth: { uid: 'user-1' },
      data: { newPhone: '9999999999', verificationProofs: { phone: proof.nonce } },
    }, { db, auth, now: NOW });

    assert.deepEqual(result, { success: true });
    assert.equal(db.docs.get('users/user-1').phone, '9999999999');
    assert.equal(db.docs.get('auth_users/9999999999').uid, 'user-1');
    assert.equal(db.docs.has('auth_users/9876543210'), false);
    assert.equal(db.docs.get(`identifier_change_proofs/${proof.nonce}`).consumed, true);
    assert.equal(auth.updates[0].data.email, '919999999999@bls.surveyvault.app');
  });

  test('updates email identifiers with an email proof', async () => {
    const db = makeDb(baseDocs());
    const proof = await addProof(db, { identifierType: 'email', identifier: 'new@example.com' });
    const result = await updateUserIdentifiers({
      auth: { uid: 'user-1' },
      data: { newEmail: 'NEW@EXAMPLE.COM', verificationProofs: { email: proof.nonce } },
    }, { db, auth: makeAuth(), now: NOW });

    assert.deepEqual(result, { success: true });
    assert.equal(db.docs.get('users/user-1').email, 'new@example.com');
    assert.equal(db.docs.get('auth_users/9876543210').email, 'new@example.com');
    assert.equal(db.docs.get(`identifier_change_proofs/${proof.nonce}`).consumed, true);
  });

  test('requires a separate proof for each changed identifier', async () => {
    const db = makeDb(baseDocs());
    const phoneProof = await addProof(db, { identifierType: 'phone', identifier: '9999999999' });
    await assert.rejects(
      updateUserIdentifiers({
        auth: { uid: 'user-1' },
        data: {
          newPhone: '9999999999',
          newEmail: 'new@example.com',
          verificationProofs: { phone: phoneProof.nonce },
        },
      }, { db, auth: makeAuth(), now: NOW }),
      (err) => err.code === 'permission-denied'
    );
  });

  test('rejects identifiers owned by another account', async () => {
    const db = makeDb({
      ...baseDocs(),
      'auth_users/9999999999': { uid: 'other-user', phone: '+9999999999', email: 'other@example.com' },
    });
    const proof = await addProof(db, { identifierType: 'phone', identifier: '9999999999' });
    await assert.rejects(
      updateUserIdentifiers({
        auth: { uid: 'user-1' },
        data: { newPhone: '9999999999', verificationProofs: { phone: proof.nonce } },
      }, { db, auth: makeAuth(), now: NOW }),
      (err) => err.code === 'failed-precondition'
    );
  });

  test('rejects phone changes when the synthetic Auth email belongs to another uid', async () => {
    const db = makeDb(baseDocs());
    const auth = makeAuth();
    auth.getUserByEmail = async () => ({ uid: 'other-user' });
    const proof = await addProof(db, { identifierType: 'phone', identifier: '9999999999' });

    await assert.rejects(
      updateUserIdentifiers({
        auth: { uid: 'user-1' },
        data: { newPhone: '9999999999', verificationProofs: { phone: proof.nonce } },
      }, { db, auth, now: NOW }),
      (err) => err.code === 'failed-precondition'
    );
    assert.deepEqual(auth.updates, []);
    assert.equal(db.docs.get('users/user-1').phone, '9876543210');
  });

  test('rejects rapid repeated phone proof issuance', async () => {
    const db = makeDb();
    const request = {
      auth: { uid: 'user-1', token: { firebase: { identities: { phone: ['+919876543210'] } } } },
      data: { identifierType: 'phone', identifier: '9876543210' },
    };
    await issueIdentifierChangeProof(request, { db, now: NOW });
    await assert.rejects(
      issueIdentifierChangeProof(request, { db, now: NOW }),
      (err) => err.code === 'resource-exhausted'
    );
    assert.equal(Array.from(db.docs.keys()).filter((key) => key.startsWith('identifier_change_proofs/')).length, 1);
  });

  test('limits phone proof issuance within the rate window', async () => {
    const db = makeDb();
    const request = {
      auth: { uid: 'user-1', token: { firebase: { identities: { phone: ['+919876543210'] } } } },
      data: { identifierType: 'phone', identifier: '9876543210' },
    };
    for (let i = 0; i < 5; i += 1) {
      await issueIdentifierChangeProof(request, { db, now: new Date(NOW.getTime() + i * 61000) });
    }
    await assert.rejects(
      issueIdentifierChangeProof(request, { db, now: new Date(NOW.getTime() + 5 * 61000) }),
      (err) => err.code === 'resource-exhausted'
    );
    assert.equal(Array.from(db.docs.keys()).filter((key) => key.startsWith('identifier_change_proofs/')).length, 5);
  });
});
