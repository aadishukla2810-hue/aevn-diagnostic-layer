import assert from 'node:assert/strict';
import test from 'node:test';

let onMessage;
let onContextClick;
let onInstalled;
let captureCount = 0;
const contextMenus = [];
const nativeMessages = [];
let activeTab = { id: 7, url: 'https://work.example/invoices' };
let blockedOrigins = [];
let recording = true;
// Arc can expose a partial `browser` namespace. Chromium's full `chrome`
// namespace must still be selected for native messaging.
globalThis.browser = {};
globalThis.chrome = {
  runtime: {
    id: 'test-extension',
    onInstalled: { addListener(callback) { onInstalled = callback; } },
    onStartup: { addListener() {} },
    onMessage: { addListener(callback) { onMessage = callback; } },
    sendNativeMessage: async (_host, message) => {
      nativeMessages.push(message);
      return message.kind === 'ping' ? { ok: true, recording } : { ok: true };
    }
  },
  storage: { local: { get: async () => ({ blockedOrigins }), set: async ({ blockedOrigins: next }) => { blockedOrigins = next; } } },
  contextMenus: {
    create: (menu) => contextMenus.push(menu),
    onClicked: { addListener(callback) { onContextClick = callback; } }
  },
  tabs: {
    onActivated: { addListener() {} }, onUpdated: { addListener() {} },
    query: async () => [activeTab],
    sendMessage: async (_id, message) => message.kind === 'mask-snapshot' ? {ok:true,token:'stable',viewport:[1280,720],rects:[[10,20,80,35]]} : {ok:true},
    captureVisibleTab: async () => { captureCount++; return 'data:image/jpeg;base64,/9j/'; }
  },
  windows: { onFocusChanged: { addListener() {} }, get: async () => ({ focused: true }) }
};
await import('./background.js');
onInstalled();

const capture = (siteHost, senderURL = 'https://work.example/invoices') => new Promise((resolve) => {
  onMessage({ kind: 'capture', version: 2, siteHost, viewport: [1280, 720], rects: [[10, 20, 80, 35]] },
    { id: 'test-extension', url: senderURL, frameId: 0, tab: { id: 7, windowId: 3 } }, resolve);
});

test('an active work tab is included by default without a site approval', async () => {
  assert.equal((await capture('work.example')).ok, true);
  assert.equal(captureCount, 1);
  assert.equal(nativeMessages.find((message) => message.kind === 'frame').kind, 'frame');
  assert.deepEqual(nativeMessages.find((message) => message.kind === 'frame').rects, [[10, 20, 80, 35]]);
  assert.equal((await capture('other.example')).ok, false);
  assert.equal(captureCount, 1);
});

test('excluded sites and idle recording cannot create browser screenshots', async () => {
  blockedOrigins = ['https://work.example'];
  assert.equal((await capture('work.example')).ok, false);
  assert.equal(captureCount, 1);
  blockedOrigins = [];
  recording = false;
  assert.equal((await capture('work.example')).ok, false);
  assert.equal(captureCount, 1);
  recording = true;
  activeTab = { id: 9, url: 'https://other.example' };
  assert.equal((await capture('work.example')).ok, false);
  assert.equal(captureCount, 1);
});

test('the page context menu excludes the clicked origin and can include it again', async () => {
  assert.deepEqual(contextMenus.map((menu) => menu.id), ['aevn-exclude-site', 'aevn-include-site']);
  blockedOrigins = [];
  onContextClick({ menuItemId: 'aevn-exclude-site', pageUrl: 'https://work.example/invoices/42' },
    { url: 'https://other.example/' });
  await new Promise(setImmediate);
  assert.deepEqual(blockedOrigins, ['https://work.example']);
  assert.equal(nativeMessages.at(-1).kind, 'clear_frame');
  onContextClick({ menuItemId: 'aevn-include-site', pageUrl: 'https://work.example/another-page' }, {});
  await new Promise(setImmediate);
  assert.deepEqual(blockedOrigins, []);
});

test('a scroll notification clears cached browser geometry', async () => {
  const before = nativeMessages.filter(message => message.kind === 'clear_frame').length;
  onMessage({ kind: 'geometry_changed' },
    { url: 'https://work.example/invoices', frameId: 0, tab: { id: 7, windowId: 3 } },
    () => {});
  await new Promise(setImmediate);
  assert.equal(nativeMessages.filter(message => message.kind === 'clear_frame').length, before + 1);
});


test('a screenshot spanning a scroll or DOM change is never sent to the writer', async () => {
  activeTab = { id: 7, url: 'https://work.example/invoices' };
  const previous = chrome.tabs.sendMessage;
  chrome.tabs.sendMessage = async (_id, message) => message.kind === 'mask-snapshot'
    ? {ok:true,token:'before-scroll',viewport:[1280,720],rects:[[10,20,80,35]]} : {ok:false};
  const framesBefore = nativeMessages.filter(x => x.kind === 'frame').length;
  assert.equal((await capture('work.example')).reason, 'layout_changed');
  assert.equal(nativeMessages.filter(x => x.kind === 'frame').length, framesBefore);
  chrome.tabs.sendMessage = previous;
});

test('frame coordinates come from the fresh snapshot, not the trigger message', async () => {
  const previous = chrome.tabs.sendMessage;
  chrome.tabs.sendMessage = async (_id, message) => message.kind === 'mask-snapshot'
    ? {ok:true,token:'new-position',viewport:[1440,900],rects:[[80,210,120,40]]} : {ok:true};
  assert.equal((await capture('work.example')).ok, true);
  assert.deepEqual(nativeMessages.at(-1).rects, [[80,210,120,40]]);
  assert.deepEqual(nativeMessages.at(-1).viewport, [1440,900]);
  chrome.tabs.sendMessage = previous;
});
