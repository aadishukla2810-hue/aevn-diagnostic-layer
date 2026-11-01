import assert from 'node:assert/strict';
import test from 'node:test';
import { observesSite, supportedOrigin } from './site-policy.js';

test('HTTPS work sites are included by default and exclusions are exact origins', () => {
  assert.equal(observesSite('https://work.example/invoices'), true);
  assert.equal(observesSite('https://work.example/invoices', ['https://work.example']), false);
  assert.equal(observesSite('https://other.example', ['https://work.example']), true);
  assert.equal(supportedOrigin('http://localhost:3000/test'), 'http://localhost:3000');
});

test('internal pages and non-local insecure sites stay outside browser capture', () => {
  for (const url of ['chrome://extensions', 'arc://settings', 'file:///tmp/test.html',
                     'http://work.example/invoices', 'not a URL']) {
    assert.equal(observesSite(url), false);
  }
});
