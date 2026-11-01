import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { MapError, publicState } from './company-map-store.mjs';
import { prepareActivityInput, makeMapperPrompt, mapOutputSchema, materializeMap, renderActivityMapMarkdown } from './activity-map-mapper.mjs';
import { runModelJSON } from './model-json-runner.mjs';

export class ActivityMapIngest {
  constructor({ store, ledgerRoot, publicRoot, model = 'gpt-6.1-sol', modelRunner = runModelJSON }) {
    Object.assign(this, { store, ledgerRoot, publicRoot, model, modelRunner }); this.jobs = new Map();
  }
  ingest(mapId, request) {
    const prior = this.jobs.get(mapId) || Promise.resolve();
    const job = prior.catch(() => {}).then(() => this.execute(mapId, request));
    this.jobs.set(mapId, job); job.finally(() => { if (this.jobs.get(mapId) === job) this.jobs.delete(mapId); }).catch(() => {});
    return job;
  }
  async execute(mapId, request) {
    const { request_id, expected_revision, source_root, company, packets } = request;
    if (!request_id || !Array.isArray(packets) || !packets.length) throw new MapError('request_id and activity packets are required.');
    if (!source_root?.startsWith('/simulation/evidence/') || /[?#\\]/.test(source_root) || source_root.split('/').includes('..')) throw new MapError('Use a local simulation evidence source_root.');
    const directory = join(this.ledgerRoot, Buffer.from(mapId).toString('base64url'));
    let ledger; try { ledger = JSON.parse(await readFile(join(directory, 'ledger.json'), 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; ledger = { packets: [], company: null, requests: {} }; }
    const suppliedCompany = company || ledger.company;
    if (!suppliedCompany?.synthetic) throw new MapError('This local preview accepts explicitly fictional activity datasets only. Real-company ingestion requires its separate access and privacy gates.');
    if (ledger.source_root && ledger.source_root !== source_root) throw new MapError('A map keeps its original evidence root.');
    const requestHash = createHash('sha256').update(JSON.stringify({ company: company || null, packets, source_root })).digest('hex');
    if (ledger.requests[request_id] && ledger.requests[request_id] !== requestHash) throw new MapError('This request_id was already used for different activity data.');
    const input = prepareActivityInput({ company: suppliedCompany, packets: [...ledger.packets, ...packets] });
    const current = await this.store.get(mapId);
    if (current?.map.analysis_provenance?.input_sha256 === input.inputHash) return { state: publicState(current), replayed: true, model_called: false };
    if (expected_revision !== (current?.revision || 0)) throw new MapError('The map changed before mapping began. Refresh and retry.', 409);
    const publicDirectory = resolve(this.publicRoot, '.' + source_root);
    if (!publicDirectory.startsWith(resolve(this.publicRoot) + '/')) throw new MapError('Invalid evidence root.');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const saveLedger = async () => {
      const temp = join(directory, `ledger-${randomUUID()}.tmp`);
      await writeFile(temp, JSON.stringify(ledger, null, 2), { flag: 'wx', mode: 0o600 });
      await rename(temp, join(directory, 'ledger.json'));
    };
    ledger.company = suppliedCompany; ledger.packets = input.packets; ledger.source_root = source_root;
    await saveLedger(); // Preserve incoming evidence even when mapping fails.
    await mkdir(join(publicDirectory, 'input'), { recursive: true });
    for (const p of input.packets) {
      const file = join(publicDirectory, 'input', p.source_id + '.json'), data = JSON.stringify(p, null, 2) + '\n';
      try { await writeFile(file, data, { flag: 'wx' }); }
      catch (e) { if (e.code !== 'EEXIST') throw e; if (await readFile(file, 'utf8') !== data) throw new MapError('An immutable source file has different content.'); }
    }
    const attempt = join(directory, 'attempt-' + randomUUID()); await mkdir(attempt, { mode: 0o700 });
    const prompt = makeMapperPrompt(input, current?.map || null);
    await writeFile(join(attempt, 'model-input.txt'), prompt, { mode: 0o600 });
    let result, map;
    try {
      result = await this.modelRunner({ prompt, schema: mapOutputSchema, model: this.model });
      await writeFile(join(attempt, 'model-output.json'), JSON.stringify(result.output, null, 2), { mode: 0o600 });
      await writeFile(join(attempt, 'model-receipt.json'), JSON.stringify(result.receipt, null, 2), { mode: 0o600 });
      await writeFile(join(attempt, 'model-events.jsonl'), result.events || '', { mode: 0o600 });
      map = materializeMap(result.output, input, { mapId, sourceRoot: source_root, priorMap: current?.map || null, receipt: result.receipt });
    } catch (error) {
      await writeFile(join(attempt, 'failure.json'), JSON.stringify({ error: error.message, receipt: error.receipt || result?.receipt || null }, null, 2), { mode: 0o600 });
      throw new MapError('AI mapping failed validation or execution; the existing map is unchanged. ' + error.message, 422);
    }
    // Compare-and-swap protects newer human context/maps while the model runs.
    const state = await this.store.mutate(mapId, { request_id: 'ai-map.' + input.inputHash,
      expected_revision, map, source_root, author: 'AI activity mapper · ' + this.model,
      reason: `Mapped ${input.observations.length} supplied observations from ${input.packets.length} activity datasets; sources and uncertainties retained.` }, 'publish');
    ledger.requests[request_id] = requestHash; await saveLedger();
    await mkdir(join(publicDirectory, 'maps'), { recursive: true });
    await writeFile(join(publicDirectory, 'maps', 'revision-' + state.revision + '.json'), JSON.stringify(map, null, 2) + '\n', { flag: 'wx' });
    await writeFile(join(publicDirectory, 'maps', 'revision-' + state.revision + '.md'), renderActivityMapMarkdown(map), { flag: 'wx' });
    return { state: publicState(state), replayed: false, model_called: true, receipt: result.receipt };
  }
}
