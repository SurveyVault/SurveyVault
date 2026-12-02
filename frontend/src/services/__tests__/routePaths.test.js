import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_REQUESTS_PATH } from '../routePaths.js';

describe('admin requests route path', () => {
  test('uses the canonical admin requests path', () => {
    assert.equal(ADMIN_REQUESTS_PATH, '/admin/requests');
  });

  test('does not use the legacy service-requests path', () => {
    assert.notEqual(ADMIN_REQUESTS_PATH, '/admin/service-requests');
  });
});
