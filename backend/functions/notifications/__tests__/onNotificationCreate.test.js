'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler, MULTICAST_CHUNK_SIZE, MAX_TOKENS, isTransientError } = require('../onNotificationCreate');

function snap(data) {
  return { data: () => data };
}

function context(notificationId = 'notif1') {
  return { params: { notificationId } };
}

function makeDeps({
  userExists = true,
  userData = {},
  responder = (tokens) => tokens.map(() => ({ success: true })),
  sendError = null,
} = {}) {
  const sent = [];
  const updates = [];
  const userRef = {
    get: async () => ({
      exists: userExists,
      data: () => ({ ...userData, uid: 'client1' }),
    }),
    update: async (value) => {
      updates.push(value);
    },
  };

  return {
    sent,
    updates,
    db: {
      collection(name) {
        assert.equal(name, 'users');
        return { doc: () => userRef };
      },
    },
    messaging: {
      sendEachForMulticast: async (message) => {
        sent.push(message);
        if (sendError) throw sendError;
        const responses = responder(message.tokens);
        return {
          successCount: responses.filter((entry) => entry.success).length,
          failureCount: responses.filter((entry) => !entry.success).length,
          responses,
        };
      },
    },
  };
}

describe('onNotificationCreate FCM hardening', () => {
  test('deduplicates tokens and sends a sanitized local payload', async () => {
    const deps = makeDeps({
      userData: {
        fcmTokens: ['token-a', 'token-b', 'token-a', '', 42],
        lastUsedToken: 'token-b',
      },
    });

    await _handler(snap({
      userId: 'client1',
      title: '  Hello  ',
      message: ' Body ',
      type: 'general',
      link: '/client/dashboard',
    }), context('notif42'), deps);

    assert.equal(deps.sent.length, 1);
    assert.deepEqual(deps.sent[0].tokens, ['token-a', 'token-b']);
    assert.equal(deps.sent[0].notification.title, 'Hello');
    assert.equal(deps.sent[0].notification.body, 'Body');
    assert.equal(deps.sent[0].data.notificationId, 'notif42');
    assert.equal(deps.sent[0].data.link, '/client/dashboard');
  });

  test('skips notifications with an invalid recipient', async () => {
    const missing = makeDeps();
    await _handler(snap({ title: 'Hello', message: 'Body' }), context(), missing);
    assert.equal(missing.sent.length, 0);

    const wrongType = makeDeps();
    await _handler(snap({ userId: 123, title: 'Hello' }), context(), wrongType);
    assert.equal(wrongType.sent.length, 0);

    const tooLong = makeDeps();
    await _handler(snap({ userId: 'x'.repeat(129), title: 'Hello' }), context(), tooLong);
    assert.equal(tooLong.sent.length, 0);
  });

  test('skips missing users and users without valid tokens', async () => {
    const missingUser = makeDeps({ userExists: false });
    await _handler(snap({ userId: 'client1' }), context(), missingUser);
    assert.equal(missingUser.sent.length, 0);

    const noTokens = makeDeps({ userData: { fcmTokens: ['', null], lastUsedToken: '' } });
    await _handler(snap({ userId: 'client1' }), context(), noTokens);
    assert.equal(noTokens.sent.length, 0);
  });

  test('falls back from unsafe or oversized notification content', async () => {
    const deps = makeDeps({ userData: { fcmTokens: ['token-a'] } });

    await _handler(snap({
      userId: 'client1',
      title: 'x'.repeat(201),
      message: 'y'.repeat(2001),
      type: 'z'.repeat(65),
      link: 'https://example.com',
    }), context(), deps);

    assert.equal(deps.sent[0].notification.title, 'SurveyVault');
    assert.equal(deps.sent[0].notification.body, 'You have a new notification');
    assert.equal(deps.sent[0].data.type, 'general');
    assert.equal(deps.sent[0].data.link, '/');
  });

  test('uses the shared strict link validator', async () => {
    for (const link of [
      '/vault',
      '/client/vault?next=https://example.com',
      '/admin/requests/@evil',
      '/client\\vault',
    ]) {
      const deps = makeDeps({ userData: { fcmTokens: ['token-a'] } });
      await _handler(snap({ userId: 'client1', link }), context(), deps);
      assert.equal(deps.sent[0].data.link, '/', link);
    }
  });

  test('chunks more than 500 tokens and caps the stored token count', async () => {
    const tokens = Array.from({ length: 1200 }, (_, index) => `token-${index}`);
    const deps = makeDeps({ userData: { fcmTokens: tokens } });

    await _handler(snap({ userId: 'client1', title: 'Hello' }), context(), deps);

    assert.equal(deps.sent.length, 2);
    assert.deepEqual(deps.sent.map((message) => message.tokens.length), [500, 500]);
    assert.deepEqual(deps.sent[0].tokens.slice(0, 2), ['token-0', 'token-1']);
    assert.deepEqual(deps.sent[1].tokens.slice(-1), [`token-${MAX_TOKENS - 1}`]);
    assert.equal(MULTICAST_CHUNK_SIZE, 500);
    assert.equal(deps.updates.length, 1);
    assert.equal(deps.updates[0].fcmTokens.length, MAX_TOKENS);
  });

  test('clears an invalid lastUsedToken while keeping valid tokens', async () => {
    const deps = makeDeps({
      userData: { fcmTokens: ['good-token'], lastUsedToken: 'x'.repeat(5000) },
    });

    await _handler(snap({ userId: 'client1', title: 'Hello' }), context(), deps);

    assert.deepEqual(deps.sent[0].tokens, ['good-token']);
    assert.equal(deps.updates.length, 1);
    assert.ok(Object.prototype.hasOwnProperty.call(deps.updates[0], 'lastUsedToken'));
  });

  test('removes registration tokens rejected by Firebase and clears lastUsedToken', async () => {
    const deps = makeDeps({
      userData: { fcmTokens: ['bad-token', 'good-token'], lastUsedToken: 'bad-token' },
      responder: (tokens) => tokens.map((token) => (token === 'bad-token'
        ? {
          success: false,
          error: {
            code: 'messaging/registration-token-not-registered',
            message: 'expired',
          },
        }
        : { success: true })),
    });

    await _handler(snap({ userId: 'client1', title: 'Hello' }), context(), deps);

    assert.equal(deps.updates.length, 1);
    assert.deepEqual(deps.updates[0].fcmTokens, ['good-token']);
    assert.ok(Object.prototype.hasOwnProperty.call(deps.updates[0], 'lastUsedToken'));
  });

  test('rethrows transient API failures so the trigger retries', async () => {
    const thrown = makeDeps({
      userData: { fcmTokens: ['token-a'] },
      sendError: { code: 'messaging/server-unavailable' },
    });
    await assert.rejects(
      () => _handler(snap({ userId: 'client1', title: 'Hello' }), context(), thrown),
      (error) => error.code === 'messaging/server-unavailable',
    );

    const perToken = makeDeps({
      userData: { fcmTokens: ['token-a'] },
      responder: () => [{ success: false, error: { code: 'messaging/internal-error' } }],
    });
    await assert.rejects(
      () => _handler(snap({ userId: 'client1', title: 'Hello' }), context(), perToken),
      (error) => error.code === 'messaging/internal-error',
    );
    assert.equal(isTransientError('messaging/server-unavailable'), true);
    assert.equal(isTransientError('messaging/invalid-registration-token'), false);
  });
});
