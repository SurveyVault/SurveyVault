'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  _requestHandler,
  _verifyHandler,
  _generateOtp,
  _rateKey,
  _constants,
} = require('../emailOtp');

const START = new Date('2026-01-01T00:00:00.000Z');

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
      where: () => ({ get: async () => ({ empty: true, docs: [] }) }),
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

function depsFor(db, now, sent) {
  return {
    db,
    now,
    sendEmail: async (email, subject, body, kind) => {
      sent.push({ email, subject, body, kind });
      return true;
    },
  };
}

describe('email OTP hardening', () => {
  test('generates six-digit numeric codes with cryptographic randomness', () => {
    const codes = new Set(Array.from({ length: 250 }, () => _generateOtp()));
    assert.ok(codes.size > 200);
    for (const code of codes) assert.match(code, /^\d{6}$/);
  });

  test('issues identifier proof metadata only when requested', async () => {
    const db = makeDb();
    const sent = [];
    await _requestHandler(
      { identifier: 'new@example.com', identifierType: 'email', issueIdentifierProof: true },
      { auth: { uid: 'user-1' } },
      depsFor(db, START, sent)
    );

    const otp = db.docs.get('email_otps/new@example.com');
    assert.equal(otp.proofUid, 'user-1');
    assert.equal(otp.proofIdentifier, 'new@example.com');
    assert.equal(sent[0].email, 'new@example.com');
    assert.equal(sent[0].kind, 'otp');
  });

  test('rejects rapid repeat requests', async () => {
    const db = makeDb();
    const deps = depsFor(db, START, []);
    await _requestHandler({ identifier: 'same@example.com' }, {}, deps);
    await assert.rejects(
      _requestHandler({ identifier: 'same@example.com' }, {}, deps),
      (err) => err.code === 'resource-exhausted'
    );
  });

  test('limits requests within the rate window even when destination varies by account bypass', async () => {
    const db = makeDb();
    const deps = depsFor(db, START, []);
    for (let i = 0; i < _constants.RATE_MAX_REQUESTS; i += 1) {
      await _requestHandler(
        { identifier: 'limited@example.com' },
        {},
        { ...deps, now: new Date(START.getTime() + i * 61000) }
      );
    }
    await assert.rejects(
      _requestHandler(
        { identifier: 'limited@example.com' },
        {},
        { ...deps, now: new Date(START.getTime() + 5 * 61000) }
      ),
      (err) => err.code === 'resource-exhausted'
    );
  });

  test('verification returns a proof and does not mint a sign-in token', async () => {
    const db = makeDb({
      'email_otps/new@example.com': {
        code: '123456',
        expiresAt: { toMillis: () => START.getTime() + 60000 },
        attempts: 0,
        proofUid: 'user-1',
        proofIdentifier: 'new@example.com',
        proofIdentifierType: 'email',
        proofOperation: 'updateUserIdentifiers',
      },
    });
    const result = await _verifyHandler(
      { email: 'new@example.com', code: '123456', identifierType: 'email', issueIdentifierProof: true },
      { auth: { uid: 'user-1' } },
      { db, now: START }
    );

    assert.equal(result.success, true);
    assert.equal(result.token, undefined);
    assert.equal(result.identifierProof.length, 43);
    const proof = db.docs.get(`identifier_change_proofs/${result.identifierProof}`);
    assert.equal(proof.uid, 'user-1');
    assert.equal(proof.identifier, 'new@example.com');
    assert.equal(db.docs.has('email_otps/new@example.com'), false);
  });

  test('proof verification fails when signed in as another user', async () => {
    const db = makeDb({
      'email_otps/new@example.com': {
        code: '123456',
        expiresAt: { toMillis: () => START.getTime() + 60000 },
        attempts: 0,
        proofUid: 'user-1',
        proofIdentifier: 'new@example.com',
      },
    });
    await assert.rejects(
      _verifyHandler(
        { email: 'new@example.com', code: '123456', identifierType: 'email', issueIdentifierProof: true },
        { auth: { uid: 'attacker' } },
        { db, now: START }
      ),
      (err) => err.code === 'permission-denied'
    );
  });

  test('proof verification fails for mismatched destination', async () => {
    const db = makeDb({
      'email_otps/new@example.com': {
        code: '123456',
        expiresAt: { toMillis: () => START.getTime() + 60000 },
        attempts: 0,
        proofUid: 'user-1',
        proofIdentifier: 'other@example.com',
      },
    });
    await assert.rejects(
      _verifyHandler(
        { email: 'new@example.com', code: '123456', identifierType: 'email', issueIdentifierProof: true },
        { auth: { uid: 'user-1' } },
        { db, now: START }
      ),
      (err) => err.code === 'permission-denied'
    );
  });

  test('wrong codes are limited', async () => {
    const db = makeDb({
      'email_otps/new@example.com': {
        code: '123456',
        expiresAt: { toMillis: () => START.getTime() + 60000 },
        attempts: 0,
      },
    });
    for (let i = 0; i < _constants.MAX_ATTEMPTS; i += 1) {
      await assert.rejects(
        _verifyHandler(
          { email: 'new@example.com', code: '000000' },
          {},
          { db, now: START }
        ),
        (err) => err.code === 'invalid-argument'
      );
    }
    await assert.rejects(
      _verifyHandler(
        { email: 'new@example.com', code: '123456' },
        {},
        { db, now: START }
      ),
      (err) => err.code === 'resource-exhausted'
    );
  });

  test('expired codes are deleted', async () => {
    const db = makeDb({
      'email_otps/old@example.com': {
        code: '123456',
        expiresAt: { toMillis: () => START.getTime() - 1 },
        attempts: 0,
      },
    });
    await assert.rejects(
      _verifyHandler(
        { email: 'old@example.com', code: '123456' },
        {},
        { db, now: START }
      ),
      (err) => err.code === 'failed-precondition'
    );
    assert.equal(db.docs.has('email_otps/old@example.com'), false);
  });

  test('rejects caller-controlled identifierType values without consuming a rate bucket', async () => {
    const db = makeDb();
    await assert.rejects(
      _requestHandler(
        { identifier: 'badtype@example.com', identifierType: 'anything' },
        {},
        depsFor(db, START, [])
      ),
      (err) => err.code === 'invalid-argument'
    );
    assert.equal(db.docs.has(`otp_rate_limits/${_rateKey('badtype@example.com')}`), false);
  });

  test('identifierType cannot create separate OTP rate buckets', async () => {
    const db = makeDb();
    const sent = [];
    const types = [undefined, 'login', 'email', 'login', 'email'];
    for (let i = 0; i < types.length; i += 1) {
      await _requestHandler(
        { identifier: 'bucket@example.com', identifierType: types[i] },
        {},
        depsFor(db, new Date(START.getTime() + i * 61000), sent)
      );
    }
    assert.equal(sent.length, _constants.RATE_MAX_REQUESTS);
    await assert.rejects(
      _requestHandler(
        { identifier: 'bucket@example.com', identifierType: 'login' },
        {},
        depsFor(db, new Date(START.getTime() + 5 * 61000), sent)
      ),
      (err) => err.code === 'resource-exhausted'
    );
  });

  test('proof and standard OTP requests share one rate bucket', async () => {
    const db = makeDb();
    const sent = [];
    for (let i = 0; i < _constants.RATE_MAX_REQUESTS; i += 1) {
      const proofRequest = i % 2 === 1;
      await _requestHandler(
        {
          identifier: 'shared@example.com',
          ...(proofRequest ? { identifierType: 'email', issueIdentifierProof: true } : {}),
        },
        proofRequest ? { auth: { uid: 'user-1' } } : {},
        depsFor(db, new Date(START.getTime() + i * 61000), sent)
      );
    }
    await assert.rejects(
      _requestHandler(
        {
          identifier: 'shared@example.com',
          identifierType: 'email',
          issueIdentifierProof: true,
        },
        { auth: { uid: 'user-1' } },
        depsFor(db, new Date(START.getTime() + 5 * 61000), sent)
      ),
      (err) => err.code === 'resource-exhausted'
    );
    assert.equal(sent.length, _constants.RATE_MAX_REQUESTS);
  });

  test('proof binding failures consume an OTP attempt', async () => {
    const db = makeDb({
      'email_otps/new@example.com': {
        code: '123456',
        expiresAt: { toMillis: () => START.getTime() + 60000 },
        attempts: 0,
        purpose: 'identifier_proof',
        proofUid: 'user-1',
        proofIdentifier: 'new@example.com',
        proofIdentifierType: 'email',
        proofOperation: 'updateUserIdentifiers',
      },
    });
    await assert.rejects(
      _verifyHandler(
        { email: 'new@example.com', code: '123456', identifierType: 'email', issueIdentifierProof: true },
        { auth: { uid: 'attacker' } },
        { db, now: START }
      ),
      (err) => err.code === 'permission-denied'
    );
    assert.equal(db.docs.get('email_otps/new@example.com').attempts, 1);
  });

  test('a proof OTP cannot be used for sign-in', async () => {
    const db = makeDb({
      'email_otps/new@example.com': {
        code: '123456',
        expiresAt: { toMillis: () => START.getTime() + 60000 },
        attempts: 0,
        purpose: 'identifier_proof',
        proofUid: 'user-1',
        proofIdentifier: 'new@example.com',
        proofIdentifierType: 'email',
        proofOperation: 'updateUserIdentifiers',
      },
    });
    await assert.rejects(
      _verifyHandler(
        { email: 'new@example.com', code: '123456' },
        {},
        { db, now: START }
      ),
      (err) => err.code === 'failed-precondition'
    );
    assert.equal(db.docs.get('email_otps/new@example.com').attempts, 1);
  });

  test('concurrent wrong codes cannot bypass the attempt limit', async () => {
    const db = makeDb({
      'email_otps/new@example.com': {
        code: '123456',
        expiresAt: { toMillis: () => START.getTime() + 60000 },
        attempts: 0,
      },
    });
    await Promise.all(Array.from({ length: _constants.MAX_ATTEMPTS }, () => assert.rejects(
      _verifyHandler(
        { email: 'new@example.com', code: '000000' },
        {},
        { db, now: START }
      ),
      (err) => err.code === 'invalid-argument'
    )));
    assert.equal(db.docs.get('email_otps/new@example.com').attempts, _constants.MAX_ATTEMPTS);
    await assert.rejects(
      _verifyHandler(
        { email: 'new@example.com', code: '123456' },
        {},
        { db, now: START }
      ),
      (err) => err.code === 'resource-exhausted'
    );
  });
});
