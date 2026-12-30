const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function loadSharedMap(params) {
  if (params.get('example') === 'returns') return null;
  try {
    const response = await fetch('/api/company-maps');
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      if (params.has('map')) throw Error('Shared map service unavailable.');
      return null;
    }
    const maps = await response.json();
    const id = params.get('map') || [...maps].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)))[0]?.map_id;
    if (!id) return null;
    const at = params.get('at');
    const result = await fetch('/api/company-maps/' + encodeURIComponent(id) + (at ? '?revision=' + encodeURIComponent(at) : ''));
    if (!result.ok) throw Error('Shared map unavailable.');
    return { ...await result.json(), historical_view: Boolean(at), availableMaps: maps };
  } catch (error) { if (params.has('map')) throw error; return null; }
}

export function connectSharedWorkspace(initial, { apply, openDialog, toast }) {
  let state = initial;
  const path = '/api/company-maps/' + encodeURIComponent(state.map.map_id);
  const $ = selector => document.querySelector(selector);
  const status = document.createElement('span'); status.className = 'shared-map-status'; status.setAttribute('role', 'status');
  const controls = $('.map-evidence-controls'); controls.append(status);
  const history = document.createElement('button'); history.id = 'map-history'; history.className = 'outline-btn'; history.textContent = 'Live history'; controls.append(history);
  const button = document.createElement('button'); button.id = 'business-loop'; button.textContent = 'Ideas & results'; $('.sidebar-nav').append(button);
  const localLabel = $('.local-label');
  localLabel.innerHTML = '<i></i> Shared on this Mac <span>Profiles remain a local demo</span>';
  const readonly = Boolean(initial.historical_view);
  const updateStatus = message => { status.textContent = message || `${readonly?'History':'Live'} · revision ${state.revision}`; };
  updateStatus();
  $('.bottom-note').textContent = 'Shared map history · New answers await reconciliation.';
  async function refresh() {
    const response = await fetch(path);
    if (!response.ok) throw Error('Could not refresh the shared map.');
    const next = await response.json();
    if (next.revision > state.revision) { state = next; apply(state); updateStatus(); }
  }
  async function save(operation, value, requestId = crypto.randomUUID()) {
    if (readonly) throw Error('This is a historical snapshot. Open the live map to add new evidence.');
    const response = await fetch(path + '/' + operation, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: requestId, expected_revision: state.revision, value }) });
    const result = await response.json();
    if (!response.ok) { if (response.status === 409) await refresh(); throw Error(result.error || 'Could not save.'); }
    if (result.revision >= state.revision) { state = result; apply(state); updateStatus(); } return result;
  }
  const events = readonly ? null : new EventSource(path + '/events');
  if(events){
  events.onmessage = event => { if (JSON.parse(event.data).revision > state.revision) refresh().catch(() => updateStatus('Update failed · reconnecting')); };
  events.onopen = () => { updateStatus(); refresh().catch(() => updateStatus('Update failed · reconnecting')); };
  events.onerror = () => updateStatus('Disconnected · retrying');
  window.addEventListener('pagehide', () => events.close(), { once: true });
  }
  history.onclick = async () => {
    try {
      const response = await fetch(path + '/history'); if (!response.ok) throw Error('History unavailable.');
      const revisions = await response.json();
      openDialog(`<div class="dialog-kicker">Evidence, over time</div><h2 id="dialog-title">Every change keeps its source.</h2><div class="loop-list">${revisions.map(r => `<article><b>Revision ${r.revision} · ${escape(r.change.kind.replaceAll('_', ' '))}</b><p>${escape(r.change.summary)}</p><small>${escape(r.change.author)} · ${escape(r.updated_at)}</small><a class="source-link" href="?map=${encodeURIComponent(state.map.map_id)}&at=${r.revision}">Open this revision →</a></article>`).join('')}</div><p class="form-note">Answers remain attributed reports until reconciled into a published map. Older snapshots are preserved.</p>`);
    } catch (error) { toast(error.message); }
  };
  function overview() {
    const records = state.records;
    openDialog(`<div class="dialog-kicker">From understanding to improvement</div><h2 id="dialog-title">Learn. Try. See what helps.</h2><p class="intro">Map the work first. Keep every idea, trial and result connected to the evidence behind it.</p><ol class="loop-stages"><li><b>Observe & understand</b><span>Recordings → employee activity → connected map. Questions explain what happens off screen.</span></li><li><b>Keep learning</b><span>New evidence creates a revision. Answers and conflicting reports stay visible until reconciled.</span></li><li><b>Explore improvements</b><span>Automation, clearer ownership, training, policy changes—or another useful idea.</span></li><li><b>Try an approved change</b><span>Define an owner, success measure and rollback. Export a proposal for the execution system.</span></li><li><b>Check the real outcome</b><span>Track usage, employee feedback, errors, overrides, costs and benefits. Feed findings back into the map.</span></li></ol><div class="loop-actions"><button class="primary-action" id="loop-add">Add an idea or result</button><button class="outline-btn" id="loop-export">Export review handoff</button></div><div class="loop-list">${records.length ? records.map(r => `<article data-loop-record="${escape(r.id)}"><small>${escape(r.kind)} · Reported by ${escape(r.author)} · based on revision ${r.based_on_revision}</small><h3>${escape(r.title)}</h3><p>${escape(r.detail)}</p><small>Source: ${escape(r.source)} · ${r.node_ids.length} linked steps · ${r.links.length} linked records</small></article>`).join('') : '<p class="form-note">No ideas or results recorded yet. The service does not invent opportunities, deploy systems or assume that usage means success.</p>'}</div><p class="form-note">Local pilot. AI analysis, connected-tool ingestion, production accounts and Command Center execution are not connected. Adding a trial report does not deploy anything.</p>`);
    $('#loop-add').disabled = readonly;
    $('#loop-add').onclick = editor;
    $('#loop-export').onclick = () => {
      const payload = { schema_version: 'aevn.improvement-review/1', purpose: 'review_only', execution_authorized: false, map_id: state.map.map_id, revision: state.revision, source_root: state.source_root, map: state.map, annotations: state.annotations, records: state.records };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'aevn-improvement-review.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }
  function editor() {
    openDialog(`<div class="dialog-kicker">Keep the reasoning connected</div><h2 id="dialog-title">Add to the learning loop.</h2><form id="loop-form"><label for="loop-kind">What are you adding?</label><input id="loop-kind" list="loop-kinds" value="Improvement idea" maxlength="120" required><datalist id="loop-kinds"><option>Improvement idea</option><option>Trial plan</option><option>Usage measurement</option><option>Employee feedback</option><option>Outcome or failure report</option></datalist><label for="loop-title">Title</label><input id="loop-title" maxlength="200" required><label for="loop-detail">What do we know, or what should we try?</label><textarea id="loop-detail" maxlength="8000" required placeholder="For an idea: explain the evidence and uncertainty. For a trial: owner, success measure, approval and rollback. For a result: time period, baseline, measured result and limitations."></textarea><label for="loop-author">Attributed to</label><input id="loop-author" maxlength="200" required><label for="loop-source">Supporting source</label><input id="loop-source" maxlength="1000" required placeholder="Recording observation, interview, tool report or document reference"><label>Which map steps?</label><div class="loop-checks">${state.map.nodes.map(n => `<label><input type="checkbox" name="loop-node" value="${escape(n.id)}">${escape(n.label)}</label>`).join('')}</div><label>Connect to earlier ideas, trials or results</label><div class="loop-checks">${state.records.map(r => `<label><input type="checkbox" name="loop-link" value="${escape(r.id)}">${escape(r.title)}</label>`).join('') || '<small>None yet.</small>'}</div><button class="primary-action" type="submit">Save attributed record</button><p class="form-error" id="loop-error" role="alert" hidden></p><p class="form-note">Saved as a report with its source and map revision. No deployment or confirmation is implied.</p></form>`);
    const requestId = crypto.randomUUID();
    $('#loop-form').onsubmit = async event => {
      event.preventDefault(); const submit = $('#loop-form button[type=submit]'); submit.disabled = true;
      const value = { kind: $('#loop-kind').value.trim(), title: $('#loop-title').value.trim(), detail: $('#loop-detail').value.trim(), author: $('#loop-author').value.trim(), source: $('#loop-source').value.trim(), node_ids: [...document.querySelectorAll('[name=loop-node]:checked')].map(x => x.value), links: [...document.querySelectorAll('[name=loop-link]:checked')].map(x => x.value) };
      try { await save('records', value, requestId); overview(); toast('Saved with its evidence and map revision.'); }
      catch (error) { $('#loop-error').hidden = false; $('#loop-error').textContent = error.message; submit.disabled = false; }
    };
  }
  button.onclick = overview;
  return { annotate: (value, requestId) => save('annotations', value, requestId) };
}
