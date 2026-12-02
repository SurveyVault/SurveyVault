'use strict';
/**
 * Unit tests for template validation, approval enforcement and payload building.
 * Run with: node --test whatsapp/__tests__/templates.test.js
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const {
  validateTemplateDefinition,
  assertTemplateSendable,
  buildTemplatePayload,
  buildTextPayload,
  slugifyTemplateName,
  validateLanguage,
  getGraphApiVersion,
  graphUrl,
  DEFAULT_GRAPH_VERSION,
} = require('../waShared');

const { _metaNameFor, _validateTemplate, _VALID_META_STATUSES } = require('../waTemplates');

describe('template validation', () => {
  test('accepts a valid template definition', () => {
    assert.doesNotThrow(() => validateTemplateDefinition({
      name: 'Invoice Reminder',
      body: 'Hello {{name}}, your invoice is due.',
      category: 'transactional',
      language: 'en',
      metaName: 'invoice_reminder',
    }));
  });

  test('lowercases and slugifies explicit meta names', () => {
    assert.equal(_metaNameFor('Invoice Reminder', 'Invoice_Reminder'), 'invoice_reminder');
  });

  test('defaults meta name to a slug', () => {
    assert.equal(_metaNameFor('Invoice Reminder'), 'invoice_reminder');
    assert.equal(slugifyTemplateName('123 Offer'), 't_123_offer');
  });

  test('rejects an invalid explicit meta name', () => {
    assert.throws(() => _metaNameFor('Invoice', 'Invoice-Reminder'), /lowercase letters/);
  });

  test('rejects missing name/body/category and bad language', () => {
    assert.throws(() => _validateTemplate({ name: '', body: 'hello world', category: 'utility' }));
    assert.throws(() => _validateTemplate({ name: 'ok', body: '', category: 'utility' }));
    assert.throws(() => _validateTemplate({ name: 'ok', body: 'hello world', category: 'other' }));
    assert.throws(() => _validateTemplate({
      name: 'ok', body: 'hello world', category: 'utility', language: 'english',
    }));
    assert.equal(validateLanguage('en_US'), true);
    assert.equal(validateLanguage('en'), true);
    assert.equal(validateLanguage('EN_us'), false);
  });

  test('exposes Meta approval statuses and never accepts arbitrary values', () => {
    assert.deepEqual(_VALID_META_STATUSES, ['draft', 'pending', 'approved', 'rejected']);
  });
});

describe('approval enforcement', () => {
  const approved = {
    name: 'Reminder',
    metaName: 'reminder',
    language: 'en_US',
    body: 'Hi {{name}}',
    variables: ['name'],
    metaStatus: 'approved',
  };

  test('live sends require approved templates', () => {
    assert.doesNotThrow(() => assertTemplateSendable(approved, { requireApproved: true }));
    assert.throws(
      () => assertTemplateSendable({ ...approved, metaStatus: 'pending' }, { requireApproved: true }),
      /not approved/,
    );
  });

  test('mock sends may use drafts but archived templates are always rejected', () => {
    assert.doesNotThrow(() => assertTemplateSendable({ ...approved, metaStatus: 'draft' }));
    assert.throws(() => assertTemplateSendable({ ...approved, archived: true }), /archived/);
  });

  test('templates must be present', () => {
    assert.throws(() => assertTemplateSendable(null), /template is required/);
  });
});

describe('payload building', () => {
  test('builds a text payload and rejects empty or oversized bodies', () => {
    assert.deepEqual(buildTextPayload('919876543210', ' Hello '), {
      messaging_product: 'whatsapp',
      to: '919876543210',
      type: 'text',
      text: { body: 'Hello' },
    });
    assert.throws(() => buildTextPayload('919876543210', '   '), /must not be empty/);
    assert.throws(() => buildTextPayload('919876543210', 'x'.repeat(1025)), /must not exceed/);
  });

  test('builds a template payload with ordered parameters', () => {
    const payload = buildTemplatePayload('919876543210', {
      name: 'Reminder',
      metaName: 'reminder',
      language: 'en_US',
      body: 'Hi {{name}}, invoice {{invoice_id}} is due.',
      variables: ['name', 'invoice_id'],
      metaStatus: 'approved',
    }, { invoice_id: 'INV-1', name: 'Ravi' });

    assert.equal(payload.type, 'template');
    assert.equal(payload.template.name, 'reminder');
    assert.equal(payload.template.language.code, 'en_US');
    assert.deepEqual(payload.template.components, [{
      type: 'body',
      parameters: [
        { type: 'text', text: 'Ravi' },
        { type: 'text', text: 'INV-1' },
      ],
    }]);
  });

  test('rejects missing template parameters', () => {
    assert.throws(() => buildTemplatePayload('919876543210', {
      name: 'Reminder',
      metaName: 'reminder',
      language: 'en',
      body: 'Hi {{name}}',
      variables: ['name'],
      metaStatus: 'approved',
    }, {}), /requires parameter "name"/);
  });
});

describe('Graph API versioning', () => {
  test('defaults to v25.0 and builds Graph URLs', () => {
    const previous = process.env.WHATSAPP_GRAPH_API_VERSION;
    delete process.env.WHATSAPP_GRAPH_API_VERSION;
    assert.equal(getGraphApiVersion(), DEFAULT_GRAPH_VERSION);
    assert.equal(getGraphApiVersion(), 'v25.0');
    assert.equal(
      graphUrl('123/messages'),
      'https://graph.facebook.com/v25.0/123/messages',
    );
    if (previous !== undefined) process.env.WHATSAPP_GRAPH_API_VERSION = previous;
  });

  test('falls back to the default for malformed overrides', () => {
    const previous = process.env.WHATSAPP_GRAPH_API_VERSION;
    process.env.WHATSAPP_GRAPH_API_VERSION = 'latest';
    assert.equal(getGraphApiVersion(), 'v25.0');
    process.env.WHATSAPP_GRAPH_API_VERSION = 'v27.0';
    assert.equal(getGraphApiVersion(), 'v27.0');
    if (previous === undefined) delete process.env.WHATSAPP_GRAPH_API_VERSION;
    else process.env.WHATSAPP_GRAPH_API_VERSION = previous;
  });
});
