'use strict';
/**
 * Unit tests for sendWhatsAppMessage Cloud Function.
 * Run with: node --test whatsapp/__tests__/sendWhatsAppMessage.test.js
 *
 * Uses Node 20's built-in test runner (node:test) — no extra dependencies.
 * firebase-admin is initialised in offline mode so FieldValue.serverTimestamp()
 * is available without a live connection.
 */
const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

// Initialise firebase-admin in offline mode before loading the function module.
const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const { _handler, _assertAdminRole } = require('../sendWhatsAppMessage');

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Build a minimal Firestore stub.
 *
 * mockMode:
 *   undefined (default) → settings doc missing → isMockMode returns true (safe default)
 *   false               → settings doc present with mockMode:false → live mode
 *   true                → settings doc present with mockMode:true  → mock mode
 */
function makeDb({ role, idempotencyRecord, mockMode, recipient, windowOpen = true } = {}) {
  const userDoc = {
    exists: role !== undefined,
    data: () => ({ role }),
  };
  const recipientUser = recipient || {
    role: 'client',
    name: 'Recipient',
    phone: '9876543210',
    whatsapp_consent: true,
    whatsapp_opted_out: false,
  };
  const idempDoc = {
    exists: idempotencyRecord !== undefined,
    data: () => idempotencyRecord,
  };
  // settings/whatsapp document
  const settingsDoc = {
    exists: mockMode !== undefined,
    data: () => ({ mockMode }),
  };
  const recipientSnap = {
    empty: false,
    size: 1,
    docs: [{ id: 'recipient-id', data: () => recipientUser }],
  };

  const db = {
    collection: (name) => ({
      doc: (id) => {
        if (name === 'settings' && id === 'whatsapp') {
          return { get: async () => settingsDoc, set: async () => {} };
        }
        if (name === 'whatsapp_idempotency') {
          return { get: async () => idempDoc, set: async () => {} };
        }
        if (name === 'whatsapp_conversations') {
          return {
            get: async () => (windowOpen
              ? { exists: true, data: () => ({ lastInboundAt: new Date() }) }
              : { exists: false, data: () => ({}) }),
            set: async () => {},
          };
        }
        if (name === 'wa_templates') {
          return { get: async () => ({ exists: false, data: () => ({}) }) };
        }
        // users/{uid} caller document
        return { get: async () => userDoc, set: async () => {} };
      },
      where: (field) => ({
        get: async () => {
          if (name === 'users' && field === 'phone') return recipientSnap;
          return { empty: true, size: 0, docs: [] };
        },
        where: () => ({ get: async () => recipientSnap }),
      }),
      add: async () => ({ id: 'log-doc-id' }),
    }),
    // Minimal transaction stub: executes the callback with a proxy that delegates
    // get/set to the underlying doc refs, then applies queued writes.
    runTransaction: async (cb) => {
      const writes = [];
      const tx = {
        get: async (ref) => ref.get(),
        set: (ref, data, opts) => { writes.push(() => ref.set(data, opts)); },
      };
      const result = await cb(tx);
      for (const w of writes) await w();
      return result;
    },
  };
  return db;
}

