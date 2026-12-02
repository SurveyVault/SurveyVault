import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { completeDocumentUpload, notifyDocumentUpload } from '../documentUploadFlow.js';

describe('document upload completion flow', () => {
  test('notifies only after the file record is created', async () => {
    const calls = [];
    const createFileRecord = async () => {
      calls.push('create');
      return { id: 'file123' };
    };
    const createNotification = async () => {
      calls.push('notify');
      return { ok: true };
    };

    const result = await completeDocumentUpload({
      file: { category: 'ownership' },
      uploader: { isAdmin: false, isSubAdmin: false, createNotification },
      createFileRecord,
    });

    assert.deepEqual(calls, ['create', 'notify']);
    assert.equal(result.fileDocId, 'file123');
    assert.deepEqual(result.notification, {
      notified: true,
      idempotencyKey: 'client-upload:file123',
    });
  });

  test('passes the created file id into the notification payload', async () => {
    const payloads = [];
    await completeDocumentUpload({
      file: { category: 'site_plan_pdf' },
      uploader: {
        isAdmin: false,
        isSubAdmin: false,
        createNotification: async (payload) => payloads.push(payload),
      },
      createFileRecord: async () => ({ id: 'file456' }),
    });

    assert.equal(payloads.length, 1);
    assert.equal(payloads[0].template, 'client_document_uploaded');
    assert.equal(payloads[0].category, 'site_plan_pdf');
    assert.equal(payloads[0].idempotencyKey, 'client-upload:file456');
  });

  test('does not notify staff uploads', async () => {
    let notified = false;
    const result = await completeDocumentUpload({
      file: { category: 'ownership' },
      uploader: {
        isAdmin: true,
        isSubAdmin: false,
        createNotification: async () => { notified = true; },
      },
      createFileRecord: async () => ({ id: 'file789' }),
    });

    assert.equal(notified, false);
    assert.deepEqual(result.notification, { notified: false });
  });

  test('does not notify when file creation fails', async () => {
    let notified = false;
    await assert.rejects(
      completeDocumentUpload({
        file: { category: 'ownership' },
        uploader: {
          isAdmin: false,
          isSubAdmin: false,
          createNotification: async () => { notified = true; },
        },
        createFileRecord: async () => { throw new Error('write denied'); },
      }),
      /write denied/,
    );
    assert.equal(notified, false);
  });

  test('marks notification failures distinctly from upload failures', async () => {
    let recorded = false;
    await assert.rejects(
      completeDocumentUpload({
        file: { category: 'ownership' },
        uploader: {
          isAdmin: false,
          isSubAdmin: false,
          createNotification: async () => { throw new Error('callable unavailable'); },
        },
        createFileRecord: async () => { recorded = true; return { id: 'file999' }; },
      }),
      (error) => error.message === 'callable unavailable' && error.notificationFailed === true,
    );
    assert.equal(recorded, true);
  });

  test('repeated completion attempts use the same idempotency key', async () => {
    const keys = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await notifyDocumentUpload({
        fileDocId: 'retry-file',
        isAdmin: false,
        isSubAdmin: false,
        category: 'ownership',
        createNotification: async (payload) => keys.push(payload.idempotencyKey),
      });
    }
    assert.deepEqual(keys, ['client-upload:retry-file', 'client-upload:retry-file']);
  });
});
