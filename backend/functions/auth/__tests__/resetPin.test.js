'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { _handler: resetUserPIN, _phoneToEmail } = require('../resetPin');

const PHONE = '9876543210';
const SYNTHETIC_EMAIL = '919876543210@bls.surveyvault.app';

function makeDb(overrides = {}) {
  const docs = new Map(Object.entries(overrides).map(([path, data]) => [path, { ...data }]));

  function makeRef(path) {
    return {
      path,
      get: async () => ({
        exists: docs.has(path),
        data: () => docs.get(path),
      }),
      update: async (data) => {
        docs.set(path, { ...(docs.get(path) || {}), ...data });
      },
      set: async (data, options) => {
        docs.set(path, options?.merge ? { ...(docs.get(path) || {}), ...data } : { ...data });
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
  };
}

function makeAuth({ failEmailExists = false } = {}) {
  const calls = { updates: [], creates: [] };
  return {
    calls,
    getUserByEmail: async () => ({ uid: 'other-user' }),
    updateUser: async (uid, data) => {
      if (failEmailExists && data.email === SYNTHETIC_EMAIL) {
        const error = new Error('email already exists');
        error.code = 'auth/email-already-exists';
        throw error;
      }
      calls.updates.push({ uid, data });
    },
    createUser: async (data) => {
      calls.creates.push(data);
    },
  };
}

function contextFor(uid = 'user-1') {
  return {
    auth: {
      uid,
      token: { email: SYNTHETIC_EMAIL },
    },
  };
}

function baseAuthUsers() {
  return {
    [`auth_users/${PHONE}`]: {
      uid: 'user-1',
      phone: PHONE,
      email: SYNTHETIC_EMAIL,
      has_pin: true,
    },
  };
}

describe('resetUserPIN account integrity', () => {
  test('derives the expected synthetic email', () => {
    assert.equal(_phoneToEmail(PHONE), SYNTHETIC_EMAIL);
  });

  test('updates only the authenticated user account', async () => {
    const db = makeDb(baseAuthUsers());
    const auth = makeAuth();
    const result = await resetUserPIN(
      { phone: PHONE, newPinHash: 'new-hash' },
      contextFor(),
      { db, auth }
    );

    assert.deepEqual(result, { success: true });
    assert.deepEqual(auth.calls.updates.map((call) => call.uid), ['user-1']);
    assert.deepEqual(auth.calls.creates, []);
    assert.equal(db.docs.get(`auth_users/${PHONE}`).has_pin, true);
    assert.equal(db.docs.get('users/user-1/private/credentials').pin_hash, 'new-hash');
  });

  test('does not update another uid when the synthetic email belongs to a different account', async () => {
    const db = makeDb(baseAuthUsers());
    const auth = makeAuth({ failEmailExists: true });

    await assert.rejects(
      resetUserPIN(
        { phone: PHONE, newPinHash: 'new-hash' },
        contextFor(),
        { db, auth }
      ),
      (err) => err.code === 'failed-precondition'
        && err.message.includes('different account')
    );

    assert.deepEqual(auth.calls.updates, []);
    assert.deepEqual(auth.calls.creates, []);
    assert.equal(db.docs.get(`auth_users/${PHONE}`).has_pin, true);
  });
});
