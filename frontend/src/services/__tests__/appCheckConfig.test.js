import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldInitializeWebAppCheck } from '../appCheckConfig.js';

test('web App Check initializes only for browser web clients with a configured site key', () => {
  assert.equal(shouldInitializeWebAppCheck({
    isNativePlatform: false,
    siteKey: 'site-key',
    isBrowser: true,
  }), true);
});

test('web App Check is skipped for native clients', () => {
  assert.equal(shouldInitializeWebAppCheck({
    isNativePlatform: true,
    siteKey: 'site-key',
    isBrowser: true,
  }), false);
});

test('web App Check is skipped when no site key is configured', () => {
  assert.equal(shouldInitializeWebAppCheck({
    isNativePlatform: false,
    siteKey: '',
    isBrowser: true,
  }), false);
});

test('web App Check is skipped outside a browser', () => {
  assert.equal(shouldInitializeWebAppCheck({
    isNativePlatform: false,
    siteKey: 'site-key',
    isBrowser: false,
  }), false);
});
