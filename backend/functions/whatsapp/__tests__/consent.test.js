'use strict';
/**
 * Unit tests for WhatsApp consent resolution, service window and inbound keyword
 * normalization. Run with: node --test whatsapp/__tests__/consent.test.js
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const {
  evaluateConsent,
  consentError,
  consentReasonMessage,
  resolveRecipientConsent,
  isServiceWindowOpen,
  normalizeInboundText,
  maskPhone,
  hashValue,
  OPT_OUT_KEYWORDS,
  OPT_IN_REQUEST_KEYWORDS,
  OPT_IN_CONFIRM_KEYWORDS,
} = require('../waShared');

function phoneDb(usersByVariant) {
  return {
    collection: (name) => ({
      where: (field, op, value) => ({
        get: async () => {
          assert.equal(name, 'users');
          assert.equal(field, 'phone');
          assert.equal(op, '==');
          const docs = (usersByVariant[value] || []).map((user) => ({
            id: user.id,
            data: () => user,
          }));
          return { empty: docs.length === 0, size: docs.length, docs };
        },
      }),
      doc: (id) => ({
        get: async () => {
          if (name === 'users' && id) {
            const user = usersByVariant.__byId?.[id];
            return { exists: Boolean(user), id, data: () => user || {} };
          }
          return { exists: false, data: () => ({}) };
        },
      }),
    }),
  };
}

describe('evaluateConsent', () => {
  test('allows explicit consent', () => {
    const result = evaluateConsent({ whatsapp_consent: true, whatsapp_opted_out: false });
    assert.deepEqual({ allowed: result.allowed, reason: result.reason }, { allowed: true, reason: null });
  });

  test('rejects missing consent', () => {
    assert.equal(evaluateConsent({ whatsapp_consent: false }).reason, 'no_consent');
    assert.equal(evaluateConsent({}).reason, 'no_consent');
  });

  test('opt-out wins even when a stale consent flag is true', () => {
    assert.equal(
      evaluateConsent({ whatsapp_consent: true, whatsapp_opted_out: true }).reason,
      'opted_out',
    );
  });

  test('missing record is rejected', () => {
    assert.equal(evaluateConsent(null).reason, 'consent_record_not_found');
  });
});

describe('consent errors', () => {
  test('no consent and opt-out are permission-denied', () => {
    assert.equal(consentError('no_consent').code, 'permission-denied');
    assert.equal(consentError('opted_out').code, 'permission-denied');
  });

  test('missing and ambiguous records are failed-precondition', () => {
    assert.equal(consentError('consent_record_not_found').code, 'failed-precondition');
    assert.equal(consentError('ambiguous_phone').code, 'failed-precondition');
  });

  test('reason messages are safe and non-empty', () => {
    for (const reason of ['no_consent', 'opted_out', 'ambiguous_phone', 'consent_record_not_found']) {
      assert.equal(typeof consentReasonMessage(reason), 'string');
      assert.ok(consentReasonMessage(reason).length > 0);
    }
  });
});

describe('resolveRecipientConsent', () => {
  test('resolves a single phone match', async () => {
    const db = phoneDb({
      '919876543210': [{ id: 'u1', phone: '919876543210', whatsapp_consent: true }],
      '9876543210': [{ id: 'u1', phone: '919876543210', whatsapp_consent: true }],
      '+919876543210': [{ id: 'u1', phone: '919876543210', whatsapp_consent: true }],
    });
    const result = await resolveRecipientConsent(db, { phone: '9876543210' });
    assert.equal(result.allowed, true);
    assert.equal(result.user.id, 'u1');
  });

  test('refuses when the phone matches multiple customer records', async () => {
    const same = [
      { id: 'u1', phone: '919876543210', whatsapp_consent: true },
      { id: 'u2', phone: '9876543210', whatsapp_consent: true },
    ];
    const db = phoneDb({
      '919876543210': same,
      '9876543210': same,
      '+919876543210': same,
    });
    const result = await resolveRecipientConsent(db, { phone: '9876543210' });
    assert.equal(result.allowed, false);
    assert.equal(result.reason, 'ambiguous_phone');
  });

  test('refuses when no record matches', async () => {
    const result = await resolveRecipientConsent(phoneDb({}), { phone: '9876543210' });
    assert.equal(result.allowed, false);
    assert.equal(result.reason, 'consent_record_not_found');
  });

  test('uses the user document when a userId is supplied', async () => {
    const db = phoneDb({
      __byId: {
        u1: { id: 'u1', whatsapp_consent: true, whatsapp_opted_out: false },
      },
    });
    const result = await resolveRecipientConsent(db, { userId: 'u1' });
    assert.equal(result.allowed, true);
    assert.equal(result.user.id, 'u1');
  });
});

describe('service window', () => {
  function windowDb(lastInboundAt) {
    return {
      collection: (name) => ({
        doc: () => ({
          get: async () => (lastInboundAt
            ? { exists: true, data: () => ({ lastInboundAt }) }
            : { exists: false, data: () => ({}) }),
        }),
      }),
    };
  }

  test('open when the last inbound message is recent', async () => {
    const now = new Date('2026-11-08T12:00:00Z');
    const recent = new Date(now.getTime() - 60 * 60 * 1000);
    assert.equal(await isServiceWindowOpen(windowDb(recent), '9876543210', now), true);
  });

  test('closed when the last inbound message is older than 24 hours', async () => {
    const now = new Date('2026-11-08T12:00:00Z');
    const old = new Date(now.getTime() - 25 * 60 * 60 * 1000);
    assert.equal(await isServiceWindowOpen(windowDb(old), '9876543210', now), false);
  });

  test('closed when no conversation exists', async () => {
    assert.equal(await isServiceWindowOpen(windowDb(null), '9876543210'), false);
  });
});

describe('inbound keywords and masking', () => {
  test('normalizes punctuation and case', () => {
    assert.equal(normalizeInboundText('  stop!! '), 'STOP');
    assert.equal(normalizeInboundText('Opt-In.'), 'OPT IN');
    assert.equal(normalizeInboundText('yes, please'), 'YES PLEASE');
  });

  test('keyword sets contain the documented opt-out and opt-in words', () => {
    assert.ok(OPT_OUT_KEYWORDS.has('STOP'));
    assert.ok(OPT_OUT_KEYWORDS.has('UNSUBSCRIBE'));
    assert.ok(OPT_IN_REQUEST_KEYWORDS.has('START'));
    assert.ok(OPT_IN_REQUEST_KEYWORDS.has('OPT IN'));
    assert.ok(OPT_IN_CONFIRM_KEYWORDS.has('YES'));
  });

  test('maskPhone never exposes more than the last four digits', () => {
    const masked = maskPhone('919876543210');
    assert.ok(masked.endsWith('3210'));
    assert.ok(!masked.includes('98765'));
  });

  test('hashValue is stable and does not return the input', () => {
    const value = '919876543210';
    assert.equal(hashValue(value), hashValue(value));
    assert.notEqual(hashValue(value), value);
    assert.equal(hashValue(value).length, 32);
  });
});
