'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const secrets = require('../../secrets');
const { sendEmail } = require('../../email/sendEmail');

const REPO_ROOT = path.resolve(__dirname, '../../../..');
const FUNCTIONS_ROOT = path.resolve(__dirname, '../..');

for (const value of Object.values(secrets)) {
  const names = Array.isArray(value)
    ? value.map((secret) => secret.name)
    : [value.name];
  for (const name of names) {
    if (name && !process.env[name]) process.env[name] = 'test-fixture';
  }
}
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-surveyvault-config';

function names(group) {
  return group.map((secret) => secret.name).sort();
}

function endpointRegions(fn) {
  return [...(fn.__endpoint?.region || [])].sort();
}

function endpointSecrets(fn) {
  return (fn.__endpoint?.secretEnvironmentVariables || [])
    .map((secret) => secret.key)
    .sort();
}

describe('Firebase secret bindings', () => {
  test('send-only WhatsApp functions receive only the sending credentials', () => {
    assert.deepEqual(names(secrets.WHATSAPP_SEND_SECRETS), [
      'WHATSAPP_API_TOKEN',
      'WHATSAPP_PHONE_NUMBER_ID',
    ]);
  });

  test('webhook receives only the secrets required for verification, replies and AI', () => {
    assert.deepEqual(names(secrets.WHATSAPP_WEBHOOK_SECRETS), [
      'GEMINI_API_KEY',
      'WHATSAPP_API_TOKEN',
      'WHATSAPP_APP_SECRET',
      'WHATSAPP_PHONE_NUMBER_ID',
      'WHATSAPP_VERIFY_TOKEN',
    ]);
  });

  test('embedded signup receives only app credentials', () => {
    assert.deepEqual(names(secrets.WHATSAPP_SIGNUP_SECRETS), [
      'WHATSAPP_APP_ID',
      'WHATSAPP_APP_SECRET',
    ]);
  });

  test('email functions receive only email credentials', () => {
    assert.deepEqual(names(secrets.EMAIL_SECRETS), [
      'SENDER_API_KEY',
      'SMTP_PASSWORD',
    ]);
  });

  test('user status notifications receive WhatsApp, email and SMS credentials', () => {
    assert.deepEqual(names(secrets.USER_STATUS_SECRETS), [
      'FAST2SMS_API_KEY',
      'SENDER_API_KEY',
      'SMTP_PASSWORD',
      'WHATSAPP_API_TOKEN',
      'WHATSAPP_PHONE_NUMBER_ID',
    ]);
  });

  test('every export is a named secret param', () => {
    for (const [key, value] of Object.entries(secrets)) {
      if (!Array.isArray(value)) {
        assert.equal(value.name, key);
      }
    }
  });
});

describe('privileged configuration runtime behavior', () => {
  test('invalid email addresses are rejected before using email secrets', async () => {
    assert.equal(await sendEmail('not-an-email', 'Subject', '<b>Body</b>', 'general'), false);
  });
});

describe('Firestore indexes', () => {
  test('required WhatsApp composite indexes are present and valid JSON', () => {
    const raw = fs.readFileSync(
      path.join(REPO_ROOT, 'backend/firestore.indexes.json'),
      'utf8',
    );
    const parsed = JSON.parse(raw);

    const hasIndex = (collectionGroup, fields) => parsed.indexes.some((index) => (
      index.collectionGroup === collectionGroup
      && index.fields.length === fields.length
      && fields.every((field, i) => (
        index.fields[i].fieldPath === field.fieldPath
        && index.fields[i].order === field.order
      ))
    ));

    assert.equal(hasIndex('wa_templates', [
      { fieldPath: 'archived', order: 'ASCENDING' },
      { fieldPath: 'createdAt', order: 'DESCENDING' },
    ]), true);

    assert.equal(hasIndex('wa_festival_events', [
      { fieldPath: 'archived', order: 'ASCENDING' },
      { fieldPath: 'date', order: 'ASCENDING' },
    ]), true);
  });
});

describe('WhatsApp deployment configuration', () => {
  const REGION_MODULES = [
    'whatsapp/sendBirthdayGreetings',
    'whatsapp/sendFestivalGreetings',
    'whatsapp/reminders',
    'whatsapp/cleanupIdempotency',
    'users/onUserStatusChange',
  ];

  for (const modulePath of REGION_MODULES) {
    test(`${modulePath} deploys its functions to asia-south1`, () => {
      const functions = Object.values(require(path.join(FUNCTIONS_ROOT, modulePath)))
        .filter((value) => typeof value === 'function' && value.__endpoint);
      assert.ok(functions.length > 0);
      for (const fn of functions) {
        assert.deepEqual(endpointRegions(fn), ['asia-south1']);
      }
    });
  }

  test('template status sync binds the WhatsApp API token secret', () => {
    const { syncWATemplateStatus } = require(path.join(FUNCTIONS_ROOT, 'whatsapp/waTemplates'));
    assert.deepEqual(endpointRegions(syncWATemplateStatus), ['asia-south1']);
    assert.deepEqual(endpointSecrets(syncWATemplateStatus), ['WHATSAPP_API_TOKEN']);
  });
});
