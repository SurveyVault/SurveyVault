'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const {
  sendSystemTemplate,
  sendAccountBlockedWhatsApp,
} = require('../systemNotifications');

function makeDb({
  users = {},
  whatsappSettings = { mockMode: true },
  templates = {},
  idempotency = {},
} = {}) {
  const state = {
    sendLogs: [],
    idempotency: new Map(Object.keys(idempotency).map((key) => [key, idempotency[key]])),
  };

  function collection(name) {
    if (name === 'settings') {
      return {
        doc: (id) => ({
          get: async () => ({
            exists: id === 'whatsapp',
            data: () => (id === 'whatsapp' ? whatsappSettings : {}),
          }),
        }),
      };
    }

    if (name === 'users') {
      return {
        doc: (id) => ({
          get: async () => {
            const user = users[id];
            return { exists: user !== undefined, id, data: () => user || {} };
          },
        }),
        where: (field, op, value) => ({
          get: async () => {
            assert.equal(field, 'phone');
            assert.equal(op, '==');
            const docs = Object.entries(users)
              .filter(([, user]) => user.phone === value)
              .map(([id, user]) => ({ id, data: () => user }));
            return { empty: docs.length === 0, size: docs.length, docs };
          },
        }),
      };
    }

    if (name === 'wa_templates') {
      return {
        doc: (id) => ({
          get: async () => {
            const template = templates[id];
            return { exists: template !== undefined, id, data: () => template || {} };
          },
        }),
      };
    }

    if (name === 'whatsapp_idempotency') {
      return {
        doc: (id) => ({
          create: async (data) => {
            if (state.idempotency.has(id)) {
              const error = new Error('ALREADY_EXISTS');
              error.code = 6;
              throw error;
            }
            state.idempotency.set(id, { ...data });
          },
          set: async (data) => {
            state.idempotency.set(id, { ...(state.idempotency.get(id) || {}), ...data });
          },
        }),
      };
    }

    if (name === 'whatsapp_send_log') {
      return {
        add: async (data) => {
          state.sendLogs.push(data);
          return { id: 'log-id' };
        },
      };
    }

    throw new Error(`Unexpected collection: ${name}`);
  }

  return { db: { collection }, state };
}

const CONSENTED_USER = {
  name: 'Ravi',
  phone: '919876543210',
  whatsapp_consent: true,
  whatsapp_opted_out: false,
};

const APPROVED_TEMPLATE = {
  name: 'Account Blocked',
  metaName: 'account_blocked',
  language: 'en',
  body: 'Hello {{name}}',
  variables: ['name'],
  metaStatus: 'approved',
  archived: false,
};

const ENV = {
  WHATSAPP_API_TOKEN: 'test-token',
  WHATSAPP_PHONE_NUMBER_ID: 'test-phone-id',
};

