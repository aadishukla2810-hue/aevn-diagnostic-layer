import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';

export class MapError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const requireThat = (condition, message) => { if (!condition) throw new MapError(message); };
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const array = value => Array.isArray(value);

// This validates a handoff from a map producer. It does not infer a process from video.
export function validateMap(map) {
  requireThat(map && nonempty(map.map_id), 'A map_id is required.');
  for (const key of ['employees', 'other_participants', 'nodes', 'edges']) requireThat(array(map[key]), `${key} must be an array.`);
  requireThat(map.evidence_registry && typeof map.evidence_registry === 'object' && !array(map.evidence_registry), 'An evidence registry is required.');
  const ids = new Set();
  for (const n of map.nodes) {
    requireThat(nonempty(n.id) && !ids.has(n.id), 'Node IDs must be unique and nonempty.'); ids.add(n.id);
    requireThat(nonempty(n.label) && nonempty(n.kind) && nonempty(n.status), 'Nodes need a label, kind and explicit evidence status.');
    requireThat(array(n.observation_ids), 'Nodes need observation_ids, including an empty array for unsupported claims.');
    for (const id of n.observation_ids) requireThat(Object.hasOwn(map.evidence_registry, id), `Missing observation: ${id}`);
  }
  for (const edge of map.edges) requireThat(ids.has(edge.from) && ids.has(edge.to), 'An edge references a missing node.');
  const actors = new Set();
  for (const p of [...map.employees, ...map.other_participants]) {
    requireThat(nonempty(p.id) && !actors.has(p.id), 'Participant IDs must be unique.'); actors.add(p.id);
  }
  for (const p of map.employees) {
    requireThat(array(p.observed_step_ids_in_local_order), 'Employees need their local step order.');
    for (const id of p.observed_step_ids_in_local_order) requireThat(ids.has(id), 'Employee sequence references a missing node.');
  }
  return map;
}

