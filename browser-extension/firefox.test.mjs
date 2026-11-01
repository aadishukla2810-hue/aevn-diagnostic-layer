import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const manifest = JSON.parse(readFileSync(new URL('../firefox-extension/manifest.json', import.meta.url)));
const chromium = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url)));

test('Firefox uses its fixed add-on identity and the same least-privilege permissions', () => {
  assert.equal(manifest.browser_specific_settings.gecko.id, 'workflow-signals@aevn.ai');
  assert.equal(manifest.background.type, 'module');
  assert.deepEqual(manifest.permissions, chromium.permissions);
  assert.deepEqual(manifest.host_permissions, chromium.host_permissions);
  assert.deepEqual(manifest.content_scripts, chromium.content_scripts);
  assert.equal(manifest.version, chromium.version);
});

let onMessage;
let captures = 0;
globalThis.browser = {
  runtime: {
    id: 'workflow-signals@aevn.ai',
    onInstalled: { addListener() {} }, onStartup: { addListener() {} },
    onMessage: { addListener(callback) { onMessage = callback; } },
    sendNativeMessage: async (_host, message) => message.kind === 'ping'
      ? { ok: true, recording: true } : { ok: true }
  },
  storage: { local: { get: async () => ({ blockedOrigins: [] }) } },
  contextMenus: { create() {}, onClicked: { addListener() {} } },
  tabs: {
    onActivated: { addListener() {} }, onUpdated: { addListener() {} },
    query: async () => [{ id: 7, url: 'https://work.example/invoices' }],
    sendMessage: async (_id, message) => message.kind === 'mask-snapshot' ? {ok:true,token:'stable',viewport:[1280,720],rects:[[10,20,80,35]]} : {ok:true},
    captureVisibleTab: async () => { captures++; return 'data:image/jpeg;base64,/9j/'; }
  },
  windows: { onFocusChanged: { addListener() {} }, get: async () => ({ focused: true }) }
};
await import('./background.js?firefox');

const capture = (url) => new Promise((resolve) => onMessage(
  { kind: 'capture', version: 2, siteHost: 'work.example', viewport: [1280, 720], rects: [] },
  { id: 'workflow-signals@aevn.ai', url, frameId: 0, tab: { id: 7, windowId: 3 } }, resolve
));

test('Firefox uses the same default-included site guard', async () => {
  assert.equal((await capture('https://work.example/invoices')).ok, true);
  assert.equal(captures, 1);
  assert.equal((await capture('https://other.example/invoices')).ok, false);
  assert.equal(captures, 1);
});
