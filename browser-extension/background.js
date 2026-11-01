import { ACTIONS, CONTROLS, OBJECTS, VERBS } from './signals.js';
import { observesSite, supportedOrigin } from './site-policy.js';

const api = globalThis.browser?.runtime?.sendNativeMessage ? globalThis.browser : globalThis.chrome;
const HOST = 'io.aevn.recorder';
const recent = new Map();
const EXCLUDE_MENU = 'aevn-exclude-site';
const INCLUDE_MENU = 'aevn-include-site';

api.runtime.onInstalled.addListener(() => {
  api.contextMenus.create({ id: EXCLUDE_MENU, title: "AEVN: Don't record this site", contexts: ['page'] });
  api.contextMenus.create({ id: INCLUDE_MENU, title: 'AEVN: Record this site again', contexts: ['page'] });
});

api.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== EXCLUDE_MENU && info.menuItemId !== INCLUDE_MENU) return;
  const origin = supportedOrigin(info.pageUrl || tab?.url || '');
  if (!origin) return;
  (async () => {
    const { blockedOrigins = [] } = await api.storage.local.get('blockedOrigins');
    const next = info.menuItemId === EXCLUDE_MENU
      ? [...new Set([...blockedOrigins, origin])]
      : blockedOrigins.filter((value) => value !== origin);
    await api.storage.local.set({ blockedOrigins: next });
    if (info.menuItemId === EXCLUDE_MENU) await clearFrame();
  })().catch(() => {});
});
async function isVisibleSite(url) {
  const { blockedOrigins = [] } = await api.storage.local.get('blockedOrigins');
  return observesSite(url, blockedOrigins);
}

const clearFrame = () => api.runtime.sendNativeMessage(HOST, {
  kind: 'clear_frame', at: Date.now()
}).catch(() => {});
api.tabs.onActivated.addListener(clearFrame);
api.tabs.onUpdated.addListener((_tabId, change, tab) => {
  if (tab?.active && (change.status === 'loading' || change.url)) clearFrame();
});
api.windows.onFocusChanged.addListener(clearFrame);

async function captureVisibleWorkTab(message, sender) {
  if (message.version !== 2 || !sender.url || sender.frameId !== 0 || !sender.tab?.id) return { ok: false };
  const url = new URL(sender.url);
  if (!await isVisibleSite(sender.url) || message.siteHost !== url.hostname.toLowerCase()) return { ok: false };
  const [active] = await api.tabs.query({ active: true, windowId: sender.tab.windowId });
  const browserWindow = await api.windows.get(sender.tab.windowId);
  if (active?.id !== sender.tab.id || !browserWindow.focused || active.url !== sender.url) return { ok: false };
  const state = await api.runtime.sendNativeMessage(HOST, { kind: 'ping' });
  if (!state?.recording) return { ok: false };
  const masks = await api.tabs.sendMessage(sender.tab.id, { kind: 'mask-snapshot' }, { frameId: 0 });
  if (!masks?.ok || typeof masks.token !== 'string' || masks.token.length > 80000 ||
      !Array.isArray(masks.viewport) || masks.viewport.length !== 2 ||
      !masks.viewport.every(n => Number.isFinite(n) && n > 0 && n <= 10000) ||
      !Array.isArray(masks.rects) || masks.rects.length > 400 ||
      !masks.rects.every(rect => Array.isArray(rect) && rect.length === 4 &&
        rect.every(n => Number.isFinite(n) && n >= 0 && n <= 10000))) return { ok: false };
  const capturedAt = Date.now();
  const image = await api.tabs.captureVisibleTab(sender.tab.windowId, { format: 'jpeg', quality: 85 });
  if (!image?.startsWith('data:image/jpeg;base64,') || image.length > 8_000_000) return { ok: false };
  const validated = await api.tabs.sendMessage(sender.tab.id,
    { kind: 'mask-validate', token: masks.token }, { frameId: 0 });
  // Drop a screenshot taken across a scroll/layout change rather than applying
  // rectangles from a different position. The next settled frame retries.
  if (!validated?.ok) return { ok: false, reason: 'layout_changed' };
  const [stillActive] = await api.tabs.query({ active: true, windowId: sender.tab.windowId });
  if (stillActive?.id !== sender.tab.id || stillActive.url !== sender.url ||
      !await isVisibleSite(sender.url)) return { ok: false };
  return api.runtime.sendNativeMessage(HOST, {
    kind: 'frame', version: 1, siteHost: message.siteHost,
    capturedAt, viewport: masks.viewport, rects: masks.rects, image
  });
}

api.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.kind === 'capture') {
    captureVisibleWorkTab(message, sender).then(respond).catch(() => respond({ ok: false }));
    return true;
  }
  if ((message?.kind === 'blank' || message?.kind === 'geometry_changed') &&
      sender.url && sender.frameId === 0) {
    clearFrame();
    respond({ ok: true });
    return false;
  }
  if (message?.kind !== 'event' || !sender.url || sender.frameId !== 0) return false;
  (async () => {
    const url = new URL(sender.url);
    if (!await isVisibleSite(sender.url) || message.siteHost !== url.hostname.toLowerCase()) return { ok: false };
    if (message.version !== 1 || !ACTIONS.includes(message.action) ||
        !CONTROLS.includes(message.control) || !OBJECTS.includes(message.object) ||
        !VERBS.includes(message.verb)) return { ok: false };
    if (Object.keys(message).sort().join(',') !== 'action,control,kind,object,siteHost,verb,version') return { ok: false };
    const key = `${sender.tab?.id}:${message.action}:${message.control}:${message.object}:${message.verb}`;
    const now = Date.now();
    if (now - (recent.get(key) || 0) < 250) return { ok: true, deduplicated: true };
    recent.set(key, now);
    if (recent.size > 500) recent.clear();
    return api.runtime.sendNativeMessage(HOST, message);
  })().then(respond).catch(() => respond({ ok: false }));
  return true;
});
