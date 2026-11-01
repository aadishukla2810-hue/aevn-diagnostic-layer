// Explicit public-artifact import. No private answers, extraction or model call.
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
const [file, sourceRoot, base = 'http://127.0.0.1:5195'] = process.argv.slice(2);
if (!file || !sourceRoot) throw Error('Usage: node scripts/import-company-map.mjs MAP.json /public/source-root [SERVER]');
const map = JSON.parse(await readFile(file, 'utf8'));
const endpoint = base + '/api/company-maps/' + encodeURIComponent(map.map_id);
const response = await fetch(endpoint);
const current = response.status === 404 ? null : await response.json();
if (!response.ok && response.status !== 404) throw Error('Could not read map head.');
if (current && JSON.stringify(current.map) === JSON.stringify(map)) { console.log('This map is already the current revision.'); process.exit(0); }
const result = await fetch(endpoint + '/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: randomUUID(), expected_revision: current?.revision || 0, map, source_root: sourceRoot, author: 'Public artifact import', reason: `Imported ${map.version || 'source snapshot'}; original evidence states preserved.` }) });
const state = await result.json();
if (!result.ok) throw Error(state.error);
console.log(JSON.stringify({ map_id: map.map_id, revision: state.revision }));
