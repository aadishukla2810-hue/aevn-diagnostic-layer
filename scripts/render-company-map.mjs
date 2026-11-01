import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
// Readable view rendered only from the authoritative map, without additional facts.
for(const input of process.argv.slice(2)){
  const path=resolve(input),m=JSON.parse(await readFile(path,'utf8'));
  const people=new Map([...m.employees,...m.other_participants].map(p=>[p.id,p.display_name||p.name_as_displayed]));
  const lines=[`# ${m.title}`,'',`Map: ${m.map_id} · Version: ${m.version}`,'',m.scope.synthetic?'**Synthetic dataset simulation. No video or real deployment exists.**':'Evidence-backed map; source qualifications apply.','','## Current understanding',...(m.current_understanding||[]).map(x=>'- '+x),'','## Employee activity'];
  for(const employee of m.employees){
    lines.push('',`### ${employee.display_name} · ${employee.displayed_role}`);
    for(const id of employee.observed_step_ids_in_local_order){const n=m.nodes.find(n=>n.id===id);lines.push('',`#### ${n.label}`,`ID: ${n.id} · ${n.evidence_state||n.status} · ${n.business_object_id||''}`,n.summary,`Evidence: ${n.observation_ids.join(', ')}`);}
  }
  lines.push('','## Connected relationships');
  for(const e of m.edges)lines.push(`- ${e.from} → ${e.to}: ${e.relation} [${e.epistemic_status}] · ${e.observation_ids.join(', ')}`);
  lines.push('','## Handoffs');
  for(const h of m.handoffs)lines.push(`- ${people.get(h.sender_actor_id)} → ${people.get(h.receiver_actor_id)} · ${h.message_key} · ${h.receipt_observed?'receiver evidence present':'receipt not observed'} · ${h.outgoing_observation_id}${h.receiving_observation_id?', '+h.receiving_observation_id:''}`);
  lines.push('','## Questions');
  for(const q of m.questions||[])lines.push(`- ${q.ask} [${q.state}]${q.answer?' '+q.answer:''} · ${q.source_ids.join(', ')}`);
  lines.push('','## Rules',JSON.stringify(m.rules||[],null,2),'','## Method and limits',JSON.stringify(m.analysis_provenance,null,2),...(m.input_limitations||[]).map(x=>'- '+x));
  await writeFile(path.replace(/\.json$/,'.md'),lines.join('\n')+'\n');
}
