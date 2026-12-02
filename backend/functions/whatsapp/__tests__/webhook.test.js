'use strict';
/**
 * Unit tests for whatsappWebhook Cloud Function.
 * Run with: node --test whatsapp/__tests__/webhook.test.js
 */
const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const {
  whatsappWebhook,
  _createWebhookHandler,
  _collectInboundMessages,
} = require('../webhook');

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Minimal mock for Express-style res object. */
function makeRes() {
  const res = {
    _statusCode: null,
    _body: null,
    status(code) {
      res._statusCode = code;
      return { send: (body) => { res._body = body; } };
    },
    sendStatus(code) {
      res._statusCode = code;
    },
  };
  return res;
}

/** Build a minimal GET verification request. */
function makeVerifyReq({ token, mode = 'subscribe', challenge = 'CHALLENGE_CODE' } = {}) {
  return {
    method: 'GET',
    query: {
      'hub.mode': mode,
      'hub.verify_token': token,
      'hub.challenge': challenge,
    },
    body: {},
    headers: {},
  };
}

function makeWebhookDb(initialUsers = []) {
  const state = {
    users: new Map(initialUsers.map((user) => [user.id, { ...user }])),
    events: new Set(),
    eventWrites: [],
    conversationWrites: [],
    consentEvents: [],
  };

  const collection = (name) => ({
    doc: (id) => {
      if (name === 'whatsapp_webhook_events') {
        return {
          create: async (data) => {
            if (state.events.has(id)) {
              const error = new Error('ALREADY_EXISTS');
              error.code = 6;
              throw error;
            }
            state.events.add(id);
            state.eventWrites.push({ id, action: 'create', data });
          },
          set: async (data) => {
            state.eventWrites.push({ id, action: 'set', data });
          },
          delete: async () => {
            state.events.delete(id);
            state.eventWrites.push({ id, action: 'delete' });
          },
        };
      }
      if (name === 'whatsapp_conversations') {
        return {
          set: async (data) => {
            state.conversationWrites.push({ id, data });
          },
        };
      }
      if (name === 'users') {
        return {
          get: async () => {
            const user = state.users.get(id);
            return { exists: Boolean(user), id, data: () => user || {} };
          },
          set: async (data) => {
            state.users.set(id, { ...(state.users.get(id) || {}), ...data });
          },
        };
      }
      return {
        set: async () => {},
        get: async () => ({ exists: false, data: () => ({}) }),
      };
    },
    where: (field, op, value) => ({
      get: async () => {
        const docs = [...state.users.values()]
          .filter((user) => user[field] === value)
          .map((user) => ({ id: user.id, data: () => user }));
        return { empty: docs.length === 0, size: docs.length, docs };
      },
    }),
    add: async (data) => {
      if (name === 'whatsapp_consent_events') state.consentEvents.push(data);
      return { id: 'generated-id' };
    },
  });

  return { db: { collection }, state };
}

const DEFAULT_POST_BODY = {
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          value: {
            messages: [
              {
                from: '919876543210',
                type: 'text',
                text: { body: 'Hello there' },
              },
            ],
          },
        },
      ],
    },
  ],
};

/**
 * Build a minimal POST webhook request.
 * When appSecret is provided, the X-Hub-Signature-256 header is computed
 * over rawBody using HMAC-SHA256 so the signature check passes.
 */
function makePostReq({ body, appSecret, tamperSignature } = {}) {
  const bodyObj = body !== undefined ? body : DEFAULT_POST_BODY;
  const rawBody = Buffer.from(JSON.stringify(bodyObj));

  let sigHeader;
  if (appSecret) {
    const hex = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
    sigHeader = tamperSignature ? 'sha256=badc0de000000000' : `sha256=${hex}`;
  }

  return {
    method: 'POST',
    query: {},
    body: bodyObj,
    rawBody,
    headers: appSecret ? { 'x-hub-signature-256': sigHeader } : {},
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('whatsappWebhook — GET verification', () => {
  let savedToken;

  beforeEach(() => {
    savedToken = process.env.WHATSAPP_VERIFY_TOKEN;
  });

  afterEach(() => {
    if (savedToken !== undefined) process.env.WHATSAPP_VERIFY_TOKEN = savedToken;
    else delete process.env.WHATSAPP_VERIFY_TOKEN;
  });

  test('returns 403 when WHATSAPP_VERIFY_TOKEN secret is not set (fail-closed)', async () => {
    delete process.env.WHATSAPP_VERIFY_TOKEN;
    const res = makeRes();
    await whatsappWebhook(makeVerifyReq({ token: 'any-token' }), res);
    assert.equal(res._statusCode, 403, 'Should fail closed when secret is missing');
  });

  test('returns 200 with challenge when token matches', async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = 'my-secret-token';
    const res = makeRes();
    await whatsappWebhook(makeVerifyReq({ token: 'my-secret-token', challenge: 'abc123' }), res);
    assert.equal(res._statusCode, 200);
    assert.equal(res._body, 'abc123');
  });

  test('returns 403 when token does not match', async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = 'my-secret-token';
    const res = makeRes();
    await whatsappWebhook(makeVerifyReq({ token: 'wrong-token' }), res);
    assert.equal(res._statusCode, 403);
  });

  test('returns 403 when hub.mode is not subscribe', async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = 'my-secret-token';
    const res = makeRes();
    await whatsappWebhook(makeVerifyReq({ token: 'my-secret-token', mode: 'unsubscribe' }), res);
    assert.equal(res._statusCode, 403);
  });

  test('the old hardcoded token BVS_SURVEY_123 is NOT accepted when env var is unset', async () => {
    delete process.env.WHATSAPP_VERIFY_TOKEN;
    const res = makeRes();
    await whatsappWebhook(makeVerifyReq({ token: 'BVS_SURVEY_123' }), res);
    assert.equal(res._statusCode, 403, 'Hardcoded fallback token must no longer be accepted');
  });
});

