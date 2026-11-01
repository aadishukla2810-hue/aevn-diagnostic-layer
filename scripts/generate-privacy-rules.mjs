import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(project, 'privacy-rules/rules.json'), 'utf8'));
if (manifest.schemaVersion !== 2) throw new Error('Unsupported privacy rule schema');
const seen = new Set();
for (const [kind, rules] of [['field', manifest.fieldRules], ['value', manifest.valueRules]]) {
  if (!Array.isArray(rules)) throw new Error(`Missing ${kind} rules`);
  for (const rule of rules) {
    if (!/^[A-Z][0-9]{2}\.[a-z0-9-]+$/.test(rule.id) || seen.has(rule.id))
      throw new Error(`Invalid or duplicate rule ID: ${rule.id}`);
    seen.add(rule.id);
    if (typeof rule.pattern !== 'string' || rule.pattern.includes('"#'))
      throw new Error(`Invalid pattern: ${rule.id}`);
    new RegExp(rule.pattern, rule.ignoreCase || kind === 'field' ? 'i' : '');
    if (kind === 'value' && !['none', 'payment-card', 'payment-card-labelled', 'aadhaar-labelled', 'phone-labelled', 'iban', 'us-ssn'].includes(rule.validator || 'none'))
      throw new Error(`Invalid validator: ${rule.id}`);
    if (kind === 'value' && (!Number.isInteger(rule.group ?? 0) || (rule.group ?? 0) < 0))
      throw new Error(`Invalid capture group: ${rule.id}`);
  }
}
if (!Array.isArray(manifest.fixtures) || manifest.fixtures.length !== manifest.valueRules.length ||
    new Set(manifest.fixtures.map(fixture => fixture.id)).size !== manifest.fixtures.length ||
    manifest.fixtures.some(fixture => !manifest.valueRules.some(rule => rule.id === fixture.id) ||
      typeof fixture.line !== 'string' || typeof fixture.value !== 'string' ||
      !fixture.line.includes(fixture.value))) {
  throw new Error('Every value rule needs one unique synthetic fixture');
}

const swift = `// Generated from privacy-rules/rules.json. Run node scripts/generate-privacy-rules.mjs.
// Values and matched text are never persisted here.
enum PrivacyRuleDefinitions {
    static let version = ${manifest.schemaVersion}
    static let fieldRules: [(id: String, pattern: String)] = [
${manifest.fieldRules.map(rule => `        ("${rule.id}", #"${rule.pattern}"#)`).join(',\n')}
    ]
    static let valueRules: [(id: String, pattern: String, group: Int, validator: String, ignoreCase: Bool)] = [
${manifest.valueRules.map(rule => `        ("${rule.id}", #"${rule.pattern}"#, ${rule.group ?? 0}, "${rule.validator || 'none'}", ${Boolean(rule.ignoreCase)})`).join(',\n')}
    ]
    static let testFixtures: [(id: String, line: String, value: String)] = [
${manifest.fixtures.map(fixture => `        (${JSON.stringify(fixture.id)}, ${JSON.stringify(fixture.line)}, ${JSON.stringify(fixture.value)})`).join(',\n')}
    ]
}
`;
const js = `// Generated from privacy-rules/rules.json. Run node scripts/generate-privacy-rules.mjs.
export const PRIVACY_RULE_VERSION = ${manifest.schemaVersion};
export const FIELD_RULES = Object.freeze([
${manifest.fieldRules.map(rule => `  Object.freeze({ id: ${JSON.stringify(rule.id)}, pattern: new RegExp(${JSON.stringify(rule.pattern)}, 'i') })`).join(',\n')}
]);
`;

let stale = false;
for (const [name, content] of [
  ['observer-macos/Sources/AEVNObserver/GeneratedPrivacyRules.swift', swift],
  ['browser-extension/generated-privacy-rules.js', js]
]) {
  const target = path.join(project, name);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
      console.error(`Stale generated privacy rules: ${name}`);
      stale = true;
    }
  } else fs.writeFileSync(target, content);
}
if (stale) process.exitCode = 1;
else console.log(`Privacy rules: ${manifest.fieldRules.length} field rules, ${manifest.valueRules.length} value rules, version ${manifest.schemaVersion}`);
