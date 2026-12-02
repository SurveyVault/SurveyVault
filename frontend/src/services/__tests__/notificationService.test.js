import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildNotificationCallablePayload } from '../notificationPayload.js';

describe('notification callable payload', () => {
  test('forwards staff notification fields unchanged', () => {
    assert.deepEqual(
      buildNotificationCallablePayload({
        userId: 'client1',
        title: 'Title',
        message: 'Message',
        type: 'file_uploaded',
        link: '/client/vault',
      }),
      {
        userId: 'client1',
        title: 'Title',
        message: 'Message',
        type: 'file_uploaded',
        link: '/client/vault',
      },
    );
  });

  test('forwards client self-template fields without recipient injection', () => {
    assert.deepEqual(
      buildNotificationCallablePayload({
        template: 'client_document_uploaded',
        category: 'ownership',
        userId: 'admin1',
        title: 'Injected',
      }),
      {
        template: 'client_document_uploaded',
        category: 'ownership',
      },
    );
  });

  test('omits an undefined category from self-template payloads', () => {
    assert.deepEqual(
      buildNotificationCallablePayload({ template: 'client_document_uploaded' }),
      { template: 'client_document_uploaded' },
    );
  });

  test('strips all staff fields from self-template payloads', () => {
    assert.deepEqual(
      buildNotificationCallablePayload({
        template: 'client_document_uploaded',
        category: 'ownership',
        userId: 'admin1',
        title: 'Injected',
        message: 'Injected',
        type: 'system',
        link: '/admin/dashboard',
      }),
      { template: 'client_document_uploaded', category: 'ownership' },
    );
  });
});
