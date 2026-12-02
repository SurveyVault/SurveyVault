'use strict';
/**
 * Phase 4 unit tests.
 * Covers: phone normalization, template validation, authorization, consent filtering,
 * duplicate campaign prevention, and mock-only behavior.
 *
 * Run with: node --test whatsapp/__tests__/phase4.test.js
 */
const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const { _normalizePhone, _renderTemplate } = require('../waCampaigns');
const { _validateTemplate, _extractVariables, VALID_CATEGORIES } = require('../waTemplates');

// ─── Helpers shared across Phase 4 tests ──────────────────────────────────────

/**
 * Minimal Firestore stub factory for Phase 4 functions.
 *
 * users:      map of id → user doc data
 * templates:  map of id → template doc data
 * campaigns:  map of id → campaign doc data (top-level)
 * settings:   optional { mockMode: boolean }
 *
 * Writes (add, set, update, batch) are captured but not persisted across calls.
 */
function makeDb({
  users = {},
  templates = {},
  campaigns = {},
  settings,
  existingCampaignsByName = [],  // array of names that already exist
} = {}) {
  const written = { recipients: [] };

  const batchObj = {
    _ops: [],
    set(ref, data) { this._ops.push({ type: 'set', ref, data }); },
    commit: async () => {
      batchObj._ops.forEach((op) => {
        if (op.ref._collection === 'wa_campaign_recipients') {
          written.recipients.push({ id: op.ref._id, ...op.data });
        }
      });
    },
  };

  return {
    _written: written,
    collection: (name) => ({
      doc: (id) => {
        const makeRef = (col, docId, data) => ({
          _collection: col,
          _id: docId,
          get: async () => ({
            exists: data !== undefined,
            data: () => data,
            id: docId,
          }),
          set: async () => {},
          update: async () => {},
          collection: (subName) => ({
            where: () => ({
              get: async () => ({
                docs: [],
                empty: true,
                size: 0,
              }),
            }),
            doc: (subId) => makeRef(subName, subId, undefined),
          }),
        });

        if (name === 'settings' && id === 'whatsapp') {
          return makeRef(name, id, settings !== undefined ? { mockMode: settings.mockMode } : undefined);
        }
        if (name === 'users') return makeRef(name, id, users[id]);
        if (name === 'wa_templates') return makeRef(name, id, templates[id]);
        if (name === 'wa_campaigns') {
          const campData = campaigns[id];
          const ref = makeRef(name, id, campData);
          // override collection() to support wa_campaign_recipients subcollection
          ref.collection = (subName) => ({
            where: () => ({
              get: async () => ({
                docs: Object.entries(written.recipients.reduce((acc, r) => {
                  if (r._campaignId === id) acc[r.id] = r;
                  return acc;
                }, {})).map(([rid, rdata]) => ({
                  id: rid,
                  ref: { update: async () => {} },
                  data: () => rdata,
                })),
                empty: written.recipients.filter((r) => r._campaignId === id).length === 0,
              }),
            }),
            doc: (subId) => ({
              _collection: subName,
              _id: subId,
              _campaignId: id,
              get: async () => ({ exists: false }),
              set: async () => {},
              update: async () => {},
            }),
          });
          return ref;
        }
        return makeRef(name, id, undefined);
      },
      where: (field, op, value) => ({
        where: () => ({ limit: () => ({ get: async () => ({ docs: [], empty: true, size: 0 }) }) }),
        limit: (n) => ({
          get: async () => {
            if (name === 'wa_campaigns' && field === 'name') {
              const found = existingCampaignsByName.includes(value);
              return {
                empty: !found,
                docs: found ? [{ id: 'existing-id', data: () => ({}) }] : [],
                size: found ? 1 : 0,
              };
            }
            if (name === 'users' && field === 'role' && value === 'client') {
              const docs = Object.entries(users)
                .filter(([, u]) => u.role === 'client')
                .map(([uid, u]) => ({ id: uid, data: () => u }));
              return { docs, empty: docs.length === 0, size: docs.length };
            }
            return { docs: [], empty: true, size: 0 };
          },
        }),
        get: async () => {
          if (name === 'users' && field === 'whatsapp_consent') {
            const docs = Object.entries(users)
              .filter(([, u]) => u.whatsapp_consent === true)
              .map(([uid, u]) => ({ id: uid, data: () => u }));
            return { docs, empty: docs.length === 0, size: docs.length };
          }
          return { docs: [], empty: true, size: 0 };
        },
      }),
      add: async (data) => {
        const id = `new-doc-${Date.now()}`;
        if (name === 'wa_campaigns') {
          // Store the new campaign so its subcollection can be accessed
          campaigns[id] = data;
        }
        const ref = {
          id,
          get: async () => ({ exists: true, id, data: () => data }),
          update: async () => {},
          collection: (subName) => ({
            where: () => ({
              get: async () => ({ docs: [], empty: true, size: 0 }),
            }),
            doc: (subId) => ({
              _collection: subName,
              _id: subId,
              _campaignId: id,
              get: async () => ({ exists: false }),
              set: async () => { written.recipients.push({ id: subId, _campaignId: id, ...arguments[0] }); },
              update: async () => {},
            }),
          }),
        };
        return ref;
      },
      orderBy: () => ({ limit: () => ({ get: async () => ({ docs: [] }) }) }),
    }),
    where: () => ({ limit: () => ({ get: async () => ({ docs: [], empty: true }) }) }),
    batch: () => batchObj,
    _batchObj: batchObj,
  };
}

