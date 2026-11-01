(async () => {
  if (globalThis.__aevnSignalsInstalled) return;
  globalThis.__aevnSignalsInstalled = true;
  const api = globalThis.browser?.runtime?.sendMessage && globalThis.browser?.runtime?.getURL &&
    globalThis.browser?.storage?.local ? globalThis.browser : globalThis.chrome;
  const { isSensitiveField, makeSignal } = await import(api.runtime.getURL('signals.js'));
  const { observesSite } = await import(api.runtime.getURL('site-policy.js'));
  const origin = location.origin;
  let observed = false;
  const refreshExclusions = async () => {
    const { blockedOrigins = [] } = await api.storage.local.get('blockedOrigins');
    observed = observesSite(origin, blockedOrigins);
  };
  await refreshExclusions();
  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.blockedOrigins) {
      observed = observesSite(origin, changes.blockedOrigins.newValue || []);
      if (!observed) api.runtime.sendMessage({ kind: 'blank' }).catch(() => {});
    }
  });

  const send = (action, control, hint = '') => {
    if (!observed) return;
    const signal = makeSignal({
      siteHost: location.hostname.toLowerCase(), action, control,
      hint: String(hint).slice(0, 160), routeHint: location.pathname.slice(0, 160)
    });
    if (signal) api.runtime.sendMessage(signal).catch(() => {});
  };
  const metadata = (element) => ({
    type: element.getAttribute('type') || '',
    autocomplete: element.getAttribute('autocomplete') || '',
    name: element.getAttribute('name') || '',
    id: element.id || '',
    placeholder: element.getAttribute('placeholder') || '',
    ariaLabel: element.getAttribute('aria-label') || ''
  });
  const isPrivate = (element) => {
    if (!element) return true;
    if (element.closest('[data-aevn-private], [data-private], [data-sensitive]')) return true;
    const field = element.closest('input, textarea, select, [contenteditable]');
    return field && (field.hasAttribute('contenteditable') || isSensitiveField(metadata(field)));
  };
  const labelFor = (element) => {
    // A control label is read transiently for fixed-vocabulary classification.
    // Input values, page text, title, and full URL are never read or sent.
    const aria = element.getAttribute('aria-label') || '';
    const title = element.getAttribute('title') || '';
    const text = element.matches('button, a, [role="button"]') ? element.textContent || '' : '';
    return `${aria} ${title} ${text}`.slice(0, 160);
  };

  send('page_view', 'navigation');
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest('button, a, [role="button"], [role="link"]');
    if (!control || isPrivate(control)) return;
    const hint = labelFor(control);
    if (/password|secret|token|credential|card|cvv|cvc|otp/i.test(hint)) return;
    send('control_activated', control.matches('a, [role="link"]') ? 'link' : 'button', hint);
  }, true);
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || isPrivate(form)) return;
    if (form.querySelector('[contenteditable]') ||
        [...form.querySelectorAll('input, textarea, select')].some((field) => isSensitiveField(metadata(field)))) return;
    send('form_submitted', 'form', form.getAttribute('aria-label') || '');
  }, true);
  document.addEventListener('change', (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return;
    if (isPrivate(field)) return;
    const hint = [field.getAttribute('aria-label'), field.getAttribute('name'), field.getAttribute('placeholder')]
      .filter(Boolean).join(' ').slice(0, 160);
    // An unrecognized field gives no useful workflow signal. Never send its value.
    const signal = makeSignal({siteHost: location.hostname.toLowerCase(), action: 'field_changed',
      control: 'field', hint, routeHint: ''});
    if (observed && signal && signal.object !== 'unknown') api.runtime.sendMessage(signal).catch(() => {});
  }, true);
  addEventListener('popstate', () => send('page_view', 'navigation'));
  addEventListener('hashchange', () => send('page_view', 'navigation'));
  let previousPath = location.pathname;
  setInterval(() => {
    if (!observed || location.pathname === previousPath) return;
    previousPath = location.pathname;
    send('page_view', 'navigation');
  }, 1000);

  const { createMaskTracker } = await import(api.runtime.getURL('masking.js'));
  const tracker = createMaskTracker();
  let pendingSnapshot = null;
  api.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.kind !== 'mask-snapshot' && message?.kind !== 'mask-validate') return false;
    const current = tracker.snapshot();
    if (message.kind === 'mask-snapshot') {
      pendingSnapshot = current;
      respond({ ok: observed && !current.incomplete && document.visibilityState === 'visible',
        token: current.fingerprint, viewport: current.viewport, rects: current.rects });
    } else {
      respond({ ok: observed && !current.incomplete && pendingSnapshot?.fingerprint === message.token &&
        current.fingerprint === message.token && document.visibilityState === 'visible' });
      pendingSnapshot = null;
    }
    return false;
  });
  let capturePending = false;
  let scrolling = false;
  let scrollSettleTimer;
  const captureCurrent = async () => {
    if (!observed || document.visibilityState !== 'visible' || capturePending || scrolling) return;
    capturePending = true;
    try {
      await api.runtime.sendMessage({ kind: 'capture', version: 2, siteHost: location.hostname.toLowerCase() });
    } catch { /* No unchecked screenshot is ever used as a fallback. */ }
    finally { capturePending = false; }
  };
  const scrollStarted = () => {
    if (!observed || document.visibilityState !== 'visible') return;
    if (!scrolling) {
      scrolling = true;
      // Invalidate cached geometry before the page moves. An in-flight image
      // captured before this time is rejected by the native clear timestamp.
      api.runtime.sendMessage({ kind: 'geometry_changed' }).catch(() => {});
    }
    clearTimeout(scrollSettleTimer);
    scrollSettleTimer = setTimeout(() => {
      scrolling = false;
      captureCurrent();
    }, 180);
  };
  addEventListener('wheel', scrollStarted, { capture: true, passive: true });
  addEventListener('scroll', scrollStarted, true);
  addEventListener('resize', scrollStarted, true);
  setInterval(captureCurrent, 600);
})();