describe('whatsappWebhook — POST HMAC signature verification', () => {
  const APP_SECRET = 'test-app-secret';
  let fakeDb;
  let handler;
  let testEnv;

  beforeEach(() => {
    testEnv = {
      WHATSAPP_APP_SECRET: APP_SECRET,
      WHATSAPP_VERIFY_TOKEN: 'my-secret-token',
    };
    fakeDb = makeWebhookDb();
    handler = _createWebhookHandler({
      db: fakeDb.db,
      env: () => testEnv,
      httpClient: { post: async () => ({ data: { messages: [{ id: 'reply-id' }] } }) },
    });
  });

  test('returns 403 when WHATSAPP_APP_SECRET is not set', async () => {
    delete testEnv.WHATSAPP_APP_SECRET;
    const res = makeRes();
    await handler(makePostReq({ appSecret: APP_SECRET }), res);
    assert.equal(res._statusCode, 403, 'Must reject when App Secret env var is missing');
  });

  test('returns 401 when X-Hub-Signature-256 header is missing', async () => {
    const res = makeRes();
    await handler(makePostReq(), res);
    assert.equal(res._statusCode, 401, 'Must reject when signature header is missing');
  });

  test('returns 401 when signature does not match', async () => {
    const res = makeRes();
    await handler(makePostReq({ appSecret: APP_SECRET, tamperSignature: true }), res);
    assert.equal(res._statusCode, 401, 'Must reject when HMAC does not match');
  });

  test('returns 400 when rawBody is absent', async () => {
    const res = makeRes();
    const req = {
      method: 'POST',
      query: {},
      body: DEFAULT_POST_BODY,
      rawBody: undefined,
      headers: { 'x-hub-signature-256': 'sha256=anything' },
    };
    await handler(req, res);
    assert.equal(res._statusCode, 400, 'Must reject when rawBody is unavailable');
  });

  test('processes the request when signature is valid', async () => {
    const res = makeRes();
    await handler(makePostReq({ appSecret: APP_SECRET }), res);
    assert.equal(res._statusCode, 200);
    assert.equal(fakeDb.state.eventWrites.filter((write) => write.action === 'create').length, 1);
  });
});

describe('whatsappWebhook — POST handling (valid signature)', () => {
  const APP_SECRET = 'test-app-secret';
  let fakeDb;
  let handler;

  beforeEach(() => {
    fakeDb = makeWebhookDb();
    handler = _createWebhookHandler({
      db: fakeDb.db,
      env: () => ({
        WHATSAPP_APP_SECRET: APP_SECRET,
        WHATSAPP_VERIFY_TOKEN: 'my-secret-token',
      }),
      httpClient: { post: async () => ({ data: { messages: [{ id: 'reply-id' }] } }) },
    });
  });

  test('returns 404 when body.object is not whatsapp_business_account', async () => {
    const res = makeRes();
    await handler(
      makePostReq({ body: { object: 'instagram_business_account' }, appSecret: APP_SECRET }),
      res,
    );
    assert.equal(res._statusCode, 404);
  });

  test('returns 200 for a valid POST without calling Gemini', async () => {
    const res = makeRes();
    await handler(makePostReq({ appSecret: APP_SECRET }), res);
    assert.equal(res._statusCode, 200);
  });

  test('collects every text message from every entry and change', () => {
    const body = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            { value: { messages: [{ id: 'm1', type: 'text' }] } },
            { value: { messages: [{ id: 'm2', type: 'image' }, { id: 'm3', type: 'text' }] } },
          ],
        },
        {
          changes: [
            { value: { messages: [{ id: 'm4', type: 'text' }] } },
          ],
        },
      ],
    };

    assert.deepEqual(
      _collectInboundMessages(body).map((message) => message.id),
      ['m1', 'm3', 'm4'],
    );
  });

  test('processes all messages in a batched webhook payload', async () => {
    const body = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [{
            value: {
              messages: [
                { id: 'batch-1', from: '919876543210', type: 'text', text: { body: 'Hello' } },
                { id: 'batch-2', from: '919876543211', type: 'text', text: { body: 'Hi' } },
              ],
            },
          }],
        },
        {
          changes: [{
            value: {
              messages: [
                { id: 'batch-3', from: '919876543212', type: 'text', text: { body: 'Hey' } },
              ],
            },
          }],
        },
      ],
    };

    const res = makeRes();
    await handler(makePostReq({ body, appSecret: APP_SECRET }), res);

    assert.equal(res._statusCode, 200);
    assert.equal(fakeDb.state.eventWrites.filter((write) => write.action === 'create').length, 3);
    assert.deepEqual(
      fakeDb.state.eventWrites
        .filter((write) => write.action === 'create')
        .map((write) => write.id)
        .sort(),
      ['batch-1', 'batch-2', 'batch-3'].map((id) => {
        const crypto = require('crypto');
        return crypto.createHash('sha256').update(id).digest('hex').slice(0, 32);
      }).sort(),
    );
  });

  test('deduplicates repeated event ids within one batched payload', async () => {
    const message = {
      id: 'same-event',
      from: '919876543210',
      type: 'text',
      text: { body: 'Hello' },
    };
    const body = {
      object: 'whatsapp_business_account',
      entry: [{
        changes: [{
          value: { messages: [message, { ...message }] },
        }],
      }],
    };

    const res = makeRes();
    await handler(makePostReq({ body, appSecret: APP_SECRET }), res);

    assert.equal(res._statusCode, 200);
    assert.equal(fakeDb.state.eventWrites.filter((write) => write.action === 'create').length, 1);
  });
});