export class CompanyMapStore {
  constructor(root) { this.root = root; this.queue = Promise.resolve(); this.events = new EventEmitter(); }
  directory(id) {
    requireThat(nonempty(id) && id.length <= 200, 'Invalid map ID.');
    return join(this.root, Buffer.from(id).toString('base64url'));
  }
  async get(id) {
    const directory = this.directory(id);
    let head;
    try {
      head = JSON.parse(await readFile(join(directory, 'head.json'), 'utf8'));
    } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    // A missing committed snapshot is corruption, not a new/empty map.
    return JSON.parse(await readFile(join(directory, head.file), 'utf8'));
  }
  async list() {
    const entries = await readdir(this.root, { withFileTypes: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
    const items = await Promise.all(entries.filter(e => e.isDirectory()).map(e => this.get(Buffer.from(e.name, 'base64url').toString())));
    return items.filter(Boolean).map(s => ({ map_id: s.map.map_id, title: s.map.title || s.map.map_id, revision: s.revision, updated_at: s.updated_at }));
  }
  async history(id) {
    const items = []; let state = await this.get(id);
    while (state) {
      items.push({ revision: state.revision, updated_at: state.updated_at, change: state.change, map_version: state.map.version });
      state = state.previous_file ? JSON.parse(await readFile(join(this.directory(id), state.previous_file), 'utf8')) : null;
    }
    return items;
  }
  async atRevision(id, revision) {
    requireThat(Number.isSafeInteger(revision) && revision > 0, 'Revision must be a positive integer.');
    let state = await this.get(id);
    while (state && state.revision > revision) state = state.previous_file ? JSON.parse(await readFile(join(this.directory(id), state.previous_file), 'utf8')) : null;
    return state?.revision === revision ? state : null;
  }
  mutate(id, input, action) {
    const job = this.queue.then(async () => {
      requireThat(nonempty(input.request_id) && input.request_id.length <= 200, 'A request_id is required for safe retries.');
      const { expected_revision, ...retryContent } = input;
      const fingerprint = createHash('sha256').update(JSON.stringify({ action, input: retryContent })).digest('hex');
      const previous = await this.get(id);
      if (previous && Object.hasOwn(previous.requests, input.request_id)) {
        requireThat(previous.requests[input.request_id] === fingerprint, 'This request_id was already used for different content.');
        return previous;
      }
      if (input.expected_revision !== (previous?.revision || 0)) throw new MapError('The map changed. Refresh and review the latest version before saving.', 409);
      const state = previous ? structuredClone(previous) : { schema_version: 'aevn.company-state/1', revision: 0, annotations: [], records: [], requests: {} };
      if (action === 'publish') {
        validateMap(input.map);
        requireThat(input.map.map_id === id, 'Map ID does not match the destination.');
        requireThat(nonempty(input.source_root) && input.source_root.startsWith('/') && !input.source_root.startsWith('//') && !/[?#\\]/.test(input.source_root) && !input.source_root.split('/').includes('..'), 'source_root must be an absolute local URL path.');
        requireThat(nonempty(input.author) && nonempty(input.reason), 'Publishing requires an author and reason.');
        const nextIds = new Set(input.map.nodes.map(n => n.id));
        // Retained annotations and decisions must remain resolvable in later snapshots.
        for (const item of [...state.annotations, ...state.records]) for (const node of item.node_ids || [item.node]) requireThat(nextIds.has(node), 'Retained evidence links require this node to remain (it may be marked superseded).');
        state.map = input.map; state.source_root = input.source_root;
        for (const resolution of input.annotation_resolutions || []) {
          const annotation = state.annotations.find(a => a.id === resolution.annotation_id);
          requireThat(annotation && nonempty(resolution.explanation), 'Annotation resolution needs an existing annotation and explanation.');
          requireThat(array(resolution.source_ids) && resolution.source_ids.length > 0 && resolution.source_ids.every(id => Object.hasOwn(input.map.evidence_registry, id)), 'Annotation resolution needs valid map evidence references.');
          annotation.reconciliation = 'addressed_in_map';
          annotation.reconciliation_detail = { explanation: resolution.explanation, source_ids: resolution.source_ids, map_revision: state.revision + 1 };
          // Addressing a report in a map does not make it independently verified.
        }
        state.change = { kind: 'map_published', author: input.author, summary: input.reason };
      } else {
        if (!previous) throw new MapError('Map not found.', 404);
        const value = input.value;
        requireThat(value && nonempty(value.author), 'An attributed author is required.');
        const nodeIds = action === 'annotate' ? [value.node] : value.node_ids;
        requireThat(array(nodeIds) && nodeIds.length > 0 && nodeIds.every(id => state.map.nodes.some(n => n.id === id)), 'Link this record to existing map steps.');
        const metadata = { id: randomUUID(), based_on_revision: previous.revision, created: new Date().toISOString() };
        if (action === 'annotate') {
          requireThat(nonempty(value.question) || nonempty(value.answer), 'Add a question or an answer.');
          state.annotations.push({ ...value, ...metadata, evidence_state: 'attributed_report', reconciliation: 'pending' });
          state.change = { kind: 'context_added', author: value.author, summary: value.answer ? 'New attributed context, awaiting map reconciliation.' : 'New question, not sent to an employee.' };
        } else if (action === 'record') {
          requireThat(nonempty(value.kind) && nonempty(value.title) && nonempty(value.detail) && nonempty(value.source), 'Add a kind, title, detail and supporting source.');
          requireThat(array(value.links) && value.links.every(id => state.records.some(r => r.id === id)), 'Record links must point to existing records.');
          // Store hypotheses and outcome reports as such. No operation here executes a deployment.
          state.records.push({ ...value, ...metadata, evidence_state: 'user_report', execution_performed_by_service: false });
          state.change = { kind: 'record_added', author: value.author, summary: value.title };
        } else throw new MapError('Unknown operation.');
      }
      state.revision += 1; state.updated_at = new Date().toISOString();
      state.previous_file = previous?.file || null; state.file = `${randomUUID()}.json`;
      Object.defineProperty(state.requests, input.request_id, { value: fingerprint, enumerable: true, configurable: true, writable: true });
      const directory = this.directory(id);
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(join(directory, state.file), JSON.stringify(state, null, 2), { flag: 'wx', mode: 0o600 });
      const temp = join(directory, `head-${randomUUID()}.tmp`);
      await writeFile(temp, JSON.stringify({ file: state.file }), { flag: 'wx', mode: 0o600 });
      await rename(temp, join(directory, 'head.json'));
      this.events.emit(id, { revision: state.revision });
      return state;
    });
    this.queue = job.catch(() => {});
    return job;
  }
}

export function publicState(state) {
  if (!state) return null;
  const { requests, file, previous_file, ...safe } = state;
  return safe;
}
