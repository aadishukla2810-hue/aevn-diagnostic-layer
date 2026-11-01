const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function mountSimulationReview(state, {openDialog, toast}) {
  const manifestUrl = state.map.scope?.simulation_manifest_url;
  if (!manifestUrl) return;
  try {
    const response = await fetch(manifestUrl); if(!response.ok) throw Error('Simulation report unavailable.');
    const run = await response.json();
    const controls = document.querySelector('.map-evidence-controls');
    document.querySelector('#revision-select').parentElement.hidden = true;
    document.querySelector('#map-changes').hidden = true;
    const dataset = document.querySelector('#dataset-select');
    dataset.innerHTML = `<option>${escape(run.company)} · simulation</option>`; dataset.disabled = true;
    const label = document.createElement('label'); label.innerHTML = `Business day <select id="simulation-day">${run.days.map(d=>`<option value="${d.revision}" ${d.day===state.map.simulation_day?'selected':''}>Day ${d.day} · ${escape(d.title)}</option>`).join('')}</select>`;
    controls.prepend(label);
    document.querySelector('#simulation-day').onchange = event => { const url = new URL(location); url.searchParams.set('at',event.target.value); url.searchParams.set('map',state.map.map_id); location.assign(url); };
    const latest = document.createElement('a');latest.className='outline-btn';latest.textContent='Latest map';latest.href='?map='+encodeURIComponent(state.map.map_id);controls.append(latest);
    const button = document.createElement('button');button.id='simulation-results';button.textContent='Simulation results';button.className='outline-btn';controls.append(button);
    const understanding = document.createElement('button');understanding.id='simulation-understanding';understanding.textContent='Understanding & questions';understanding.className='outline-btn';controls.append(understanding);
    understanding.onclick=()=>openDialog(`<div class="dialog-kicker">Current understanding · Day ${state.map.simulation_day}</div><h2 id="dialog-title">What we know, and what is still open.</h2><div class="loop-list">${state.map.current_understanding.map(text=>`<article><p>${escape(text)}</p></article>`).join('')}${state.map.questions.map(q=>`<article><small>${escape(q.state.replaceAll('_',' '))} · ${escape(q.ask_whom)}</small><h3>${escape(q.ask)}</h3>${q.answer?`<p>${escape(q.answer)}</p>`:''}<small>Evidence: ${q.source_ids.map(escape).join(', ')}</small></article>`).join('')}</div><p class="form-note">Earlier questions remain in the ledger. Answers retain their evidence state; a reported physical action does not become filmed truth.</p>`);
    document.querySelector('.preview-label').textContent=`Fictional company · Day ${state.map.simulation_day}`;
    document.querySelector('.bottom-note').textContent='Five virtual days · Invented people and work data · No videos or real automations. View source datasets on any step.';
    button.onclick = () => {
      openDialog(`<div class="dialog-kicker">${escape(run.company)} · Five virtual days</div><h2 id="dialog-title">What changed, and did it help?</h2><p class="intro">${escape(run.summary)}</p><div class="facts"><div><span>Employees / source packets</span><b>${run.employee_count} / ${run.source_packet_count}</b></div><div><span>Activity observations</span><b>${run.observation_count}</b></div><div><span>Actual automations deployed</span><b>0 · roleplay only</b></div></div><div class="loop-list">${run.days.map(d=>`<article><small>Day ${d.day} · ${escape(d.date)}</small><h3>${escape(d.title)}</h3><p>${escape(d.summary)}</p><a class="source-link" href="?map=${encodeURIComponent(state.map.map_id)}&at=${d.revision}">Explore this day's map →</a></article>`).join('')}${run.outcomes.map(o=>`<article><small>${escape(o.subject)} · simulated result</small><h3>${escape(o.result)}</h3><p>${escape(o.detail)}</p></article>`).join('')}</div><p class="form-note">${escape(run.validation_scope)}</p><a class="source-link" href="${escape(manifestUrl)}" target="_blank" rel="noopener">Open structured run report</a>`);
    };
  } catch(error) { toast(error.message); }
}