/** Build an axios stub that resolves with the given response data. */
function makeHttpClient({ messageId = 'msg-123', shouldFail = false } = {}) {
  return {
    post: async () => {
      if (shouldFail) throw new Error('Network error');
      return { data: { messages: [{ id: messageId }] } };
    },
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('sendWhatsAppMessage — authentication & authorisation', () => {
  test('throws unauthenticated when auth is null', async () => {
    const request = { auth: null, data: { phone: '9876543210', message: 'hello' } };
    await assert.rejects(
      () => _handler(request, { db: makeDb({ role: 'admin' }) }),
      (err) => {
        assert.equal(err.code, 'unauthenticated', 'wrong error code');
        return true;
      },
    );
  });

  test('throws permission-denied when caller is a client', async () => {
    const request = {
      auth: { uid: 'client-uid' },
      data: { phone: '9876543210', message: 'hello' },
    };
    await assert.rejects(
      () => _handler(request, { db: makeDb({ role: 'client' }) }),
      (err) => {
        assert.equal(err.code, 'permission-denied', 'wrong error code');
        return true;
      },
    );
  });

  test('throws permission-denied when user document is missing', async () => {
    const request = {
      auth: { uid: 'ghost-uid' },
      data: { phone: '9876543210', message: 'hello' },
    };
    await assert.rejects(
      () => _handler(request, { db: makeDb() }),
      (err) => {
        assert.equal(err.code, 'permission-denied');
        return true;
      },
    );
  });

  test('throws permission-denied when caller is a subadmin', async () => {
    const request = {
      auth: { uid: 'sub-uid' },
      data: { phone: '9876543210', message: 'hello' },
    };
    await assert.rejects(
      () => _handler(request, { db: makeDb({ role: 'subadmin' }) }),
      (err) => {
        assert.equal(err.code, 'permission-denied');
        return true;
      },
    );
  });
});

describe('sendWhatsAppMessage — input validation', () => {
  const adminAuth = { uid: 'admin-uid' };

  test('throws invalid-argument when phone is missing', async () => {
    const request = { auth: adminAuth, data: { message: 'hello' } };
    await assert.rejects(
      () => _handler(request, { db: makeDb({ role: 'admin' }) }),
      (err) => {
        assert.equal(err.code, 'invalid-argument');
        return true;
      },
    );
  });

  test('throws invalid-argument when message is missing', async () => {
    const request = { auth: adminAuth, data: { phone: '9876543210' } };
    await assert.rejects(
      () => _handler(request, { db: makeDb({ role: 'admin' }) }),
      (err) => {
        assert.equal(err.code, 'invalid-argument');
        return true;
      },
    );
  });

  test('throws invalid-argument for a phone number that is too short', async () => {
    const request = { auth: adminAuth, data: { phone: '12345', message: 'hi' } };
    await assert.rejects(
      () => _handler(request, { db: makeDb({ role: 'admin' }) }),
      (err) => {
        assert.equal(err.code, 'invalid-argument');
        return true;
      },
    );
  });
});

describe('sendWhatsAppMessage — mock mode isolation', () => {
  const adminAuth = { uid: 'admin-uid' };
  const validData = { phone: '9876543210', message: 'Hello' };

  test('returns mock result and never calls the API when mock mode is on (default)', async () => {
    let apiCalled = false;
    const trackingClient = {
      post: async () => { apiCalled = true; return { data: { messages: [{ id: 'x' }] } }; },
    };
    // No mockMode specified → settings doc absent → isMockMode returns true
    const result = await _handler(
      { auth: adminAuth, data: validData },
      { db: makeDb({ role: 'admin' }), httpClient: trackingClient },
    );
    assert.equal(apiCalled, false, 'API must NOT be called in mock mode');
    assert.equal(result.success, true);
    assert.equal(result.mockMode, true);
    assert.equal(result.simulated, true);
  });

  test('returns mock result even when API credentials are set if mock mode is on', async () => {
    const savedToken   = process.env.WHATSAPP_API_TOKEN;
    const savedPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    process.env.WHATSAPP_API_TOKEN = 'real-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = 'real-phone-id';

    let apiCalled = false;
    const trackingClient = {
      post: async () => { apiCalled = true; return { data: { messages: [{ id: 'x' }] } }; },
    };

    try {
      // mockMode: true explicitly (credentials are set, mock mode still wins)
      const result = await _handler(
        { auth: adminAuth, data: validData },
        { db: makeDb({ role: 'admin', mockMode: true }), httpClient: trackingClient },
      );
      assert.equal(apiCalled, false, 'API must NOT be called even when credentials exist in mock mode');
      assert.equal(result.mockMode, true);
    } finally {
      if (savedToken !== undefined) process.env.WHATSAPP_API_TOKEN = savedToken;
      else delete process.env.WHATSAPP_API_TOKEN;
      if (savedPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = savedPhoneId;
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    }
  });

  test('proceeds to live send when mock mode is explicitly false', async () => {
    const savedToken   = process.env.WHATSAPP_API_TOKEN;
    const savedPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    process.env.WHATSAPP_API_TOKEN = 'test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = 'test-phone-id';

    let apiCalled = false;
    const trackingClient = {
      post: async () => { apiCalled = true; return { data: { messages: [{ id: 'live-id' }] } }; },
    };

    try {
      const result = await _handler(
        { auth: adminAuth, data: validData },
        { db: makeDb({ role: 'admin', mockMode: false }), httpClient: trackingClient },
      );
      assert.equal(apiCalled, true, 'API must be called in live mode');
      assert.equal(result.success, true);
      assert.equal(result.mockMode, undefined);
    } finally {
      if (savedToken !== undefined) process.env.WHATSAPP_API_TOKEN = savedToken;
      else delete process.env.WHATSAPP_API_TOKEN;
      if (savedPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = savedPhoneId;
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    }
  });
});

describe('sendWhatsAppMessage — credentials guard (live mode)', () => {
  const adminAuth = { uid: 'admin-uid' };
  const validData = { phone: '9876543210', message: 'Hello' };
  let savedToken;
  let savedPhoneId;

  beforeEach(() => {
    savedToken = process.env.WHATSAPP_API_TOKEN;
    savedPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_API_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  afterEach(() => {
    if (savedToken !== undefined) process.env.WHATSAPP_API_TOKEN = savedToken;
    if (savedPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = savedPhoneId;
  });

  test('throws failed-precondition when credentials are absent in live mode', async () => {
    await assert.rejects(
      // mockMode: false forces live mode even without credentials
      () => _handler({ auth: adminAuth, data: validData }, { db: makeDb({ role: 'admin', mockMode: false }) }),
      (err) => {
        assert.equal(err.code, 'failed-precondition');
        return true;
      },
    );
  });
});

describe('sendWhatsAppMessage — successful send (live mode)', () => {
  const adminAuth = { uid: 'admin-uid' };
  const validData = { phone: '9876543210', message: 'Hello from admin' };
  let savedToken;
  let savedPhoneId;

  beforeEach(() => {
    savedToken = process.env.WHATSAPP_API_TOKEN;
    savedPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    process.env.WHATSAPP_API_TOKEN = 'test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = 'test-phone-id';
  });

  afterEach(() => {
    if (savedToken !== undefined) process.env.WHATSAPP_API_TOKEN = savedToken;
    else delete process.env.WHATSAPP_API_TOKEN;
    if (savedPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = savedPhoneId;
    else delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  test('returns success and messageId on a valid admin send', async () => {
    const result = await _handler(
      { auth: adminAuth, data: validData },
      {
        db: makeDb({ role: 'admin', mockMode: false }),
        httpClient: makeHttpClient({ messageId: 'abc123' }),
      },
    );
    assert.equal(result.success, true);
    assert.equal(result.messageId, 'abc123');
  });

  test('prepends country code 91 when not already present', async () => {
    let capturedPayload;
    const capturingClient = {
      post: async (_url, body) => {
        capturedPayload = body;
        return { data: { messages: [{ id: 'id1' }] } };
      },
    };
    await _handler(
      { auth: adminAuth, data: { phone: '9876543210', message: 'hi' } },
      { db: makeDb({ role: 'admin', mockMode: false }), httpClient: capturingClient },
    );
    assert.equal(capturedPayload.to, '919876543210');
  });

  test('does not double-prepend country code when phone already starts with 91', async () => {
    let capturedPayload;
    const capturingClient = {
      post: async (_url, body) => {
        capturedPayload = body;
        return { data: { messages: [{ id: 'id2' }] } };
      },
    };
    await _handler(
      { auth: adminAuth, data: { phone: '919876543210', message: 'hi' } },
      { db: makeDb({ role: 'admin', mockMode: false }), httpClient: capturingClient },
    );
    assert.equal(capturedPayload.to, '919876543210');
  });

  test('throws internal when the WhatsApp API call fails', async () => {
    await assert.rejects(
      () =>
        _handler(
          { auth: adminAuth, data: validData },
          {
            db: makeDb({ role: 'admin', mockMode: false }),
            httpClient: makeHttpClient({ shouldFail: true }),
          },
        ),
      (err) => {
        assert.equal(err.code, 'internal');
        return true;
      },
    );
  });
});

describe('sendWhatsAppMessage — idempotency', () => {
  const adminAuth = { uid: 'admin-uid' };
  let savedToken;
  let savedPhoneId;

  beforeEach(() => {
    savedToken = process.env.WHATSAPP_API_TOKEN;
    savedPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    process.env.WHATSAPP_API_TOKEN = 'test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = 'test-phone-id';
  });

  afterEach(() => {
    if (savedToken !== undefined) process.env.WHATSAPP_API_TOKEN = savedToken;
    else delete process.env.WHATSAPP_API_TOKEN;
    if (savedPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = savedPhoneId;
    else delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  test('returns cached result without calling the API when idempotency key matches', async () => {
    const cachedResult = { success: true, messageId: 'cached-msg-id' };
    const idempRecord = {
      result: cachedResult,
      createdAt: { toMillis: () => Date.now() - 30_000 },
      callerUid: 'admin-uid',
      phone: '919876543210',
    };

    let apiCalled = false;
    const trackingClient = {
      post: async () => {
        apiCalled = true;
        return { data: { messages: [{ id: 'new-id' }] } };
      },
    };

    const result = await _handler(
      {
        auth: adminAuth,
        data: { phone: '9876543210', message: 'hello', idempotencyKey: 'key-abc' },
      },
      {
        db: makeDb({ role: 'admin', mockMode: false, idempotencyRecord: idempRecord }),
        httpClient: trackingClient,
      },
    );

    assert.equal(apiCalled, false, 'API should NOT have been called on a replay');
    assert.deepEqual(result, cachedResult);
  });

  test('calls the API when the idempotency record is older than 5 minutes', async () => {
    const staleRecord = {
      result: { success: true, messageId: 'old-id' },
      createdAt: { toMillis: () => Date.now() - 6 * 60 * 1000 },
      callerUid: 'admin-uid',
      phone: '919876543210',
    };

    let apiCalled = false;
    const trackingClient = {
      post: async () => {
        apiCalled = true;
        return { data: { messages: [{ id: 'fresh-id' }] } };
      },
    };

    const result = await _handler(
      {
        auth: adminAuth,
        data: { phone: '9876543210', message: 'hello', idempotencyKey: 'key-abc' },
      },
      {
        db: makeDb({ role: 'admin', mockMode: false, idempotencyRecord: staleRecord }),
        httpClient: trackingClient,
      },
    );

    assert.equal(apiCalled, true, 'API should have been called after the window expires');
    assert.equal(result.success, true);
  });

  test('concurrent claim: throws already-exists when key is live but result not yet stored', async () => {
    // Simulates the second concurrent caller: the doc was claimed by call A (has
    // claimed:true but no result field yet because A has not finished sending).
    const claimedRecord = {
      claimed: true,
      createdAt: { toMillis: () => Date.now() - 1_000 }, // 1 sec ago, no result
    };

    let apiCalled = false;
    const trackingClient = {
      post: async () => { apiCalled = true; return { data: { messages: [{ id: 'x' }] } }; },
    };

    await assert.rejects(
      () =>
        _handler(
          {
            auth: adminAuth,
            data: { phone: '9876543210', message: 'hi', idempotencyKey: 'key-concurrent' },
          },
          {
            db: makeDb({ role: 'admin', mockMode: false, idempotencyRecord: claimedRecord }),
            httpClient: trackingClient,
          },
        ),
      (err) => {
        assert.equal(apiCalled, false, 'API must not be called when a concurrent claim is in progress');
        assert.equal(err.code, 'already-exists');
        return true;
      },
    );
  });

  test('deduplicates mock-mode sends too — cached mock result is returned', async () => {
    const cachedMockResult = { success: true, simulated: true, mockMode: true };
    const idempRecord = {
      result: cachedMockResult,
      createdAt: { toMillis: () => Date.now() - 10_000 },
      callerUid: 'admin-uid',
      phone: '919876543210',
    };

    let apiCalled = false;
    const trackingClient = {
      post: async () => { apiCalled = true; return { data: { messages: [{ id: 'x' }] } }; },
    };

    const result = await _handler(
      {
        auth: adminAuth,
        data: { phone: '9876543210', message: 'hi', idempotencyKey: 'mock-key' },
      },
      {
        db: makeDb({ role: 'admin', idempotencyRecord: idempRecord }),
        httpClient: trackingClient,
      },
    );

    assert.equal(apiCalled, false);
    assert.deepEqual(result, cachedMockResult);
  });
});

describe('_assertAdminRole unit tests', () => {
  test('does not throw for an admin user', async () => {
    const auth = { uid: 'admin-uid' };
    const db = makeDb({ role: 'admin' });
    await assert.doesNotReject(() => _assertAdminRole(auth, db));
  });

  test('throws unauthenticated when auth is null', async () => {
    await assert.rejects(
      () => _assertAdminRole(null, makeDb()),
      (err) => err.code === 'unauthenticated',
    );
  });

  test('throws permission-denied for a client role', async () => {
    await assert.rejects(
      () => _assertAdminRole({ uid: 'x' }, makeDb({ role: 'client' })),
      (err) => err.code === 'permission-denied',
    );
  });
});
