import { supportedOrigin, observesSite } from './site-policy.js';

const api = globalThis.browser?.runtime?.sendNativeMessage ? globalThis.browser : globalThis.chrome;
const site = document.getElementById('site');
const status = document.getElementById('status');
const toggle = document.getElementById('toggle');
let currentOrigin;
let observed = false;

async function render() {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  currentOrigin = supportedOrigin(tab?.url || '');
  if (!currentOrigin) {
    site.textContent = 'This page is outside AEVN recording.';
    status.textContent = 'Open an HTTPS work site to change its setting.';
    toggle.disabled = true;
    return;
  }
  site.textContent = new URL(currentOrigin).hostname;
  const { blockedOrigins = [] } = await api.storage.local.get('blockedOrigins');
  observed = observesSite(currentOrigin, blockedOrigins);
  toggle.textContent = observed ? "Don't record this site" : 'Record this site again';
  toggle.disabled = false;
  try {
    const reply = await api.runtime.sendNativeMessage('io.aevn.recorder', { kind: 'ping' });
    status.textContent = observed
      ? (reply?.recording ? 'Recording is active. Sensitive fields are masked locally.' : 'This site will be included when recording starts.')
      : 'This site is excluded from recordings.';
  } catch {
    status.textContent = 'Open AEVN Recorder to connect this browser.';
  }
}

toggle.addEventListener('click', async () => {
  if (!currentOrigin) return;
  toggle.disabled = true;
  try {
    const { blockedOrigins = [] } = await api.storage.local.get('blockedOrigins');
    const next = observed
      ? [...new Set([...blockedOrigins, currentOrigin])]
      : blockedOrigins.filter((origin) => origin !== currentOrigin);
    await api.storage.local.set({ blockedOrigins: next });
    if (observed) await api.runtime.sendNativeMessage('io.aevn.recorder', {
      kind: 'clear_frame', at: Date.now()
    });
    await render();
  } catch {
    status.textContent = 'Could not change this site setting.';
  } finally { toggle.disabled = false; }
});

render().catch(() => { status.textContent = 'Could not inspect the current tab.'; });