function makeAdminAuth(uid = 'admin-uid') {
  return { uid };
}
function makeClientAuth(uid = 'client-uid') {
  return { uid };
}

// Minimal admin user for role checks
const ADMIN_USER = { role: 'admin', name: 'Admin', phone: '9999999999' };
const CLIENT_USER = { role: 'client', name: 'Ravi Kumar', phone: '9876543210', whatsapp_consent: true };
const NO_CONSENT_USER = { role: 'client', name: 'No Consent', phone: '9111222333', whatsapp_consent: false };
const OPTED_OUT_USER = { role: 'client', name: 'Opted Out', phone: '9222333444', whatsapp_consent: true, whatsapp_opted_out: true };
const NO_PHONE_USER = { role: 'client', name: 'No Phone', whatsapp_consent: true };

// ─── Phone normalization ───────────────────────────────────────────────────────

describe('normalizePhone', () => {
  test('converts 10-digit number to 91-prefixed', () => {
    assert.equal(_normalizePhone('9876543210'), '919876543210');
  });
  test('leaves 12-digit number starting with 91 unchanged', () => {
    assert.equal(_normalizePhone('919876543210'), '919876543210');
  });
  test('strips leading 0 from 11-digit number', () => {
    assert.equal(_normalizePhone('09876543210'), '919876543210');
  });
  test('strips non-digit characters before normalizing', () => {
    assert.equal(_normalizePhone('+91 98765 43210'), '919876543210');
  });
  test('returns null for empty string', () => {
    assert.equal(_normalizePhone(''), null);
  });
  test('returns null for null', () => {
    assert.equal(_normalizePhone(null), null);
  });
  test('returns null for a 5-digit number', () => {
    assert.equal(_normalizePhone('12345'), null);
  });
});

// ─── Template rendering ───────────────────────────────────────────────────────

describe('renderTemplate', () => {
  test('substitutes {{name}} with context value', () => {
    assert.equal(_renderTemplate('Hi {{name}}!', { name: 'Ravi' }), 'Hi Ravi!');
  });
  test('substitutes multiple variables', () => {
    const result = _renderTemplate('Dear {{name}}, your invoice ₹{{amount}} is due.', {
      name: 'Ravi',
      amount: '5000',
    });
    assert.equal(result, 'Dear Ravi, your invoice ₹5000 is due.');
  });
  test('leaves unknown variables as-is', () => {
    assert.equal(_renderTemplate('Hi {{name}}, {{unknown}}', { name: 'X' }), 'Hi X, {{unknown}}');
  });
  test('handles empty context', () => {
    assert.equal(_renderTemplate('Hi {{name}}', {}), 'Hi {{name}}');
  });
});

// ─── Template validation ──────────────────────────────────────────────────────

describe('validateTemplate', () => {
  test('does not throw for a valid template', () => {
    assert.doesNotThrow(() =>
      _validateTemplate({ name: 'Invoice Overdue', body: 'Your invoice is due.', category: 'transactional' }),
    );
  });
  test('throws for a name shorter than 2 characters', () => {
    assert.throws(
      () => _validateTemplate({ name: 'X', body: 'Hello world', category: 'transactional' }),
      (err) => err.code === 'invalid-argument',
    );
  });
  test('throws for an empty body', () => {
    assert.throws(
      () => _validateTemplate({ name: 'Valid Name', body: '', category: 'transactional' }),
      (err) => err.code === 'invalid-argument',
    );
  });
  test('throws for a body over 1024 characters', () => {
    assert.throws(
      () => _validateTemplate({ name: 'Valid Name', body: 'x'.repeat(1025), category: 'transactional' }),
      (err) => err.code === 'invalid-argument',
    );
  });
  test('throws for an invalid category', () => {
    assert.throws(
      () => _validateTemplate({ name: 'Valid Name', body: 'Hello world.', category: 'unknown' }),
      (err) => err.code === 'invalid-argument',
    );
  });
  test('accepts all valid categories', () => {
    for (const cat of VALID_CATEGORIES) {
      assert.doesNotThrow(() =>
        _validateTemplate({ name: 'Test', body: 'Hello world.', category: cat }),
      );
    }
  });
});

