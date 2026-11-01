export function supportedOrigin(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
      return url.origin;
    }
  } catch { /* Internal or invalid URL. */ }
  return null;
}

export function observesSite(value, blockedOrigins = []) {
  const origin = supportedOrigin(value);
  return origin !== null && !blockedOrigins.includes(origin);
}
