'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { isAllowedNotificationLink } = require('../notificationLinks');

describe('notification route validation', () => {
  test('allows supported local routes', () => {
    [
      '/',
      '/client/vault',
      '/client/invoice',
      '/client/requests',
      '/admin/requests',
      '/subadmin/requests',
      '/pay/INV-26-001',
      '/invoice/INV-26-001',
    ].forEach((link) => {
      assert.equal(isAllowedNotificationLink(link), true, link);
    });
  });

  test('rejects legacy, external, and malformed routes', () => {
    [
      '/vault',
      '/wallet',
      '/payments',
      '/request/REQ-26-001',
      'https://example.com',
      '//example.com',
      '/client/vault?next=https://example.com',
      '/client\\vault',
      '/client/vault\u0000',
      '/admin/requests/@evil',
    ].forEach((link) => {
      assert.equal(isAllowedNotificationLink(link), false, link);
    });
  });
});
