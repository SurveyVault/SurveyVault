'use strict';
/**
 * Unit tests for inbound webhook handling: dedupe, opt-out and two-step opt-in.
 * Run with: node --test whatsapp/__tests__/webhookOptIn.test.js
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const { _processInbound } = require('../webhook');

function makeDb(initialUsers) {
  const state = {
    users: new Map(initialUsers.map((user) => [user.id, { ...user }])),
    events: new Set(),
    consentEvents: [],
    conversations: [],
    webhookWrites: [],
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
            state.webhookWrites.push({ id, action: 'create', data });
          },
          set: async (data) => {
            state.webhookWrites.push({ id, action: 'set', data });
          },
          delete: async () => {
            state.events.delete(id);
            state.webhookWrites.push({ id, action: 'delete' });
          },
        };
      }
      if (name === 'whatsapp_conversations') {
        return {
          set: async (data) => {
            state.conversations.push({ id, data });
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
        assert.equal(name, 'users');
        assert.equal(field, 'phone');
        assert.equal(op, '==');
        const docs = [...state.users.values()]
          .filter((user) => user.phone === value)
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

function message(body, { id = `msg-${Math.random()}`, from = '919876543210' } = {}) {
  return { id, from, type: 'text', timestamp: String(Date.now()), text: { body } };
}

const NOW = new Date('2026-11-08T12:00:00Z');

describe('inbound dedupe', () => {
  test('the same Meta message id is processed only once', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: true, whatsapp_opted_out: false },
    ]);
    const msg = message('STOP', { id: 'wamid-1' });

    const first = await _processInbound(msg, { db, now: NOW });
    const second = await _processInbound(msg, { db, now: NOW });

    assert.equal(first.action, 'opt_out');
    assert.equal(second.duplicate, true);
    assert.equal(second.action, 'duplicate_ignored');
    assert.equal(state.consentEvents.length, 1);
  });
});

describe('opt-out', () => {
  test('STOP updates the user document and writes an audit event', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: true, whatsapp_opted_out: false },
    ]);

    const result = await _processInbound(message('stop!', { id: 'wamid-stop' }), { db, now: NOW });
    const user = state.users.get('u1');

    assert.equal(result.action, 'opt_out');
    assert.equal(result.userId, 'u1');
    assert.equal(user.whatsapp_consent, false);
    assert.equal(user.whatsapp_opted_out, true);
    assert.equal(user.whatsapp_opt_out_source, 'inbound_webhook');
    assert.equal(user.whatsapp_opt_out_keyword, 'STOP');
    assert.equal(state.consentEvents[0].action, 'opt_out');
    assert.equal(state.consentEvents[0].userId, 'u1');
    assert.ok(!JSON.stringify(state.consentEvents[0]).includes('9876543210'));
  });

  test('unknown phone numbers are not mutated', async () => {
    const { db, state } = makeDb([]);
    const result = await _processInbound(message('STOP', { id: 'wamid-unknown' }), { db, now: NOW });
    assert.equal(result.action, 'opt_out_no_record');
    assert.equal(state.users.size, 0);
    assert.equal(state.consentEvents.length, 0);
  });

  test('ambiguous phone numbers are refused without changing consent', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: true },
      { id: 'u2', phone: '9876543210', whatsapp_consent: true },
    ]);
    const result = await _processInbound(message('STOP', { id: 'wamid-ambiguous' }), { db, now: NOW });
    assert.equal(result.action, 'opt_out_ambiguous');
    assert.equal(state.users.get('u1').whatsapp_opted_out, undefined);
    assert.equal(state.users.get('u2').whatsapp_opted_out, undefined);
    assert.equal(state.consentEvents.length, 0);
  });
});

describe('two-step opt-in', () => {
  test('START records a pending request without granting consent', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: false, whatsapp_opted_out: true },
    ]);
    const result = await _processInbound(message('START', { id: 'wamid-start' }), { db, now: NOW });
    const user = state.users.get('u1');

    assert.equal(result.action, 'opt_in_requested');
    assert.equal(user.whatsapp_consent, false);
    assert.equal(user.whatsapp_opted_out, true);
    assert.ok(user.whatsapp_opt_in_requested_at);
    assert.equal(state.consentEvents[0].action, 'opt_in_requested');
  });

  test('YES without a pending request does not grant consent', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: false, whatsapp_opted_out: true },
    ]);
    const result = await _processInbound(message('YES', { id: 'wamid-yes' }), { db, now: NOW });
    assert.equal(result.action, 'opt_in_not_pending');
    assert.equal(state.users.get('u1').whatsapp_consent, false);
  });

  test('YES within 24 hours of START confirms consent', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: false, whatsapp_opted_out: true },
    ]);

    await _processInbound(message('START', { id: 'wamid-start-2' }), { db, now: NOW });
    const later = new Date(NOW.getTime() + 60 * 60 * 1000);
    const result = await _processInbound(message('YES', { id: 'wamid-yes-2' }), { db, now: later });
    const user = state.users.get('u1');

    assert.equal(result.action, 'opt_in_confirmed');
    assert.equal(user.whatsapp_consent, true);
    assert.equal(user.whatsapp_opted_out, false);
    assert.equal(user.whatsapp_consent_source, 'inbound_double_opt_in');
    assert.equal(state.consentEvents.at(-1).action, 'opt_in_confirmed');
  });

  test('YES after 24 hours of START is not accepted', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: false, whatsapp_opted_out: true },
    ]);
    await _processInbound(message('START', { id: 'wamid-start-3' }), { db, now: NOW });
    const later = new Date(NOW.getTime() + 25 * 60 * 60 * 1000);
    const result = await _processInbound(message('YES', { id: 'wamid-yes-3' }), { db, now: later });
    assert.equal(result.action, 'opt_in_not_pending');
    assert.equal(state.users.get('u1').whatsapp_consent, false);
  });

  test('START from an already-subscribed user is a no-op', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: true, whatsapp_opted_out: false },
    ]);
    const result = await _processInbound(message('START', { id: 'wamid-start-4' }), { db, now: NOW });
    assert.equal(result.action, 'opt_in_already');
    assert.equal(state.consentEvents.length, 0);
  });
});

describe('ordinary messages', () => {
  test('non-keyword messages are accepted for the AI path', async () => {
    const { db, state } = makeDb([
      { id: 'u1', phone: '919876543210', whatsapp_consent: true },
    ]);
    const result = await _processInbound(message('Where is my survey?', { id: 'wamid-ai' }), {
      db,
      now: NOW,
    });
    assert.equal(result.handled, false);
    assert.equal(result.action, 'message');
    assert.equal(state.conversations.length, 1);
    assert.equal(state.consentEvents.length, 0);
  });
});