describe('sendSystemTemplate', () => {
  test('skips without a valid phone and logs no raw number', async () => {
    const { db, state } = makeDb();

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: '',
      templateId: 'tpl1',
      idempotencyKey: 'key-no-phone',
      env: ENV,
    });

    assert.deepEqual(result, { sent: false, skipped: true, reason: 'no_phone' });
    assert.equal(state.sendLogs.length, 1);
    assert.equal(state.sendLogs[0].status, 'skipped');
    assert.equal(state.sendLogs[0].phone, undefined);
  });

  test('skips a customer without WhatsApp consent', async () => {
    const { db, state } = makeDb({
      users: { u1: { ...CONSENTED_USER, whatsapp_consent: false } },
      whatsappSettings: { mockMode: true },
    });

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: 'tpl1',
      env: ENV,
    });

    assert.equal(result.reason, 'no_consent');
    assert.equal(state.sendLogs[0].status, 'skipped');
    assert.ok(state.sendLogs[0].error.includes('no_consent'));
  });

  test('skips a customer who opted out', async () => {
    const { db } = makeDb({
      users: { u1: { ...CONSENTED_USER, whatsapp_opted_out: true } },
    });

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: 'tpl1',
      env: ENV,
    });

    assert.equal(result.reason, 'opted_out');
  });

  test('skips when phone does not match the authoritative record', async () => {
    const { db, state } = makeDb({
      users: { u1: { ...CONSENTED_USER, phone: '919111111111' } },
    });

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: 'tpl1',
      env: ENV,
    });

    assert.equal(result.reason, 'phone_mismatch');
    assert.equal(state.sendLogs[0].status, 'skipped');
  });

  test('skips when no template is configured', async () => {
    const { db, state } = makeDb({ users: { u1: CONSENTED_USER } });

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: null,
      env: ENV,
    });

    assert.equal(result.reason, 'template_not_configured');
    assert.equal(state.sendLogs[0].status, 'skipped');
  });

  test('skips when the configured template is missing', async () => {
    const { db } = makeDb({ users: { u1: CONSENTED_USER } });

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: 'missing',
      env: ENV,
    });

    assert.equal(result.reason, 'template_not_found');
  });

  test('mock mode logs the message without calling Meta', async () => {
    const { db, state } = makeDb({
      users: { u1: CONSENTED_USER },
      whatsappSettings: { mockMode: true },
      templates: { tpl1: { ...APPROVED_TEMPLATE, metaStatus: 'pending' } },
    });
    let called = false;

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: 'tpl1',
      templateParams: { name: 'Ravi' },
      idempotencyKey: 'key-mock',
      env: ENV,
      httpClient: { post: async () => { called = true; } },
    });

    assert.equal(called, false);
    assert.equal(result.reason, 'mock_mode');
    assert.equal(state.sendLogs[0].status, 'mock');
    assert.equal(state.idempotency.get('key-mock').status, 'mock');
  });

  test('live mode skips when credentials are absent', async () => {
    const { db, state } = makeDb({
      users: { u1: CONSENTED_USER },
      whatsappSettings: { mockMode: false },
      templates: { tpl1: APPROVED_TEMPLATE },
    });

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: 'tpl1',
      templateParams: { name: 'Ravi' },
      env: {},
    });

    assert.equal(result.reason, 'missing_credentials');
    assert.equal(state.sendLogs[0].status, 'skipped');
  });

  test('live mode sends an approved template and records the message id', async () => {
    const { db, state } = makeDb({
      users: { u1: CONSENTED_USER },
      whatsappSettings: { mockMode: false },
      templates: { tpl1: APPROVED_TEMPLATE },
    });
    let captured;

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: 'tpl1',
      templateParams: { name: 'Ravi' },
      idempotencyKey: 'key-live',
      env: ENV,
      httpClient: {
        post: async (url, payload) => {
          captured = { url, payload };
          return { data: { messages: [{ id: 'wamid-system' }] } };
        },
      },
    });

    assert.deepEqual(result, { sent: true, messageId: 'wamid-system' });
    assert.equal(captured.payload.type, 'template');
    assert.equal(captured.payload.template.name, 'account_blocked');
    assert.deepEqual(captured.payload.template.components[0].parameters, [
      { type: 'text', text: 'Ravi' },
    ]);
    assert.equal(state.sendLogs[0].status, 'sent');
    assert.equal(state.sendLogs[0].messageId, 'wamid-system');
    assert.equal(state.idempotency.get('key-live').status, 'sent');
  });

  test('does not send twice for the same idempotency key', async () => {
    const { db, state } = makeDb({
      users: { u1: CONSENTED_USER },
      whatsappSettings: { mockMode: false },
      templates: { tpl1: APPROVED_TEMPLATE },
      idempotency: { 'key-duplicate': { status: 'sent' } },
    });
    let called = false;

    const result = await sendSystemTemplate({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      templateId: 'tpl1',
      templateParams: { name: 'Ravi' },
      idempotencyKey: 'key-duplicate',
      env: ENV,
      httpClient: { post: async () => { called = true; } },
    });

    assert.equal(called, false);
    assert.equal(result.reason, 'duplicate');
    assert.equal(state.sendLogs.length, 0);
  });

  test('live mode refuses an unapproved template', async () => {
    const { db } = makeDb({
      users: { u1: CONSENTED_USER },
      whatsappSettings: { mockMode: false },
      templates: { tpl1: { ...APPROVED_TEMPLATE, metaStatus: 'pending' } },
    });

    await assert.rejects(
      sendSystemTemplate({
        db,
        userId: 'u1',
        phone: CONSENTED_USER.phone,
        templateId: 'tpl1',
        templateParams: { name: 'Ravi' },
        env: ENV,
      }),
      (error) => error.code === 'failed-precondition',
    );
  });
});

describe('sendAccountBlockedWhatsApp', () => {
  test('uses the configured template and deterministic account-blocked key', async () => {
    const { db, state } = makeDb({
      users: { u1: CONSENTED_USER },
      whatsappSettings: {
        mockMode: true,
        accountBlockedTemplateId: 'blocked-tpl',
      },
      templates: { 'blocked-tpl': APPROVED_TEMPLATE },
    });

    const result = await sendAccountBlockedWhatsApp({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      eventId: 'event-123',
      userName: 'Ravi',
      env: ENV,
    });

    assert.equal(result.reason, 'mock_mode');
    assert.equal(state.sendLogs[0].callerUid, 'system/onUserStatusChange');
    assert.equal(state.sendLogs[0].messagePreview, 'Template: Account Blocked');
    assert.equal(state.idempotency.get('account-blocked-u1-event-123').status, 'mock');
  });

  test('safely skips when no account-blocked template is configured', async () => {
    const { db, state } = makeDb({
      users: { u1: CONSENTED_USER },
      whatsappSettings: { mockMode: true },
    });

    const result = await sendAccountBlockedWhatsApp({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      eventId: 'event-123',
      userName: 'Ravi',
      env: ENV,
    });

    assert.equal(result.reason, 'template_not_configured');
    assert.equal(state.sendLogs[0].status, 'skipped');
  });

  test('legacy blocked notification is template-only and cannot bypass the service window', async () => {
    const { db } = makeDb({
      users: { u1: CONSENTED_USER },
      whatsappSettings: {
        mockMode: false,
        accountBlockedTemplateId: 'blocked-tpl',
      },
      templates: { 'blocked-tpl': APPROVED_TEMPLATE },
    });
    let captured;

    const result = await sendAccountBlockedWhatsApp({
      db,
      userId: 'u1',
      phone: CONSENTED_USER.phone,
      eventId: 'event-live',
      userName: 'Ravi',
      env: ENV,
      httpClient: {
        post: async (url, payload) => {
          captured = payload;
          return { data: { messages: [{ id: 'wamid-blocked' }] } };
        },
      },
    });

    assert.equal(result.sent, true);
    assert.equal(captured.type, 'template');
    assert.equal(captured.text, undefined);
    assert.equal(captured.template.name, 'account_blocked');
  });
});
