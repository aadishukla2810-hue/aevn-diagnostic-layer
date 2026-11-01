import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyObject, classifyVerb, isSensitiveField, makeSignal } from './signals.js';

test('a workflow control becomes fixed categories without retaining its label or route', () => {
  const signal = makeSignal({
    siteHost: 'work.example.com', action: 'control_activated', control: 'button',
    hint: 'Approve purchase order PO-884 for Jane Doe', routeHint: '/orders/PO-884'
  });
  assert.deepEqual(signal, {
    version: 1, kind: 'event', siteHost: 'work.example.com',
    action: 'control_activated', control: 'button', object: 'purchase_order', verb: 'approve'
  });
  assert.doesNotMatch(JSON.stringify(signal), /Jane|PO-884|\/orders/);
});

test('password, email, token, one-time code, and card fields are private', () => {
  for (const metadata of [
    { type: 'password' }, { type: 'email' }, { autocomplete: 'username' },
    { autocomplete: 'cc-number' },
    { autocomplete: 'one-time-code' }, { name: 'api_token' },
    { placeholder: 'Credit card number' },
    { ariaLabel: 'Bank account' }, { placeholder: 'Verification code' },
    { ariaLabel: 'Email or phone' }
  ]) assert.equal(isSensitiveField(metadata), true);
  assert.equal(isSensitiveField({ name: 'invoice_status' }), false);
});

test('sensitive labels cannot become workflow detail', () => {
  assert.equal(classifyObject('Approve API key for invoice'), 'unknown');
  assert.equal(classifyVerb('Save password'), 'unknown');
  assert.equal(classifyObject('Approve bank account for invoice'), 'unknown');
  assert.equal(makeSignal({ siteHost: 'work.example.com', action: 'bogus', control: 'button' }), null);
  assert.equal(makeSignal({ siteHost: 'work.example.com/path', action: 'page_view', control: 'navigation' }), null);
  assert.equal(makeSignal({ siteHost: 'work.example.com', action: 'control_activated', control: 'button', hint: 'Continue' }), null);
});


test('masking uses field semantics instead of matching harmless substrings', () => {
  assert.equal(isSensitiveField({name:'author'}), false);
  assert.equal(isSensitiveField({name:'secretary_name'}), false);
  assert.equal(isSensitiveField({name:'apiKey'}), true);
  assert.equal(isSensitiveField({autocomplete:'section-payment cc-number'}), true);
});
