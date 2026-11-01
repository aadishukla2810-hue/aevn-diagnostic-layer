// This module is intentionally independent of Chrome and the DOM so the
// privacy boundary can be exercised without loading a private page.
import { FIELD_RULES } from './generated-privacy-rules.js';
export const ACTIONS = Object.freeze(['page_view', 'control_activated', 'form_submitted', 'field_changed']);
export const CONTROLS = Object.freeze(['navigation', 'button', 'link', 'form', 'field']);
export const OBJECTS = Object.freeze([
  'invoice', 'purchase_order', 'order', 'inventory', 'return', 'quote',
  'schedule', 'customer', 'project', 'task', 'report', 'expense', 'payment',
  'shipment', 'document', 'workflow', 'unknown'
]);
export const VERBS = Object.freeze([
  'view', 'create', 'edit', 'save', 'submit', 'approve', 'reject', 'send',
  'search', 'filter', 'upload', 'download', 'delete', 'assign', 'complete', 'unknown'
]);

const objectPatterns = [
  [/purchase[\s_-]*order|\bpo\b/i, 'purchase_order'],
  [/\binvoice\b/i, 'invoice'], [/\binventory\b|\bstock\b/i, 'inventory'],
  [/\breturn\b|\brefund\b/i, 'return'], [/\bquote\b|\bestimate\b/i, 'quote'],
  [/\bschedul\w*\b|\bcalendar\b/i, 'schedule'],
  [/\bcustomer\b|\bclient\b/i, 'customer'], [/\bproject\b/i, 'project'],
  [/\btask\b|\btodo\b/i, 'task'], [/\breport\b|\banalytic\w*\b/i, 'report'],
  [/\bexpense\b|\breceipt\b/i, 'expense'], [/\bpayment\b|\bpayout\b/i, 'payment'],
  [/\bshipment\b|\bshipping\b|\bdelivery\b/i, 'shipment'],
  [/\bdocument\b|\bfile\b/i, 'document'], [/\bworkflow\b|\bprocess\b/i, 'workflow'],
  [/\border\b/i, 'order']
];
const verbPatterns = [
  [/\bapprov\w*\b/i, 'approve'], [/\breject\w*\b|\bdecline\b/i, 'reject'],
  [/\bsubmit\w*\b/i, 'submit'], [/\bupload\w*\b|\battach\w*\b/i, 'upload'],
  [/\bdownload\w*\b|\bexport\w*\b/i, 'download'],
  [/\bdelete\w*\b|\bremove\w*\b/i, 'delete'],
  [/\bassign\w*\b/i, 'assign'], [/\bcomplet\w*\b|\bdone\b/i, 'complete'],
  [/\bcreat\w*\b|\bnew\b|\badd\b/i, 'create'],
  [/\bedit\w*\b|\bupdat\w*\b/i, 'edit'], [/\bsave\w*\b/i, 'save'],
  [/\bsend\w*\b|\bemail\w*\b/i, 'send'],
  [/\bsearch\w*\b|\bfind\b/i, 'search'], [/\bfilter\w*\b/i, 'filter'],
  [/\bview\w*\b|\bopen\w*\b/i, 'view']
];
const sensitive = /password|passphrase|secret|api[\s_-]*(?:key|token)|access[\s_-]*token|credential|private[\s_-]*key|recovery|backup[\s_-]*code|seed[\s_-]*phrase|mnemonic|one[\s_-]*time|verification[\s_-]*code|otp|2fa|mfa|cvv|cvc|credit[\s_-]*card|card[\s_-]*number|social[\s_-]*security|ssn|bank[\s_-]*account|routing[\s_-]*number|iban/i;
const sensitiveAutocomplete = /^(?:cc-|one-time-code|current-password|new-password|username|email|tel(?:-|$))/i;
export function isSensitiveField(metadata) {
  const { type = '', autocomplete = '', name = '', id = '', placeholder = '', ariaLabel = '' } = metadata || {};
  return ['password', 'tel', 'email'].includes(type.toLowerCase()) || autocomplete.split(/\s+/).some(part => sensitiveAutocomplete.test(part)) ||
    [name, id, placeholder, ariaLabel].some(part => /^(?:mobile|cell|cellular|phone|telephone|tel)$/i.test(part.trim())) ||
    [name, id, placeholder, ariaLabel].some(part => /\b(?:e[ -]?mail|user[ -]?name|account[ -]?email)\b/i.test(part)) ||
    FIELD_RULES.some(rule => rule.pattern.test(
      [name, id, placeholder, ariaLabel].join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ')));
}

export function classifyObject(hint) {
  if (sensitive.test(hint || '')) return 'unknown';
  return objectPatterns.find(([pattern]) => pattern.test(hint || ''))?.[1] || 'unknown';
}

export function classifyVerb(hint) {
  if (sensitive.test(hint || '')) return 'unknown';
  return verbPatterns.find(([pattern]) => pattern.test(hint || ''))?.[1] || 'unknown';
}

export function makeSignal({ siteHost, action, control, hint = '', routeHint = '' }) {
  if (!ACTIONS.includes(action) || !CONTROLS.includes(control)) return null;
  if (!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(siteHost || '')) return null;
  // Neither hint nor routeHint is copied into the return value. The caller
  // never reads field values, page body text, full URLs, or titles.
  const object = classifyObject(`${hint} ${routeHint}`);
  const verb = classifyVerb(hint);
  if (action !== 'page_view' && object === 'unknown' && verb === 'unknown') return null;
  return Object.freeze({
    version: 1,
    kind: 'event',
    siteHost,
    action,
    control,
    object,
    verb
  });
}
