const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountModelMapReview(getState,{openDialog}) {
  if(getState().map.analysis_provenance?.method!=='model')return null;
  const $=s=>document.querySelector(s),controls=$('.map-evidence-controls');
  $('#revision-select').parentElement.hidden=true;$('#map-changes').hidden=true;
  const sources=ids=>ids.map(id=>{const r=getState().map.evidence_registry[id];return r?`<a href="${esc(r.artifact_url)}" target="_blank" rel="noopener">${esc(id)}</a>`:esc(id)}).join(' · ');
  const person=id=>{const m=getState().map;const p=[...m.employees,...m.other_participants].find(p=>p.id===id);return p?.display_name||p?.name_as_displayed||'Unassigned'};
  const understanding=document.createElement('button');understanding.id='ai-understanding';understanding.className='outline-btn';understanding.textContent='Understanding & questions';controls.append(understanding);
  const provenance=document.createElement('button');provenance.id='ai-provenance';provenance.className='outline-btn';provenance.textContent='About this map';controls.append(provenance);
  const latest=document.createElement('a');latest.className='outline-btn';latest.textContent='Latest map';latest.href='?map='+encodeURIComponent(getState().map.map_id);controls.append(latest);
  understanding.onclick=()=>{
    const {map,annotations}=getState();const questions=map.questions||[];
    openDialog(`<div class="dialog-kicker">AI-mapped activity · Revision ${getState().revision}</div><h2 id="dialog-title">What we know so far.</h2><div class="loop-list">${(map.current_understanding||[]).map(u=>`<article data-understanding><small>${esc(u.evidence_state||'')}</small><p>${esc(u.statement||u)}</p><small>Evidence: ${sources(u.source_ids||[])}</small></article>`).join('')}</div><h3>What still needs an answer</h3><div class="loop-list">${questions.map(q=>`<article data-ai-question="${esc(q.id)}"><small>${esc(q.state.replaceAll('_',' '))} · Ask ${esc(person(q.ask_whom))}</small><h3>${esc(q.ask)}</h3>${q.answer?`<p>${esc(q.answer)}</p><small>Answer evidence: ${sources(q.answer_source_ids||[])}</small>`:''}<small>Context: ${sources(q.source_ids)}</small></article>`).join('')||'<p>No unresolved questions were supplied by the mapper.</p>'}</div>${annotations.length?`<h3>Additional employee context</h3><div class="loop-list">${annotations.map(a=>`<article><small>${esc(person(a.author))} · attributed context awaiting reconciliation</small><p>${esc(a.question||'')}</p><p>${esc(a.answer||'')}</p></article>`).join('')}</div>`:''}<p class="form-note">Questions have not been sent to employees. Reported answers stay attributed; they do not become directly observed execution.</p>`);
  };
  provenance.onclick=()=>{
    const {map}=getState(),p=map.analysis_provenance,u=p.usage||{};
    openDialog(`<div class="dialog-kicker">Source-linked AI map</div><h2 id="dialog-title">Built from the activity.</h2><p class="intro">The model receives the supplied activity datasets and the previous map. Each update keeps its supporting evidence and history.</p><div class="facts"><div><span>Model requested</span><b>${esc(p.requested_model)}</b></div><div><span>Source observations</span><b>${Object.keys(map.evidence_registry).length}</b></div><div><span>Mapping time</span><b>${Math.round((p.elapsed_ms||0)/1000)} seconds</b></div><div><span>Input / output tokens</span><b>${esc(u.input_tokens??'Not reported')} / ${esc(u.output_tokens??'Not reported')}</b></div></div><p class="form-note">${map.scope.synthetic?'This example uses fictional activity data. ':''}Reported work stays attributed to its source. No automations are deployed from this map.</p>`);
  };
  const selector=$('#dataset-select');fetch('/api/company-maps').then(r=>r.json()).then(maps=>{selector.innerHTML=maps.map(m=>`<option value="${esc(m.map_id)}" ${m.map_id===getState().map.map_id?'selected':''}>${esc(m.title)}</option>`).join('');selector.onchange=()=>{location.search='?map='+encodeURIComponent(selector.value)}}).catch(()=>{});
  const refresh=()=>{
    const {map,annotations}=getState();$('.preview-label').textContent=map.scope.synthetic?'Fictional company · AI-mapped':'AI-mapped activity';
    $('.bottom-note').textContent='Activity → AI map → new evidence → revised map. Sources stay linked; questions are not sent automatically. No automations deployed.';
    $('#context-count').textContent=(map.questions?.length||0)+annotations.length;$('#notes-page').onclick=understanding.onclick;
  };
  refresh();return {refresh};
}
