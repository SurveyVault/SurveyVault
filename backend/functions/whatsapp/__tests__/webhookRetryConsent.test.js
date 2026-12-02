'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const admin = require('firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'test-project' });

const { _createWebhookHandler } = require('../webhook');

const APP_SECRET = 'test-app-secret';
const VERIFY_TOKEN = 'test-verify-token';

function makeRes() {
  return {
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return { send: () => {} };
    },
    sendStatus(code) {
      this.statusCode = code;
    },
  };
}

function makeDb(initialUsers = []) {
  const state = {
    users: new Map(initialUsers.map((user) => [user.id, { ...user }])),
    events: new Map(),
    consentEvents: [],
    sendLogs: [],
  };

  function makeDocRef(collectionName, id) {
    return {
      get: async () => {
        if (collectionName === 'settings' && id === 'whatsapp') {
          return { exists: true, data: () => ({ mockMode: false }) };
        }
        if (collectionName === 'whatsapp_webhook_events') {
          return { exists: state.events.has(id), data: () => state.events.get(id) || {} };
        }
        return { exists: false, data: () => ({}) };
      },
      create: async (data) => {
        if (collectionName === 'whatsapp_webhook_events') {
          if (state.events.has(id)) {
            const error = new Error('ALREADY_EXISTS');
            error.code = 6;
            throw error;
          }
          state.events.set(id, { ...data });
        }
      },
      set: async (data) => {
        if (collectionName === 'whatsapp_webhook_events') {
          state.events.set(id, { ...(state.events.get(id) || {}), ...data });
        }
      },
      delete: async () => {
        if (collectionName === 'whatsapp_webhook_events') state.events.delete(id);
      },
    };
  }

  const collection = (name) => ({
    doc: (id) => makeDocRef(name, id),
    where: (field, op, value) => ({
      get: async () => {
        const docs = [...state.users.values()]
          .filter((user) => user[field] === value)
          .map((user) => ({ id: user.id, data: () => user }));
        return { empty: docs.length === 0, docs };
      },
    }),
    add: async (data) => {
      if (name === 'whatsapp_consent_events') state.consentEvents.push(data);
      if (name === 'whatsapp_send_log') state.sendLogs.push(data);
      return { id: 'generated-id' };
    },
  });

  return { db: { collection }, state };
}

function makeRequest(body) {
  const rawBody = JSON.stringify(body);
  const signature = `sha256=${crypto.createHmac('sha256', APP_SECRET).update(rawBody).digest('hex')}`;
  return {
    method: 'POST',
    body,
    rawBody,
    headers: { 'x-hub-signature-256': signature },
  };
}

function makeBody(text, messageId) {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      changes: [{
        value: {
          messages: [{ id: messageId, from: '9876543210', type: 'text', text: { body: text } }],
        },
      }],
    }],
  };
}

const liveEnv = {
  WHATSAPP_VERIFY_TOKEN: VERIFY_TOKEN,
  WHATSAPP_APP_SECRET: APP_SECRET,
  WHATSAPP_API_TOKEN: 'test-token',
  WHATSAPP_PHONE_NUMBER_ID: 'test-phone-id',
};

function eventStatuses(state) {
  return [...state.events.values()].map((event) => event.status);
}

describe('webhook reply lifecycle', () => {
  test('skips AI reply when consent resolver denies the sender', async () => {
    const { db, state } = makeDb([{ id: 'user-1', phone: '9876543210', whatsapp_consent: false }]);
    const calls = [];
    const handler = _createWebhookHandler({
      db,
      env: liveEnv,
      httpClient: { post: async () => { calls.push('post'); return { data: {} }; } },
    });
    const res = makeRes();

    await handler(makeRequest(makeBody('hello', 'msg-consent')), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(eventStatuses(state), ['skipped']);
    assert.equal([...state.events.values()][0].reason, 'no_consent');
    assert.deepEqual(calls, []);
  });

  test('marks failed reply retries as failed and returns 500', async () => {
    const { db, state } = makeDb([{ id: 'user-1', phone: '9876543210', whatsapp_consent: true }]);
    const handler = _createWebhookHandler({
      db,
      env: liveEnv,
      httpClient: { post: async () => { throw new Error('network down'); } },
    });
    const res = makeRes();

    await handler(makeRequest(makeBody('STOP', 'msg-fail')), res);

    assert.equal(res.statusCode, 500);
    assert.deepEqual(eventStatuses(state), ['failed']);
  });

  test('failed event is reclaimed instead of being ignored on retry', async () => {
    const { db, state } = makeDb([{ id: 'user-1', phone: '9876543210', whatsapp_consent: true }]);
    const failingHandler = _createWebhookHandler({
      db,
      env: liveEnv,
      httpClient: { post: async () => { throw new Error('network down'); } },
    });
    await failingHandler(makeRequest(makeBody('STOP', 'msg-retry')), makeRes());
    assert.deepEqual(eventStatuses(state), ['failed']);

    const posts = [];
    const retryHandler = _createWebhookHandler({
      db,
      env: liveEnv,
      httpClient: {
        post: async (url, payload) => {
          posts.push({ url, payload });
          return { data: { messages: [{ id: 'message-id' }] } };
        },
      },
    });
    const res = makeRes();
    await retryHandler(makeRequest(makeBody('STOP', 'msg-retry')), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(eventStatuses(state), ['processed']);
    assert.equal([...state.events.values()][0].retryCount, 1);
    assert.equal(posts.length, 1);
    assert.equal(state.sendLogs.length, 1);
  });

  test('successful handled reply marks event processed', async () => {
    const { db, state } = makeDb([{ id: 'user-1', phone: '9876543210', whatsapp_consent: true }]);
    const handler = _createWebhookHandler({
      db,
      env: liveEnv,
      httpClient: { post: async () => ({ data: { messages: [{ id: 'message-id' }] } }) },
    });
    const res = makeRes();

    await handler(makeRequest(makeBody('STOP', 'msg-success')), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(eventStatuses(state), ['processed']);
    assert.equal([...state.events.values()][0].action, 'opt_out');
  });
});
