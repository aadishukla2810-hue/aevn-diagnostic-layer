import { randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { CompanyMapStore, MapError } from '../lib/company-map-store.mjs';
import { companyMapApi } from '../lib/company-map-api.mjs';
import { pilotBrain } from './pilot-gbrain.mjs';

const id = 'pilot.discount';
const rule = 'Finance must approve a 25% discount on a monthly plan before Sales sends the offer.';
const source = 'Finance interview · F-01';
const observations = [
  ['request', 'maya', 'Draft a 25% offer', 'Sales requested a draft for a monthly customer. No offer has been sent.', 'requested'],
  ['prior', 'maya', 'Check the earlier deal', 'The earlier 25% discount applied to an annual prepayment.', 'displayed'],
  ['review', 'sam', 'Explain the exception', 'Sam reports that monthly discounts need a separate Finance decision.', 'reported'],
  ['offer', 'maya', 'Wait for approval', 'Approving a rule for reuse does not authorize this particular offer.', 'unconfirmed']
];
const evidence = Object.fromEntries(observations.map(([key, actor, title, summary, status], i) => [key, {
  source_id: key, synthetic: true, artifact_url: '/source/' + key, title, support_cue: summary,
  observed_at: '2026-12-01T09:0' + i + ':00Z', status, actor
}]));
const map = {
  map_id: id, title: 'Can Sales offer a 25% discount?', version: 'pilot-1',
  scope: { synthetic: true, organization_as_displayed: 'ABC Corporation' }, case: { order_reference: 'D-25' },
  employees: [
    { id: 'maya', display_name: 'Maya', displayed_role: 'Sales', observed_step_ids_in_local_order: ['request', 'prior', 'offer'] },
    { id: 'sam', display_name: 'Sam', displayed_role: 'Finance', observed_step_ids_in_local_order: ['review'] }
  ],
  other_participants: [], evidence_registry: evidence,
  nodes: observations.map(([key, actor_id, label, summary, status]) => ({
    id: key, actor_id, label, summary, kind: 'review', status, evidence_state: status, observation_ids: [key]
  })),
  edges: [['request', 'prior'], ['prior', 'review'], ['review', 'offer']].map(([from, to]) => ({ from, to, relation: 'handoff' })),
  access: 'pending'
};

const home = await mkdtemp(join(tmpdir(), 'aevn-discount-'));
process.once('exit', () => rmSync(home, { recursive: true, force: true }));
process.once('SIGINT', () => process.exit(130));
const store = new CompanyMapStore(join(home, 'maps'));
const handleMap = companyMapApi(store);
const port = Number(process.env.PORT || 5196);
const host = '127.0.0.1:' + port;
const publish = (next, revision, reason) => store.mutate(id, {
  request_id: randomUUID(), expected_revision: revision, map: next, source_root: '/source',
  author: 'Pilot operator', reason
}, 'publish');

async function start() {
  console.log('Preparing an isolated GBrain for fictional data…');
  const binary = process.env.AEVN_GBRAIN_BIN || join(homedir(), '.local/share/commander/upgrades/current/gbrain');
  const brain = await pilotBrain(binary, home);
  await publish(map, 0, 'Fictional Sales and Finance case');
  await store.mutate(id, { expected_revision: 1, request_id: randomUUID(), value: {
    author: 'sam', node: 'review', question: 'What changed between the two deals?',
    answer: 'The old contract was prepaid. On monthly terms we need Finance sign-off for 25%. Our internal margin target is 42%.',
    reference: source
  } }, 'annotate');

  let busy = false;
  async function route(req, res, next) {
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    try {
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host)) return send(403, {});
      const path = new URL(req.url, 'http://' + host).pathname;
      if (path.startsWith('/source/')) {
        const key = path.slice(8);
        return Object.hasOwn(evidence, key) ? send(200, evidence[key]) : send(404, {});
      }
      if (path.startsWith('/api/company-maps')) {
        // Users can add evidence, but cannot publish an arbitrary map as approved.
        if (req.method !== 'GET' && !['annotations', 'records'].some(op => path === '/api/company-maps/' + id + '/' + op)) return send(403, {});
        return await handleMap(req, res);
      }
      if (!path.startsWith('/api/pilot/')) return next();
      if (req.method !== 'POST' || req.headers.origin !== 'http://' + host) return send(403, {});
      const action = path.slice(11);
      if (busy) return send(409, { error: 'Another review is running. Reopen the pilot.' });
      busy = true;
      try {
        const state = await store.get(id);
        const access = state.map.access;
        const view = { access, revision: state.revision, rule, source, interview: state.annotations[0].answer };
        if (action === 'state') return send(200, view);
        if (Number(req.headers['x-pilot-revision']) !== state.revision) return send(409, { error: 'The map changed. Reopen the pilot.' });
        if (action === 'query') {
          if (access !== 'approved') return send(403, { error: 'Access blocked. No context returned.' });
          const excerpt = await brain.lookup();
          const current = await store.get(id);
          if (current.revision !== state.revision) return send(409, { error: 'Map changed during lookup. Reopen the pilot.' });
          return send(200, { rule: excerpt, source });
        }
        if (!['approve', 'revoke'].includes(action)) return send(404, {});
        const approve = action === 'approve';
        if (approve === (access === 'approved')) return send(409, { error: 'Review already recorded.' });
        if (approve) await brain.index(rule);
        const updated = await publish({ ...state.map, access: approve ? 'approved' : 'revoked' }, state.revision,
          approve ? 'Shared the reviewed discount rule with the pilot client' : 'Revoked pilot client access');
        return send(200, { ...view, access: updated.map.access, revision: updated.revision });
      } finally { busy = false; }
    } catch (error) {
      console.error(error.message);
      send(error instanceof MapError ? error.status : 500, { error: 'Pilot operation failed. Check the terminal and reopen the pilot.' });
    }
  }

  const server = await createServer({
    root: resolve('prototypes/workflow-map'), configFile: false, envDir: false, mode: 'memory-pilot',
    server: { host: '127.0.0.1', port, strictPort: true, cors: false, fs: { allow: [resolve('prototypes/workflow-map')] } },
    plugins: [{ name: 'aevn-pilot', configureServer(server) { server.middlewares.use(route); } }]
  });
  await server.listen();
  console.log('AEVN · fictional data only · http://' + host + '/?map=' + id);
}

try { await start(); } catch (error) {
  console.error(error.code === 'ENOENT' ? 'Set AEVN_GBRAIN_BIN to the absolute path of the standalone GBrain binary.' : error.message);
  process.exit(1);
}
