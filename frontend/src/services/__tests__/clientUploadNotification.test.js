import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIENT_DOCUMENT_UPLOAD_TEMPLATE,
  buildClientUploadNotification,
  shouldNotifyClientUpload,
} from '../clientUploadNotification.js';

describe('client upload notification decision', () => {
  test('client upload is notified with the category payload', () => {
    assert.deepEqual(
      buildClientUploadNotification({ isAdmin: false, isSubAdmin: false, category: 'ownership' }),
      { template: 'client_document_uploaded', category: 'ownership' },
    );
  });

  test('admin upload is not notified', () => {
    assert.equal(shouldNotifyClientUpload({ isAdmin: true, isSubAdmin: false }), false);
    assert.equal(
      buildClientUploadNotification({ isAdmin: true, isSubAdmin: false, category: 'main_doc' }),
      null,
    );
  });

  test('subadmin upload is not notified', () => {
    assert.equal(shouldNotifyClientUpload({ isAdmin: false, isSubAdmin: true }), false);
    assert.equal(
      buildClientUploadNotification({ isAdmin: false, isSubAdmin: true, category: 'main_doc' }),
      null,
    );
  });

  test('admin and subadmin flags together are not notified', () => {
    assert.equal(
      buildClientUploadNotification({ isAdmin: true, isSubAdmin: true, category: 'main_doc' }),
      null,
    );
  });

  test('client payload never carries staff fields', () => {
    const payload = buildClientUploadNotification({
      isAdmin: false,
      isSubAdmin: false,
      category: 'site_plan_pdf',
      userId: 'admin1',
      title: 'Injected',
      message: 'Injected',
      type: 'system',
      link: '/admin/dashboard',
    });
    assert.deepEqual(payload, {
      template: CLIENT_DOCUMENT_UPLOAD_TEMPLATE,
      category: 'site_plan_pdf',
    });
  });

  test('client payload omits an undefined category', () => {
    assert.deepEqual(
      buildClientUploadNotification({ isAdmin: false, isSubAdmin: false }),
      { template: CLIENT_DOCUMENT_UPLOAD_TEMPLATE },
    );
  });

  test('client payload uses the created file id as idempotency key', () => {
    assert.deepEqual(
      buildClientUploadNotification({
        isAdmin: false,
        isSubAdmin: false,
        category: 'ownership',
        fileDocId: 'file123',
      }),
      {
        template: CLIENT_DOCUMENT_UPLOAD_TEMPLATE,
        category: 'ownership',
        idempotencyKey: 'client-upload:file123',
      },
    );
  });
});
