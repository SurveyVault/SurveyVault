'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const { claimIdempotency } = require('../waShared');
const { _birthdayHandler } = require('../sendBirthdayGreetings');
const { _executeCampaignHandler } = require('../waCampaigns');

function makeIdempotencyDb(records = {}) {
  const state = {
    records: new Map(Object.entries(records)),
    writes: [],
  };

  const db = {
    collection: (name) => {
      assert.equal(name, 'whatsapp_idempotency');
      return {
        doc: (id) => ({
          get: async () => ({
            exists: state.records.has(id),
            id,
            data: () => state.records.get(id) || {},
          }),
          create: async (data) => {
            if (state.records.has(id)) {
              const error = new Error('ALREADY_EXISTS');
              error.code = 6;
              throw error;
            }
            state.records.set(id, { ...data });
          },
          set: async (data) => {
            state.records.set(id, { ...(state.records.get(id) || {}), ...data });
            state.writes.push({ id, ...data });
          },
        }),
      };
    },
  };

  return { db, state };
}

function makeBirthdayDb({ idempotency = {}, users = {} } = {}) {
  const state = {
    records: new Map(Object.entries(idempotency)),
    idempotencyWrites: [],
    sendLogs: [],
  };

  const docs = Object.entries(users).map(([id, user]) => ({ id, data: () => user }));

  const db = {
    collection: (name) => {
      if (name === 'settings') {
        return {
          doc: (id) => ({
            get: async () => ({
              exists: id === 'wa_birthday',
              id,
              data: () => (id === 'wa_birthday'
                ? { enabled: true, daysBefore: 0, templateId: null }
                : {}),
            }),
          }),
        };
      }

      if (name === 'wa_templates') {
        return {
          doc: (id) => ({
            get: async () => ({ exists: false, id, data: () => ({}) }),
          }),
        };
      }

      if (name === 'users') {
        return {
          doc: (id) => ({
            get: async () => ({
              exists: Boolean(users[id]),
              id,
              data: () => users[id] || {},
            }),
          }),
          where: () => {
            const query = {
              where: () => query,
              get: async () => ({
                empty: docs.length === 0,
                size: docs.length,
                docs,
              }),
            };
            return query;
          },
        };
      }

      if (name === 'whatsapp_idempotency') {
        return {
          doc: (id) => ({
            get: async () => ({
              exists: state.records.has(id),
              id,
              data: () => state.records.get(id) || {},
            }),
            create: async (data) => {
              if (state.records.has(id)) {
                const error = new Error('ALREADY_EXISTS');
                error.code = 6;
                throw error;
              }
              state.records.set(id, { ...data });
            },
            set: async (data) => {
              state.records.set(id, { ...(state.records.get(id) || {}), ...data });
              state.idempotencyWrites.push({ id, ...data });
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
    },
  };

  return { db, state };
}

function makeCampaignDb({ campaign, pending = true } = {}) {
  const state = {
    campaign: {
      name: 'Test campaign',
      templateId: null,
      templateSnapshot: {
        name: 'Test template',
        body: 'Hello {{name}}',
        variables: ['name'],
        category: 'marketing',
        metaName: 'test_template',
        language: 'en',
        metaStatus: 'draft',
      },
      sentCount: 0,
      failedCount: 0,
      skippedCount: 0,
      ...campaign,
    },
    campaignUpdates: [],
    recipientUpdates: [],
  };

  const recipientRef = {
    update: async (data) => {
      state.recipientUpdates.push(data);
    },
  };

  const campaignRef = {
    get: async () => ({ exists: true, id: 'c1', data: () => state.campaign }),
    update: async (data) => {
      state.campaign = { ...state.campaign, ...data };
      state.campaignUpdates.push(data);
    },
    collection: (name) => {
      assert.equal(name, 'wa_campaign_recipients');
      return {
        where: () => ({
          get: async () => ({
            docs: pending
              ? [{ data: () => ({ userId: 'u1', name: 'Ravi', status: 'pending' }), ref: recipientRef }]
              : [],
          }),
        }),
      };
    },
  };

  const users = {
    admin: { role: 'admin' },
    u1: {
      role: 'client',
      phone: '9876543210',
      whatsapp_consent: true,
      whatsapp_opted_out: false,
      name: 'Ravi',
    },
  };

  const db = {
    collection: (name) => {
      if (name === 'users') {
        return {
          doc: (id) => ({
            get: async () => ({
              exists: Boolean(users[id]),
              id,
              data: () => users[id] || {},
            }),
          }),
        };
      }
      if (name === 'settings') {
        return {
          doc: (id) => ({
            get: async () => ({ exists: false, id, data: () => ({}) }),
          }),
        };
      }
      if (name === 'wa_campaigns') {
        return {
          doc: (id) => {
            assert.equal(id, 'c1');
            return campaignRef;
          },
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  };

  return { db, state };
}

describe('idempotency recovery', () => {
  test('a failed claim can be retried without touching sent claims', async () => {
    const { db, state } = makeIdempotencyDb({
      'birthday-u1-2026-10-15': {
        status: 'failed',
        attempts: 1,
        errorCode: 'timeout',
      },
    });

    const claim = await claimIdempotency(db, 'birthday-u1-2026-10-15', { phone: '919876543210' });

    assert.equal(claim.claimed, true);
    assert.equal(claim.retried, true);
    assert.equal(state.records.get('birthday-u1-2026-10-15').status, 'pending');
    assert.equal(state.records.get('birthday-u1-2026-10-15').attempts, 2);
    assert.equal(state.records.get('birthday-u1-2026-10-15').phone, '919876543210');
  });

  test('a sent claim is never reset', async () => {
    const { db, state } = makeIdempotencyDb({
      'festival-e1-u1-2026-10-15': {
        status: 'sent',
        attempts: 1,
        messageId: 'wamid-existing',
      },
    });

    const claim = await claimIdempotency(db, 'festival-e1-u1-2026-10-15', {});

    assert.equal(claim.claimed, false);
    assert.equal(claim.existing.status, 'sent');
    assert.equal(state.writes.length, 0);
    assert.equal(state.records.get('festival-e1-u1-2026-10-15').status, 'sent');
  });

  test('birthday handler retries a failed claim and completes the send', async () => {
    const key = 'birthday-u1-2026-10-15';
    const { db, state } = makeBirthdayDb({
      idempotency: {
        [key]: { status: 'failed', attempts: 1, errorCode: 'transient' },
      },
      users: {
        u1: {
          role: 'client',
          phone: '9876543210',
          whatsapp_consent: true,
          whatsapp_opted_out: false,
          dob_mmdd: '10-15',
          name: 'Ravi',
        },
      },
    });

    const result = await _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z'));

    assert.equal(result.sent, 1);
    assert.equal(result.failed, 0);
    assert.equal(state.sendLogs.length, 1);
    assert.equal(state.sendLogs[0].status, 'mock');
    assert.equal(state.records.get(key).status, 'mock');
    assert.ok(
      state.idempotencyWrites.some((write) => write.id === key
        && write.status === 'pending'
        && write.attempts === 2),
      'retry must reset the failed claim to pending with an incremented attempt count',
    );
  });
});

describe('campaign interruption recovery', () => {
  test('a stale running campaign resumes pending recipients', async () => {
    const { db, state } = makeCampaignDb({
      campaign: {
        status: 'running',
        executedAt: new Date(Date.now() - 20 * 60 * 1000),
      },
    });

    const result = await _executeCampaignHandler(
      { auth: { uid: 'admin' }, data: { campaignId: 'c1' } },
      { db },
    );

    assert.equal(result.sent, 1);
    assert.equal(result.failed, 0);
    assert.equal(state.campaign.status, 'done');
    assert.equal(state.campaignUpdates[0].status, 'running');
    assert.equal(state.recipientUpdates[0].status, 'mock');
  });

  test('a recent running campaign is not executed twice', async () => {
    const { db, state } = makeCampaignDb({
      campaign: {
        status: 'running',
        executedAt: new Date(),
      },
    });

    await assert.rejects(
      _executeCampaignHandler(
        { auth: { uid: 'admin' }, data: { campaignId: 'c1' } },
        { db },
      ),
      (error) => error.code === 'failed-precondition',
    );

    assert.equal(state.campaignUpdates.length, 0);
    assert.equal(state.recipientUpdates.length, 0);
  });
});
