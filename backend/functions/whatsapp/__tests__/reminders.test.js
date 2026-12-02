'use strict';
/**
 * Unit tests for invoice reminder consent, milestones, templates and idempotency.
 * Run with: node --test whatsapp/__tests__/reminders.test.js
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const { _reminderHandler } = require('../reminders');

const NOW = new Date('2026-11-08T12:00:00Z');
const THREE_DAYS_AGO = new Date('2026-11-05T00:00:00Z');
const TWO_DAYS_AGO = new Date('2026-11-06T00:00:00Z');

function makeDb({ users = [], invoices = [], template = null, templateId = null } = {}) {
  const state = {
    users: new Map(users.map((user) => [user.id, { ...user }])),
    idempotency: new Map(),
    sendLogs: [],
  };

  const collection = (name) => {
    if (name === 'invoices') {
      return {
        where: (field, op, value) => {
          assert.equal(field, 'status');
          assert.equal(op, '==');
          assert.equal(value, 'pending');
          const docs = invoices.map((invoice) => ({
            id: invoice.id,
            data: () => invoice,
          }));
          return { get: async () => ({ empty: docs.length === 0, size: docs.length, docs }) };
        },
      };
    }

    if (name === 'settings') {
      return {
        doc: () => ({
          get: async () => ({
            exists: Boolean(templateId),
            data: () => ({ invoiceReminderTemplateId: templateId }),
          }),
        }),
      };
    }

    if (name === 'wa_templates') {
      return {
        doc: (id) => ({
          get: async () => ({
            exists: Boolean(template) && id === templateId,
            id,
            data: () => template || {},
          }),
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

    if (name === 'users') {
      return {
        doc: (id) => ({
          get: async () => {
            const user = state.users.get(id);
            return { exists: Boolean(user), id, data: () => user || {} };
          },
        }),
        where: (field, op, value) => ({
          get: async () => {
            assert.equal(field, 'phone');
            const docs = [...state.users.values()]
              .filter((user) => user.phone === value)
              .map((user) => ({ id: user.id, data: () => user }));
            return { empty: docs.length === 0, size: docs.length, docs };
          },
        }),
      };
    }

    return {
      doc: () => ({
        get: async () => ({ exists: false, data: () => ({}) }),
        set: async () => {},
      }),
    };
  };

  return { db: { collection }, state };
}

function invoice(overrides = {}) {
  return {
    id: 'inv1',
    status: 'pending',
    due_date: THREE_DAYS_AGO,
    client_id: 'u1',
    client_phone: '9876543210',
    client_name: 'Ravi',
    amount: 5000,
    ...overrides,
  };
}

const CONSENTED = [{
  id: 'u1',
  phone: '919876543210',
  name: 'Ravi',
  role: 'client',
  whatsapp_consent: true,
  whatsapp_opted_out: false,
}];

describe('invoice reminders — consent', () => {
  test('sends a mock reminder for a consented client at day 3', async () => {
    const { db, state } = makeDb({ users: CONSENTED, invoices: [invoice()] });
    const counts = await _reminderHandler({}, { db, mockMode: true, now: NOW });

    assert.deepEqual(counts, { considered: 1, sent: 1, skipped: 0, failed: 0 });
    assert.equal(state.sendLogs.length, 1);
    assert.equal(state.sendLogs[0].status, 'mock');
    assert.equal(state.sendLogs[0].messageType, 'text');
    assert.ok(!JSON.stringify(state.sendLogs[0]).includes('9876543210'));
    assert.equal(state.idempotency.size, 1);
  });

  test('skips a recipient without consent', async () => {
    const { db, state } = makeDb({
      users: [{ ...CONSENTED[0], whatsapp_consent: false }],
      invoices: [invoice()],
    });
    const counts = await _reminderHandler({}, { db, mockMode: true, now: NOW });

    assert.deepEqual(counts, { considered: 1, sent: 0, skipped: 1, failed: 0 });
    assert.equal(state.sendLogs[0].status, 'skipped');
    assert.equal([...state.idempotency.values()][0].status, 'skipped');
  });

  test('skips a recipient who opted out', async () => {
    const { db } = makeDb({
      users: [{ ...CONSENTED[0], whatsapp_opted_out: true }],
      invoices: [invoice()],
    });
    const counts = await _reminderHandler({}, { db, mockMode: true, now: NOW });
    assert.equal(counts.sent, 0);
    assert.equal(counts.skipped, 1);
  });

  test('skips a missing customer record', async () => {
    const { db } = makeDb({ users: [], invoices: [invoice({ client_id: undefined })] });
    const counts = await _reminderHandler({}, { db, mockMode: true, now: NOW });
    assert.equal(counts.sent, 0);
    assert.equal(counts.skipped, 1);
  });
});

describe('invoice reminders — milestones and dedupe', () => {
  test('ignores invoices that are not at a 3/6/9 day milestone', async () => {
    const { db, state } = makeDb({
      users: CONSENTED,
      invoices: [invoice({ due_date: TWO_DAYS_AGO })],
    });
    const counts = await _reminderHandler({}, { db, mockMode: true, now: NOW });
    assert.deepEqual(counts, { considered: 1, sent: 0, skipped: 0, failed: 0 });
    assert.equal(state.sendLogs.length, 0);
    assert.equal(state.idempotency.size, 0);
  });

  test('a second run for the same milestone is skipped', async () => {
    const { db, state } = makeDb({ users: CONSENTED, invoices: [invoice()] });
    await _reminderHandler({}, { db, mockMode: true, now: NOW });
    const counts = await _reminderHandler({}, { db, mockMode: true, now: NOW });

    assert.equal(counts.sent, 0);
    assert.equal(counts.skipped, 1);
    assert.equal(state.sendLogs.length, 1);
  });
});

describe('invoice reminders — live templates', () => {
  const env = { WHATSAPP_API_TOKEN: 'token', WHATSAPP_PHONE_NUMBER_ID: 'phone-id' };
  const template = {
    name: 'Invoice Reminder',
    metaName: 'invoice_reminder',
    language: 'en',
    body: 'Hi {{name}}, invoice {{invoice_id}} for {{amount}} is {{days}} days overdue.',
    variables: ['name', 'invoice_id', 'amount', 'days'],
    metaStatus: 'approved',
  };

  test('live mode without a template skips instead of sending free text', async () => {
    const { db, state } = makeDb({ users: CONSENTED, invoices: [invoice()] });
    const counts = await _reminderHandler({}, { db, mockMode: false, now: NOW, env });
    assert.equal(counts.sent, 0);
    assert.equal(counts.skipped, 1);
    assert.equal(state.sendLogs[0].status, 'skipped');
  });

  test('live mode sends an approved template with parameters', async () => {
    const { db, state } = makeDb({
      users: CONSENTED,
      invoices: [invoice()],
      template,
      templateId: 'tpl1',
    });
    let captured;
    const httpClient = {
      post: async (url, payload) => {
        captured = { url, payload };
        return { data: { messages: [{ id: 'wamid-reminder' }] } };
      },
    };

    const counts = await _reminderHandler({}, {
      db, mockMode: false, now: NOW, env, httpClient,
    });

    assert.deepEqual(counts, { considered: 1, sent: 1, skipped: 0, failed: 0 });
    assert.equal(captured.payload.type, 'template');
    assert.equal(captured.payload.template.name, 'invoice_reminder');
    assert.deepEqual(captured.payload.template.components[0].parameters, [
      { type: 'text', text: 'Ravi' },
      { type: 'text', text: 'inv1' },
      { type: 'text', text: '5000' },
      { type: 'text', text: '3' },
    ]);
    assert.equal(state.sendLogs[0].status, 'sent');
    assert.equal(state.sendLogs[0].messageId, 'wamid-reminder');
  });

  test('live mode refuses an unapproved template', async () => {
    const { db, state } = makeDb({
      users: CONSENTED,
      invoices: [invoice()],
      template: { ...template, metaStatus: 'pending' },
      templateId: 'tpl1',
    });
    const counts = await _reminderHandler({}, { db, mockMode: false, now: NOW, env });
    assert.equal(counts.sent, 0);
    assert.equal(state.sendLogs.length, 0);
  });
});
