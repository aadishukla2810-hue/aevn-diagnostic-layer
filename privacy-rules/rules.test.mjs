import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { FIELD_RULES, PRIVACY_RULE_VERSION } from '../browser-extension/generated-privacy-rules.js';
import { isSensitiveField } from '../browser-extension/signals.js';

const manifest = JSON.parse(fs.readFileSync(new URL('./rules.json', import.meta.url), 'utf8'));

test('the versioned manifest and generated browser fields agree', () => {
  assert.equal(PRIVACY_RULE_VERSION, manifest.schemaVersion);
  assert.deepEqual(FIELD_RULES.map(rule => rule.id), manifest.fieldRules.map(rule => rule.id));
  assert.equal(new Set(manifest.valueRules.map(rule => rule.id)).size, manifest.valueRules.length);
  assert.deepEqual(new Set(manifest.fixtures.map(fixture => fixture.id)),
    new Set(manifest.valueRules.map(rule => rule.id)));
});

test('the field library protects specific credential, payment, and identity controls', () => {
  for (const name of [
    'current_password', 'apiKey', 'verification_code', 'client_secret',
    'webhook_signing_key', 'credit_card_number', 'cvv', 'bank_account',
    'routing_number', 'passport_number', 'driver_license_number', 'ssn',
    'security_answer', 'oauth_refresh_token', 'aadhaar_number',
    'aadhar_no', 'mobile_number', 'phone_number', 'contact_phone'
  ]) assert.equal(isSensitiveField({ name }), true, name);
  assert.equal(isSensitiveField({ name: 'mobile' }), true);
  assert.equal(isSensitiveField({ type: 'tel' }), true);
  assert.equal(isSensitiveField({ autocomplete: 'tel-national' }), true);
});

test('ordinary workflow fields do not trigger sensitive-field masks', () => {
  for (const name of [
    'invoice_status', 'order_number', 'account_number_of_orders',
    'secretary_name', 'pin_location', 'customer_email', 'project_name',
    'medical_record_number', 'contact_person', 'mobile_plan'
  ]) assert.equal(isSensitiveField({ name }), false, name);
});

test('browser packages expose the generated rule module', () => {
  for (const file of ['../browser-extension/manifest.json', '../firefox-extension/manifest.json']) {
    const extension = JSON.parse(fs.readFileSync(new URL(file, import.meta.url), 'utf8'));
    assert.ok(extension.web_accessible_resources.some(entry =>
      entry.resources.includes('generated-privacy-rules.js')));
  }
});
