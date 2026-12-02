'use strict';
/**
 * Phase 5 automation tests.
 * Covers: todayInIST timezone conversion, addDaysToIST, birthday matching,
 * festival date matching, consent filtering, idempotency, mock isolation,
 * and festival event validation.
 *
 * Run with: node --test whatsapp/__tests__/automation.test.js
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const { _todayInIST, _addDaysToIST, _birthdayHandler } = require('../sendBirthdayGreetings');
const { _festivalHandler } = require('../sendFestivalGreetings');
const { _validateFestivalEvent } = require('../waFestivalEvents');
const { _normalizePhone } = require('../waCampaigns');

// ─── IST conversion helpers ────────────────────────────────────────────────────

describe('todayInIST', () => {
  test('converts UTC midnight to correct IST date (same day at 5:30 AM IST)', () => {
    // 2026-10-15 00:00 UTC → 2026-10-15 05:30 IST → date is still 2026-10-15
    const d = _todayInIST(new Date('2026-10-15T00:00:00Z'));
    assert.equal(d.yyyymmdd, '2026-10-15');
    assert.equal(d.mmdd, '10-15');
    assert.equal(d.year, 2026);
    assert.equal(d.month, '10');
    assert.equal(d.day, '15');
  });

  test('converts UTC 18:30 to next calendar day in IST (midnight IST)', () => {
    // 2026-10-15 18:30 UTC → 2026-10-16 00:00 IST
    const d = _todayInIST(new Date('2026-10-15T18:30:00Z'));
    assert.equal(d.yyyymmdd, '2026-10-16');
    assert.equal(d.mmdd, '10-16');
  });

  test('handles month boundary correctly', () => {
    // 2026-01-31 19:00 UTC → 2026-02-01 00:30 IST
    const d = _todayInIST(new Date('2026-01-31T19:00:00Z'));
    assert.equal(d.yyyymmdd, '2026-02-01');
    assert.equal(d.mmdd, '02-01');
  });

  test('returns mmdd property as MM-DD string', () => {
    const d = _todayInIST(new Date('2026-03-05T10:00:00Z'));
    assert.equal(d.mmdd, '03-05');
  });
});

describe('addDaysToIST', () => {
  test('adds 0 days returns same date', () => {
    const base = _todayInIST(new Date('2026-10-15T00:00:00Z'));
    const result = _addDaysToIST(base, 0);
    assert.equal(result.yyyymmdd, base.yyyymmdd);
  });

  test('adds 1 day correctly', () => {
    const base = _todayInIST(new Date('2026-10-15T00:00:00Z'));
    const result = _addDaysToIST(base, 1);
    assert.equal(result.yyyymmdd, '2026-10-16');
    assert.equal(result.mmdd, '10-16');
  });

  test('crosses month boundary correctly', () => {
    const base = { year: 2026, month: '01', day: '31', mmdd: '01-31', yyyymmdd: '2026-01-31' };
    const result = _addDaysToIST(base, 1);
    assert.equal(result.yyyymmdd, '2026-02-01');
    assert.equal(result.mmdd, '02-01');
  });

  test('crosses year boundary correctly', () => {
    const base = { year: 2026, month: '12', day: '31', mmdd: '12-31', yyyymmdd: '2026-12-31' };
    const result = _addDaysToIST(base, 1);
    assert.equal(result.yyyymmdd, '2027-01-01');
    assert.equal(result.mmdd, '01-01');
  });
});

// ─── Birthday matching helpers ────────────────────────────────────────────────

describe('birthday targeting logic', () => {
  function targetMmdd(nowUtc, daysBefore) {
    const today = _todayInIST(new Date(nowUtc));
    return daysBefore > 0 ? _addDaysToIST(today, daysBefore).mmdd : today.mmdd;
  }

  test('daysBefore=0 targets today', () => {
    // 2026-10-15 05:00 UTC → IST 10:30 → date 2026-10-15
    assert.equal(targetMmdd('2026-10-15T05:00:00Z', 0), '10-15');
  });

  test('daysBefore=1 targets tomorrow', () => {
    assert.equal(targetMmdd('2026-10-15T05:00:00Z', 1), '10-16');
  });

  test('daysBefore=2 targets day after tomorrow', () => {
    assert.equal(targetMmdd('2026-10-15T05:00:00Z', 2), '10-17');
  });
});

// ─── Idempotency key format ───────────────────────────────────────────────────

describe('birthday idempotency key format', () => {
  test('birthday key is birthday-{uid}-{year}-{mmdd}', () => {
    const uid = 'user123';
    const year = '2026';
    const mmdd = '10-15';
    const key = `birthday-${uid}-${year}-${mmdd}`;
    assert.equal(key, 'birthday-user123-2026-10-15');
  });

  test('festival key is festival-{eventId}-{userId}-{date}', () => {
    const eventId = 'evt1';
    const userId = 'user456';
    const date = '2026-10-20';
    const key = `festival-${eventId}-${userId}-${date}`;
    assert.equal(key, 'festival-evt1-user456-2026-10-20');
  });
});

// ─── Festival event validation ─────────────────────────────────────────────────

describe('validateFestivalEvent', () => {
  test('valid event does not throw', () => {
    assert.doesNotThrow(() =>
      _validateFestivalEvent({ name: 'Diwali', date: '2026-10-20', templateId: null }),
    );
  });

  test('short name throws invalid-argument', () => {
    assert.throws(
      () => _validateFestivalEvent({ name: 'X', date: '2026-10-20' }),
      (err) => err.code === 'invalid-argument',
    );
  });

  test('missing date throws invalid-argument', () => {
    assert.throws(
      () => _validateFestivalEvent({ name: 'Diwali', date: '' }),
      (err) => err.code === 'invalid-argument',
    );
  });

  test('invalid date format throws invalid-argument', () => {
    assert.throws(
      () => _validateFestivalEvent({ name: 'Diwali', date: '20-10-2026' }),
      (err) => err.code === 'invalid-argument',
    );
  });

  test('numeric templateId throws invalid-argument', () => {
    assert.throws(
      () => _validateFestivalEvent({ name: 'Diwali', date: '2026-10-20', templateId: 123 }),
      (err) => err.code === 'invalid-argument',
    );
  });

  test('null templateId is valid (no template selected)', () => {
    assert.doesNotThrow(() =>
      _validateFestivalEvent({ name: 'Diwali', date: '2026-10-20', templateId: null }),
    );
  });
});

// ─── Birthday consent filtering (mock handler run) ────────────────────────────

describe('birthdayHandler mock mode — consent enforcement', () => {
  function makeDb({ users = {}, settings = {}, idempotency = {} } = {}) {
    const logs = [];
    const idempKeys = Object.keys(idempotency);
    const written = { logs: [], idempotency: [] };

    return {
      _written: written,
      collection: (name) => ({
        doc: (id) => {
          if (name === 'settings') {
            if (id === 'whatsapp') return { get: async () => ({ exists: false }) };
            if (id === 'wa_birthday') {
              return { get: async () => ({
                exists: !!settings.wa_birthday,
                data: () => settings.wa_birthday || {},
              }) };
            }
          }
          if (name === 'wa_templates') {
            const t = (settings.templates || {})[id];
            return { get: async () => ({ exists: !!t, data: () => t || {} }) };
          }
          if (name === 'whatsapp_idempotency') {
            return {
              get: async () => ({ exists: idempKeys.includes(id) }),
              create: async (data) => {
                if (idempKeys.includes(id)) {
                  const err = new Error('ALREADY_EXISTS');
                  err.code = 6;
                  throw err;
                }
                idempKeys.push(id);
                written.idempotency.push({ id, ...data });
              },
              set: async (data) => { written.idempotency.push({ id, ...data }); },
            };
          }
          if (name === 'users') {
            const data = users[id];
            return {
              get: async () => ({ exists: data !== undefined, id, data: () => data || {} }),
              set: async () => {},
            };
          }
          return { get: async () => ({ exists: false }), set: async () => {} };
        },
        where: (field, op, value) => ({
          where: (f2, op2, v2) => ({
            get: async () => {
              if (name === 'users' && field === 'dob_mmdd') {
                const docs = Object.entries(users)
                  .filter(([, u]) => u.dob_mmdd === value && u.whatsapp_consent === true)
                  .map(([uid, u]) => ({ id: uid, data: () => u }));
                return { empty: docs.length === 0, docs };
              }
              return { empty: true, docs: [] };
            },
          }),
          get: async () => {
            if (name === 'users' && field === 'dob_mmdd') {
              const docs = Object.entries(users)
                .filter(([, u]) => u.dob_mmdd === value && u.whatsapp_consent === true)
                .map(([uid, u]) => ({ id: uid, data: () => u }));
              return { empty: docs.length === 0, docs };
            }
            return { empty: true, docs: [] };
          },
        }),
        add: async (data) => {
          if (name === 'whatsapp_send_log') written.logs.push(data);
          return { id: 'new-log' };
        },
        orderBy: () => ({ get: async () => ({ docs: [] }) }),
      }),
    };
  }

  test('does nothing when automation is disabled', async () => {
    const db = makeDb({
      settings: { wa_birthday: { enabled: false } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, dob_mmdd: '10-15', name: 'Ravi' } },
    });
    await _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 0);
  });

  test('does nothing when no settings doc exists', async () => {
    const db = makeDb({ users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, dob_mmdd: '10-15' } } });
    await _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 0);
  });

  test('logs mock entry for a consented client with matching birthday', async () => {
    const db = makeDb({
      settings: { wa_birthday: { enabled: true, templateId: null, daysBefore: 0 } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, dob_mmdd: '10-15', name: 'Ravi' } },
    });
    await _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 1);
    assert.equal(db._written.logs[0].status, 'mock');
    assert.equal(db._written.logs[0].callerUid, 'system/sendBirthdayGreetings');
  });

  test('excludes opted-out users', async () => {
    const db = makeDb({
      settings: { wa_birthday: { enabled: true, daysBefore: 0 } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, whatsapp_opted_out: true, dob_mmdd: '10-15' } },
    });
    await _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 0);
  });

  test('excludes non-client role', async () => {
    const db = makeDb({
      settings: { wa_birthday: { enabled: true, daysBefore: 0 } },
      users: { 'u1': { role: 'admin', phone: '9876543210', whatsapp_consent: true, dob_mmdd: '10-15' } },
    });
    await _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 0);
  });

  test('skips duplicate when idempotency key already exists', async () => {
    const db = makeDb({
      settings: { wa_birthday: { enabled: true, daysBefore: 0 } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, dob_mmdd: '10-15', name: 'Ravi' } },
      idempotency: { 'birthday-u1-2026-10-15': true },
    });
    await _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 0);
  });

  test('atomic create(): second claim for same key is refused — no duplicate log', async () => {
    const db = makeDb({
      settings: { wa_birthday: { enabled: true, daysBefore: 0 } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, dob_mmdd: '10-15', name: 'Ravi' } },
    });
    // Run the handler twice concurrently to simulate a double-fire from Cloud Scheduler.
    // The second call encounters the key already written by the first and must not log.
    await Promise.all([
      _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z')),
      _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z')),
    ]);
    assert.equal(db._written.logs.length, 1, 'only one log entry should exist after two concurrent calls');
  });

  test('daysBefore=1 targets tomorrow birthday, not today', async () => {
    const db = makeDb({
      settings: { wa_birthday: { enabled: true, daysBefore: 1 } },
      users: {
        'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, dob_mmdd: '10-16', name: 'Ravi' },
        'u2': { role: 'client', phone: '9111222333', whatsapp_consent: true, dob_mmdd: '10-15', name: 'Priya' },
      },
    });
    // now = 2026-10-15 → target = 10-16
    await _birthdayHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 1);
    assert.ok(db._written.idempotency[0].id.includes('10-16'), 'key should reference 10-16');
  });
});

// ─── Festival handler mock mode ────────────────────────────────────────────────

describe('festivalHandler mock mode', () => {
  function makeDb({ festivalEvents = {}, users = {}, idempotency = {} } = {}) {
    const written = { logs: [], idempotency: [] };
    const idempotencyKeys = Object.keys(idempotency);

    return {
      _written: written,
      collection: (name) => ({
        doc: (id) => {
          if (name === 'settings' && id === 'whatsapp') {
            return { get: async () => ({ exists: false }) };
          }
          if (name === 'wa_templates') {
            return { get: async () => ({ exists: false }) };
          }
          if (name === 'whatsapp_idempotency') {
            return {
              get: async () => ({ exists: idempotencyKeys.includes(id) }),
              create: async (data) => {
                if (idempotencyKeys.includes(id)) {
                  const err = new Error('ALREADY_EXISTS');
                  err.code = 6;
                  throw err;
                }
                idempotencyKeys.push(id);
                written.idempotency.push({ id, ...data });
              },
              set: async (data) => { written.idempotency.push({ id, ...data }); },
            };
          }
          if (name === 'users') {
            const data = users[id];
            return {
              get: async () => ({ exists: data !== undefined, id, data: () => data || {} }),
              set: async () => {},
            };
          }
          return { get: async () => ({ exists: false }), set: async () => {} };
        },
        where: (field, op, value) => ({
          where: (f2, op2, v2) => ({
            get: async () => {
              if (name === 'wa_festival_events') {
                const docs = Object.entries(festivalEvents)
                  .filter(([, ev]) => ev.archived === false && ev.date === v2)
                  .map(([evId, ev]) => ({ id: evId, data: () => ev }));
                return { empty: docs.length === 0, size: docs.length, docs };
              }
              if (name === 'users' && f2 === 'whatsapp_consent') {
                const docs = Object.entries(users)
                  .filter(([, u]) => u.whatsapp_consent === true)
                  .map(([uid, u]) => ({ id: uid, data: () => u }));
                return { empty: docs.length === 0, docs };
              }
              return { empty: true, docs: [] };
            },
          }),
          get: async () => {
            if (name === 'users' && field === 'whatsapp_consent') {
              const docs = Object.entries(users)
                .filter(([, u]) => u.whatsapp_consent === true)
                .map(([uid, u]) => ({ id: uid, data: () => u }));
              return { empty: docs.length === 0, docs };
            }
            return { empty: true, docs: [] };
          },
        }),
        add: async (data) => {
          if (name === 'whatsapp_send_log') written.logs.push(data);
          return { id: 'new-log' };
        },
        orderBy: () => ({ get: async () => ({ docs: [] }) }),
      }),
    };
  }

  test('does nothing when no festival events match today', async () => {
    const db = makeDb({
      festivalEvents: { 'e1': { archived: false, date: '2026-11-01', name: 'Diwali', templateId: null } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, name: 'Ravi' } },
    });
    await _festivalHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 0);
  });

  test('sends mock message to consented client when festival matches today', async () => {
    const todayStr = '2026-10-15';
    const db = makeDb({
      festivalEvents: { 'e1': { archived: false, date: todayStr, name: 'Diwali', templateId: null } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, name: 'Ravi' } },
    });
    await _festivalHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 1);
    assert.equal(db._written.logs[0].status, 'mock');
    assert.equal(db._written.logs[0].callerUid, 'system/sendFestivalGreetings');
  });

  test('excludes opted-out users', async () => {
    const todayStr = '2026-10-15';
    const db = makeDb({
      festivalEvents: { 'e1': { archived: false, date: todayStr, name: 'Diwali', templateId: null } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, whatsapp_opted_out: true } },
    });
    await _festivalHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 0);
  });

  test('idempotency prevents double-send', async () => {
    const todayStr = '2026-10-15';
    const existingKey = 'festival-e1-u1-2026-10-15';
    const db = makeDb({
      festivalEvents: { 'e1': { archived: false, date: todayStr, name: 'Diwali', templateId: null } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, name: 'Ravi' } },
      idempotency: { [existingKey]: true },
    });
    await _festivalHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs.length, 0);
  });

  test('atomic create(): concurrent festival sends — only one log entry', async () => {
    const todayStr = '2026-10-15';
    const db = makeDb({
      festivalEvents: { 'e1': { archived: false, date: todayStr, name: 'Diwali', templateId: null } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, name: 'Ravi' } },
    });
    await Promise.all([
      _festivalHandler(null, db, new Date('2026-10-15T05:00:00Z')),
      _festivalHandler(null, db, new Date('2026-10-15T05:00:00Z')),
    ]);
    assert.equal(db._written.logs.length, 1, 'only one log entry despite two concurrent handler calls');
  });

  test('mock mode is read server-side (settings/whatsapp doc missing → mock=true)', async () => {
    // When settings/whatsapp doc is missing, isMockMode returns true.
    // The handler must NOT call Meta API even if credentials were somehow present.
    const todayStr = '2026-10-15';
    const db = makeDb({
      festivalEvents: { 'e1': { archived: false, date: todayStr, name: 'Test', templateId: null } },
      users: { 'u1': { role: 'client', phone: '9876543210', whatsapp_consent: true, name: 'X' } },
    });
    // No crash = confirms mock path was taken (live path would fail without real axios)
    await _festivalHandler(null, db, new Date('2026-10-15T05:00:00Z'));
    assert.equal(db._written.logs[0]?.status, 'mock');
  });
});
