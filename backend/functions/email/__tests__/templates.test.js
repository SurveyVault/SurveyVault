'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const templates = require('../templates');

const PAYLOAD = '<script>alert("x" & \'y\')</script>';

describe('email template escaping', () => {
  test('escapeHtml escapes markup, quotes, and ampersands', () => {
    assert.equal(
      templates.escapeHtml(PAYLOAD),
      '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;',
    );
    assert.equal(templates.escapeHtml(null), '');
    assert.equal(templates.escapeHtml(42), '42');
  });

  test('request templates escape request numbers and reasons', () => {
    const approved = templates.requestApprovedTemplate(PAYLOAD);
    const rejected = templates.requestRejectedTemplate(PAYLOAD, PAYLOAD);
    const blocked = templates.accountBlockedTemplate(PAYLOAD);
    const completed = templates.surveyCompletedTemplate(PAYLOAD);

    for (const html of [approved, rejected, blocked, completed]) {
      assert.doesNotMatch(html, /<script>/);
      assert.match(html, /&lt;script&gt;/);
      assert.match(html, /&quot;x&quot;/);
      assert.match(html, /&#39;y&#39;/);
      assert.match(html, /&amp;/);
    }
  });

  test('payment and invoice templates escape amounts, labels, and names', () => {
    const payment = templates.paymentSuccessTemplate(PAYLOAD, PAYLOAD);
    const invoice = templates.invoiceGeneratedTemplate(PAYLOAD, PAYLOAD, PAYLOAD, true);

    for (const html of [payment, invoice]) {
      assert.doesNotMatch(html, /<script>/);
      assert.match(html, /₹&lt;script&gt;/);
      assert.match(html, /&lt;script&gt;/);
      assert.match(html, /&quot;/);
      assert.match(html, /&#39;/);
      assert.match(html, /&amp;/);
    }
  });

  test('welcome, files, and otp templates escape their string values', () => {
    const htmls = [
      templates.welcomeTemplate(PAYLOAD),
      templates.filesAddedTemplate(PAYLOAD, PAYLOAD),
      templates.otpTemplate(PAYLOAD),
    ];

    for (const html of htmls) {
      assert.doesNotMatch(html, /<script>/);
      assert.match(html, /&lt;script&gt;/);
      assert.match(html, /&quot;/);
      assert.match(html, /&#39;/);
      assert.match(html, /&amp;/);
    }
  });
});
