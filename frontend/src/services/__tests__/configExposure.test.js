import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isAllowedFacebookOrigin } from '../whatsappOrigins.js';

describe('Embedded Signup origin validation', () => {
  test('accepts exact trusted Meta origins', () => {
    assert.equal(isAllowedFacebookOrigin('https://www.facebook.com'), true);
    assert.equal(isAllowedFacebookOrigin('https://web.facebook.com'), true);
    assert.equal(isAllowedFacebookOrigin('https://m.facebook.com'), true);
    assert.equal(isAllowedFacebookOrigin('https://facebook.com'), true);
  });

  test('rejects lookalike and embedded origins', () => {
    assert.equal(isAllowedFacebookOrigin('https://evil.example'), false);
    assert.equal(isAllowedFacebookOrigin('https://www.facebook.com.evil.example'), false);
    assert.equal(isAllowedFacebookOrigin('https://www.facebook.com@evil.example'), false);
    assert.equal(isAllowedFacebookOrigin('http://www.facebook.com'), false);
  });
});

describe('frontend privileged configuration exposure', () => {
  test('build-time environment does not define removed privileged keys', async () => {
    const raw = await readFile(new URL('../../../.env.local', import.meta.url), 'utf8');
    const env = Object.fromEntries(
      raw.split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#') && line.includes('='))
        .map((line) => {
          const separator = line.indexOf('=');
          return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
        }),
    );

    assert.equal(env.VITE_GEMINI_API_KEY, undefined);
    assert.equal(env.VITE_PIN_SALT, undefined);
    assert.equal(env.VITE_SENDER_API_KEY, undefined);
  });
});
