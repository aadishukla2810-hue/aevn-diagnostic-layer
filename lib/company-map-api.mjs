import { randomUUID } from 'node:crypto';
import { MapError, publicState } from './company-map-store.mjs';

export function companyMapApi(store, { activityMapper = null } = {}) {
  return async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (!url.pathname.startsWith('/api/company-maps')) return false;
    const json = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
    try {
      // Local single-user service; reject cross-origin mutations. Production tenancy/auth is a separate gate.
      if (req.method === 'POST' && req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) throw new MapError('Cross-origin writes are not accepted.', 403);
      const parts = url.pathname.split('/').filter(Boolean);
      if (req.method === 'GET' && parts.length === 2) { json(200, await store.list()); return true; }
      const id = decodeURIComponent(parts[2] || '');
      const operation = parts[3];
      if (req.method === 'GET' && operation === 'events') {
        if (!await store.get(id)) throw new MapError('Map not found.', 404);
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        const send = value => res.write(`data: ${JSON.stringify(value)}\n\n`);
        store.events.on(id, send); send({ revision: (await store.get(id)).revision });
        const heartbeat = setInterval(() => res.write(': keepalive\n\n'), 20000);
        res.on('close', () => { clearInterval(heartbeat); store.events.off(id, send); });
        return true;
      }
      if (req.method === 'GET' && (!operation || operation === 'history')) {
        const current = await store.get(id);
        if (!current) throw new MapError('Map not found.', 404);
        if (!operation && url.searchParams.has('revision')) {
          const historical = await store.atRevision(id, Number(url.searchParams.get('revision')));
          if (!historical) throw new MapError('Revision not found.', 404);
          json(200, publicState(historical)); return true;
        }
        json(200, operation === 'history' ? await store.history(id) : publicState(current)); return true;
      }
      const actions = { publish: 'publish', annotations: 'annotate', records: 'record' };
      if (req.method === 'POST' && (actions[operation] || operation === 'ingest')) {
        let length = 0; const chunks = [];
        for await (const chunk of req) { length += chunk.length; if (length > 4_000_000) throw new MapError('Request exceeds 4 MB.', 413); chunks.push(chunk); }
        let input; try { input = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw new MapError('Invalid JSON.'); }
        if (operation === 'ingest') {
          if (!activityMapper) throw new MapError('AI activity mapping is not configured.', 503);
          json(200, await activityMapper.ingest(id, input)); return true;
        }
        json(200, publicState(await store.mutate(id, input, actions[operation]))); return true;
      }
      json(404, { error: 'Unknown company-map route.' });
    } catch (error) { json(error.status || 500, { error: error.status ? error.message : 'Unable to save the company map.', request_id: randomUUID() }); }
    return true;
  };
}