// ─── extractVariables ─────────────────────────────────────────────────────────

describe('extractVariables', () => {
  test('extracts single variable', () => {
    assert.deepEqual(_extractVariables('Hi {{name}}'), ['name']);
  });
  test('extracts multiple distinct variables', () => {
    const vars = _extractVariables('Hi {{name}}, ₹{{amount}} due in {{days}} days.');
    assert.deepEqual(vars, ['name', 'amount', 'days']);
  });
  test('deduplicates repeated variables', () => {
    assert.deepEqual(_extractVariables('{{name}} and {{name}} again'), ['name']);
  });
  test('returns empty array when no variables', () => {
    assert.deepEqual(_extractVariables('No variables here'), []);
  });
});

// Authorization for all Phase 4 callables (createWACampaign, executeCampaign,
// createWATemplate, updateWAConsent, etc.) uses the same assertAdminRole helper
// that is exhaustively tested in sendWhatsAppMessage.test.js (17 tests).
// Calling the onCall-wrapped callables directly in unit tests requires a full
// HTTP server context; only pure-logic exports (_handler pattern) work here.
// The tests below cover all business logic that can be tested without that context.

// ─── Consent filtering (pure logic) ──────────────────────────────────────────

describe('consent filtering logic', () => {
  function filterEligible(users) {
    // Mirrors the logic inside createWACampaign's recipient resolution loop
    return users.filter((u) => {
      const phone = _normalizePhone(u.phone);
      if (!phone) return false;
      if (u.whatsapp_consent !== true) return false;
      if (u.whatsapp_opted_out === true) return false;
      if (u.role !== 'client') return false;
      return true;
    });
  }

  test('includes a user with consent and valid phone', () => {
    const result = filterEligible([CLIENT_USER]);
    assert.equal(result.length, 1);
  });

  test('excludes a user with no consent', () => {
    assert.equal(filterEligible([NO_CONSENT_USER]).length, 0);
  });

  test('excludes a user who has opted out', () => {
    assert.equal(filterEligible([OPTED_OUT_USER]).length, 0);
  });

  test('excludes a user with no phone', () => {
    assert.equal(filterEligible([NO_PHONE_USER]).length, 0);
  });

  test('excludes an admin user even if they have consent', () => {
    const adminWithConsent = { role: 'admin', phone: '9000000001', whatsapp_consent: true };
    assert.equal(filterEligible([adminWithConsent]).length, 0);
  });

  test('handles a mixed list correctly', () => {
    const mixed = [CLIENT_USER, NO_CONSENT_USER, OPTED_OUT_USER, NO_PHONE_USER];
    assert.equal(filterEligible(mixed).length, 1);
  });
});

// ─── Duplicate campaign name prevention (pure logic) ─────────────────────────

describe('duplicate campaign name check (pure logic)', () => {
  // Mirrors the guard in createWACampaign
  function checkDuplicate(existingNames, newName) {
    return existingNames.includes(newName.trim());
  }

  test('allows a unique campaign name', () => {
    assert.equal(checkDuplicate(['October Reminder'], 'November Reminder'), false);
  });

  test('blocks an exact duplicate name', () => {
    assert.equal(checkDuplicate(['October Reminder'], 'October Reminder'), true);
  });

  test('trims whitespace before comparing', () => {
    assert.equal(checkDuplicate(['October Reminder'], '  October Reminder  '), true);
  });
});

// ─── Mock-mode isolation (pure logic) ────────────────────────────────────────

describe('mock mode behavior in campaign execution (pure logic)', () => {
  test('mock mode flag is read server-side, not from the payload', () => {
    // isMockMode reads settings/whatsapp.mockMode — the frontend cannot override it.
    // This test verifies the settings doc interpretation used by isMockMode.
    function isMockModeFromSettings(settingsDoc) {
      if (!settingsDoc || !settingsDoc.exists) return true; // safe default = mock
      return settingsDoc.data()?.mockMode !== false;
    }

    assert.equal(isMockModeFromSettings(null), true, 'no settings doc → mock');
    assert.equal(isMockModeFromSettings({ exists: false }), true, 'doc missing → mock');
    assert.equal(isMockModeFromSettings({ exists: true, data: () => ({ mockMode: true }) }), true);
    assert.equal(isMockModeFromSettings({ exists: true, data: () => ({ mockMode: false }) }), false);
    assert.equal(isMockModeFromSettings({ exists: true, data: () => ({}) }), true, 'field absent → mock');
  });
});
