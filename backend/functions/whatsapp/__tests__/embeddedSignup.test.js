'use strict';
/**
 * Unit tests for WhatsApp Coexistence Embedded Signup code exchange.
 * Run with: node --test whatsapp/__tests__/embeddedSignup.test.js
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const { _handler } = require('../waEmbeddedSignup');

function makeDb({ role = 'admin', settingsWrites = [] } = {}) {
  return {
    collection: (name) => ({
      doc: (id) => ({
        get: async () => {
          if (name === 'users' && id === 'admin-uid') {
            return { exists: Boolean(role), id, data: () => ({ role }) };
          }
          return { exists: false, data: () => ({}) };
        },
        set: async (data, options) => {
          if (name === 'settings' && id === 'whatsapp') settingsWrites.push({ data, options });
        },
      }),
    }),
  };
}

function successfulHttpClient({ phoneResponse, tokenResponse } = {}) {
  const calls = [];
  return {
    calls,
    get: async (url, config) => {
      calls.push({ method: 'get', url, config });
      if (url.includes('oauth/access_token')) {
        return { data: tokenResponse || { access_token: 'short-lived-token' } };
      }
      if (url.includes('/phone_numbers')) {
        return {
          data: {
            data: phoneResponse || [
              { id: 'phone-1', display_phone_number: '+91 98765 43210' },
            ],
          },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    },
    post: async (url, body, config) => {
      calls.push({ method: 'post', url, body, config });
      return { data: { success: true } };
    },
  };
}

const ENV = {
  WHATSAPP_APP_ID: 'app-id',
  WHATSAPP_APP_SECRET: 'app-secret',
};

const REQUEST = {
  auth: { uid: 'admin-uid' },
  data: {
    code: 'auth-code',
    sessionInfo: {
      wabaId: 'waba-1',
      phoneNumberId: 'phone-1',
      businessId: 'business-1',
    },
  },
};

describe('Embedded Signup — validation', () => {
  test('requires authentication', async () => {
    await assert.rejects(
      () => _handler({ auth: null, data: REQUEST.data }, { db: makeDb(), env: ENV }),
      (error) => error.code === 'unauthenticated',
    );
  });

  test('requires the admin role', async () => {
    await assert.rejects(
      () => _handler(REQUEST, { db: makeDb({ role: 'client' }), env: ENV }),
      (error) => error.code === 'permission-denied',
    );
  });

  test('requires an Embedded Signup code', async () => {
    await assert.rejects(
      () => _handler({ ...REQUEST, data: { sessionInfo: REQUEST.data.sessionInfo } }, {
        db: makeDb(),
        env: ENV,
      }),
      (error) => error.code === 'invalid-argument',
    );
  });

  test('requires a WABA id', async () => {
    await assert.rejects(
      () => _handler({ ...REQUEST, data: { code: 'auth-code' } }, { db: makeDb(), env: ENV }),
      (error) => error.code === 'invalid-argument' && /What[sS]App Business Account/.test(error.message),
    );
  });

  test('requires app credentials', async () => {
    await assert.rejects(
      () => _handler(REQUEST, { db: makeDb(), env: {} }),
      (error) => error.code === 'failed-precondition',
    );
  });
});

describe('Embedded Signup — successful coexistence link', () => {
  test('exchanges the code, subscribes the app and stores only non-secret IDs', async () => {
    const settingsWrites = [];
    const httpClient = successfulHttpClient();

    const result = await _handler(REQUEST, {
      db: makeDb({ settingsWrites }),
      env: ENV,
      httpClient,
    });

    assert.equal(result.success, true);
    assert.equal(result.wabaId, 'waba-1');
    assert.equal(result.phoneNumberId, 'phone-1');
    assert.equal(result.phoneDisplayNumber, '+91 98765 43210');
    assert.equal(result.businessId, 'business-1');
    assert.equal(result.coexistence, true);
    assert.equal(result.tokenStored, false);

    assert.equal(settingsWrites.length, 1);
    const { data, options } = settingsWrites[0];
    assert.equal(data.wabaId, 'waba-1');
    assert.equal(data.phoneNumberId, 'phone-1');
    assert.equal(data.coexistence, true);
    assert.equal(options.merge, true);
    assert.ok(!JSON.stringify(data).includes('short-lived-token'));
    assert.ok(!('accessToken' in data));

    const oauthCall = httpClient.calls.find((call) => call.url.includes('oauth/access_token'));
    assert.equal(oauthCall.config.params.client_id, 'app-id');
    assert.equal(oauthCall.config.params.client_secret, 'app-secret');
    assert.ok(httpClient.calls.some((call) => call.url.includes('/waba-1/subscribed_apps')));
  });

  test('selects the requested phone number from the WABA', async () => {
    const httpClient = successfulHttpClient({
      phoneResponse: [
        { id: 'phone-1', display_phone_number: '+91 11111 11111' },
        { id: 'phone-2', display_phone_number: '+91 22222 22222' },
      ],
    });

    const result = await _handler({
      ...REQUEST,
      data: { ...REQUEST.data, sessionInfo: { ...REQUEST.data.sessionInfo, phoneNumberId: 'phone-2' } },
    }, { db: makeDb(), env: ENV, httpClient });

    assert.equal(result.phoneNumberId, 'phone-2');
    assert.equal(result.phoneDisplayNumber, '+91 22222 22222');
  });
});

describe('Embedded Signup — failures', () => {
  test('rejects when the code exchange fails', async () => {
    const httpClient = {
      get: async () => { throw new Error('bad code'); },
      post: async () => ({ data: {} }),
    };
    await assert.rejects(
      () => _handler(REQUEST, { db: makeDb(), env: ENV, httpClient }),
      (error) => error.code === 'permission-denied',
    );
  });

  test('rejects when the app subscription fails', async () => {
    const httpClient = {
      get: async () => ({ data: { access_token: 'token' } }),
      post: async () => { throw new Error('subscription failed'); },
    };
    await assert.rejects(
      () => _handler(REQUEST, { db: makeDb(), env: ENV, httpClient }),
      (error) => error.code === 'failed-precondition',
    );
  });

  test('rejects when the WABA has no phone number', async () => {
    const httpClient = successfulHttpClient({ phoneResponse: [] });
    await assert.rejects(
      () => _handler(REQUEST, { db: makeDb(), env: ENV, httpClient }),
      (error) => error.code === 'failed-precondition',
    );
  });
});
