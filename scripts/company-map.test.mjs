import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { CompanyMapStore } from '../lib/company-map-store.mjs';
import { companyMapApi } from '../lib/company-map-api.mjs';

// Test-only invented business, independent of the saved pilot and its private answers.
const fixture = () => ({ map_id: 'test.business', version: 'first', title: 'Test business', employees: [{ id: 'person.a', display_name: 'A', observed_step_ids_in_local_order: ['step.a'] }], other_participants: [], nodes: [{ id: 'step.a', actor_id: 'person.a', label: 'Read a request', kind: 'reference', status: 'displayed', observation_ids: ['obs.a'] }], edges: [], evidence_registry: { 'obs.a': { recording_id: 'clip.a', media_times_seconds: [1] } } });
async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), 'aevn-company-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = new CompanyMapStore(directory);
  const publish = { request_id: 'initial', expected_revision: 0, map: fixture(), author: 'Test producer', reason: 'Initial source', source_root: '/test-source' };
  await store.mutate('test.business', publish, 'publish');
  return { store, directory, publish };
}
test('snapshots survive restart; answers do not rewrite observed work', async t => {
  const { store, directory } = await setup(t);
  const old = await store.get('test.business');
  await store.mutate('test.business', { request_id: 'answer', expected_revision: 1, value: { node: 'step.a', author: 'person.a', question: 'What follows?', answer: 'We also check a paper form.' } }, 'annotate');
  const restarted = new CompanyMapStore(directory), current = await restarted.get('test.business');
  assert.equal(current.revision, 2); assert.deepEqual(current.map, old.map);
  assert.equal(current.annotations[0].reconciliation, 'pending');
  assert.equal(current.annotations[0].evidence_state, 'attributed_report');
  assert.equal(JSON.parse(await readFile(join(store.directory('test.business'), old.file))).annotations.length, 0);
  assert.deepEqual((await restarted.history('test.business')).map(r => r.revision), [2, 1]);
});
test('retries are idempotent; concurrent stale writes cannot overwrite history', async t => {
  const { store } = await setup(t);
  const write = { request_id: 'question', expected_revision: 1, value: { node: 'step.a', author: 'person.a', question: 'Who checks it?' } };
  await store.mutate('test.business', write, 'annotate');
  await store.mutate('test.business', { ...write, expected_revision: 2 }, 'annotate');
  assert.equal((await store.get('test.business')).annotations.length, 1);
  await assert.rejects(store.mutate('test.business', { ...write, request_id: 'stale' }, 'annotate'), { status: 409 });
  await assert.rejects(store.mutate('test.business', { ...write, value: { ...write.value, question: 'Different content' } }, 'annotate'), /different content/);
});
test('a missing committed snapshot is surfaced rather than treated as an empty map', async t => {
  const { store } = await setup(t);
  const current = await store.get('test.business');
  await rm(join(store.directory('test.business'), current.file));
  await assert.rejects(store.get('test.business'), { code: 'ENOENT' });
});
test('invalid evidence and unresolved links are rejected without advancing head', async t => {
  const { store, publish } = await setup(t);
  const bad = fixture(); bad.nodes[0].observation_ids = ['missing'];
  await assert.rejects(store.mutate(bad.map_id, { ...publish, expected_revision: 1, request_id: 'bad', map: bad }, 'publish'), /Missing observation/);
  await assert.rejects(store.mutate(bad.map_id, { expected_revision: 1, request_id: 'bad-link', value: { node: 'missing', author: 'A', answer: 'A report' } }, 'annotate'), /existing map steps/);
  assert.equal((await store.get(bad.map_id)).revision, 1);
});
test('new map revision preserves source states and annotations; removed linked nodes are rejected', async t => {
  const { store, publish } = await setup(t);
  await store.mutate('test.business', { request_id: 'context', expected_revision: 1, value: { node: 'step.a', author: 'A', answer: 'A report' } }, 'annotate');
  const next = fixture(); next.version = 'second'; next.nodes[0].summary = 'Additional sourced context';
  await store.mutate(next.map_id, { ...publish, expected_revision: 2, request_id: 'second', map: next }, 'publish');
  assert.equal((await store.get(next.map_id)).annotations.length, 1);
  const removed = fixture(); removed.nodes = []; removed.employees[0].observed_step_ids_in_local_order = [];
  await assert.rejects(store.mutate(next.map_id, { ...publish, expected_revision: 3, request_id: 'remove', map: removed }, 'publish'), /node to remain/);
});
test('improvement, trial and outcome reports are linked without executing anything', async t => {
  const { store } = await setup(t);
  let previous = null;
  for (const [index, kind] of ['Process change idea', 'Trial plan', 'Employee feedback', 'Measured outcome'].entries()) {
    const current = await store.mutate('test.business', { request_id: 'record-' + index, expected_revision: index + 1, value: { kind, title: kind, detail: 'A test report with limitations', source: 'Test interview / tool report', author: 'A', node_ids: ['step.a'], links: previous ? [previous] : [] } }, 'record');
    previous = current.records.at(-1).id;
    assert.equal(current.records.at(-1).execution_performed_by_service, false);
  }
  assert.equal((await store.get('test.business')).records.length, 4);
});
test('addressed answers retain attribution and historical snapshots remain readable', async t => {
  const {store,publish}=await setup(t);
  const annotated=await store.mutate('test.business',{request_id:'answer',expected_revision:1,value:{node:'step.a',author:'A',answer:'A reported paper handoff'}},'annotate');
  const annotationId=annotated.annotations[0].id;
  const next=await store.mutate('test.business',{...publish,request_id:'reconcile',expected_revision:2,annotation_resolutions:[{annotation_id:annotationId,explanation:'Report included without independent verification.',source_ids:['obs.a']}]},'publish');
  assert.equal(next.annotations[0].reconciliation,'addressed_in_map');
  assert.equal(next.annotations[0].evidence_state,'attributed_report');
  assert.equal((await store.atRevision('test.business',2)).annotations[0].reconciliation,'pending');
  assert.equal((await store.atRevision('test.business',1)).annotations.length,0);
  assert.equal(await store.atRevision('test.business',999),null);
  await assert.rejects(store.atRevision('test.business',NaN),{status:400});
});
test('HTTP client receives live revisions; private storage fields are excluded', async t => {
  const { store } = await setup(t);
  const api = companyMapApi(store);
  const server = createServer(async (req, res) => { if (!await api(req, res)) { res.writeHead(404); res.end(); } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const head = await (await fetch(base + '/api/company-maps/test.business')).json();
  assert.equal(head.requests, undefined); assert.equal(head.file, undefined);
  const abort = new AbortController(); t.after(() => abort.abort());
  const stream = await fetch(base + '/api/company-maps/test.business/events', { signal: abort.signal });
  const reader = stream.body.getReader();
  assert.match(Buffer.from((await reader.read()).value).toString(), /"revision":1/);
  const write = await fetch(base + '/api/company-maps/test.business/annotations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: 'http', expected_revision: 1, value: { node: 'step.a', author: 'A', question: 'Who approves?' } }) });
  assert.equal(write.status, 200);
  assert.match(Buffer.from((await reader.read()).value).toString(), /"revision":2/);
  const blocked = await fetch(base + '/api/company-maps/test.business/records', { method: 'POST', headers: { Origin: 'https://unrelated.example' }, body: '{}' });
  assert.equal(blocked.status, 403);
  abort.abort();
});
