// Scenario-specific roleplay inputs. The shared service/projector contain no Juniper rules.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {createHash} from 'node:crypto';
import {projectActivityMap} from '../../project-activity-map.mjs';

const root = resolve(import.meta.dirname, '../../..');
const directory = join(root,'simulation/evidence/juniper-loop-20261023');
const replay = process.argv.includes('--replay');
const base = process.env.AEVN_SIMULATION_SERVER || 'http://127.0.0.1:5195';
const mapId = 'juniper.five-day-loop-v2';
const sourceRoot = '/simulation/evidence/juniper-loop-20261023';
const endpoint = base+'/api/company-maps/'+mapId;
const read = async file => JSON.parse(await readFile(join(directory,file),'utf8'));
const write = async (file,value) => {const path=join(directory,file);await mkdir(resolve(path,'..'),{recursive:true});await writeFile(path,JSON.stringify(value,null,2)+'\n');};
const company = await read('input/company.json');
let state; const response=await fetch(endpoint);if(response.ok)state=await response.json();else if(response.status!==404)throw Error('Map service unavailable.');
if(state&&!replay)throw Error('Simulation already exists. Use --replay to verify idempotency; do not overwrite its first run.');
const initialRevision=state?.revision||0;
async function post(operation,key,body) {
  const response=await fetch(endpoint+'/'+operation,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_id:'juniper-roleplay-v1-'+key,expected_revision:state?.revision||0,...body})});
  const result=await response.json();if(!response.ok)throw Error(result.error);state=result;return result;
}
const ref = id=>'activity.'+id;
const recordId = alias=>state.records.find(r=>r.simulation_record_id===alias)?.id;
async function record(alias,kind,title,detail,sources,links=[]) {
  return post('records','record-'+alias,{value:{simulation_record_id:alias,synthetic:true,real_deployment:false,kind,title,detail,source:'Fictional activity observations: '+sources.join(', '),source_ids:sources,author:'Primary assistant · synthetic roleplay analysis',node_ids:sources.map(ref),links:links.map(alias=>{const id=recordId(alias);if(!id)throw Error('Missing linked record '+alias);return id;})}});
}
async function annotation(alias,node,question,answer,author,sourceIds=[]) {
  return post('annotations','annotation-'+alias,{value:{simulation_key:alias,node:ref(node),question,answer,author,type:answer?'Simulated employee answer':'Simulation question',reference:sourceIds.join(', '),synthetic:true,source_ids:sourceIds}});
}
const days=[];let observations=[],priorMap=null;
for(let day=1;day<=5;day++) {
  const packet=await read(`input/day-0${day}.json`),review=await read(`analysis/day-0${day}.json`);
  observations.push(...packet.observations);
  const resolutions=[];
  if(day===2){
    await annotation('answer.q.qc','d1.ben.qc-report','What follows the physical check?','We sign the paper traveller, put the first sheet in the blue tray and tell Eva verbally. This is Ben’s report, not footage.','person.ben',['d2.ben.qc-answer']);
    await annotation('answer.q.stock','d1.omar.stock-request','How much stock is usable?','Ben reports 18 packs total, 4 quarantined and 14 usable. Quality release is still separate.','person.omar',['d2.omar.receive-stock-request']);
    for(const a of state.annotations.filter(a=>['q.qc','q.stock','answer.q.qc','answer.q.stock'].includes(a.simulation_key)))resolutions.push({annotation_id:a.id,explanation:'Included as attributed physical-work context, without independent verification.',source_ids:a.simulation_key.includes('stock')?['d2.omar.receive-stock-request']:['d2.ben.qc-answer','d2.eva.verbal-receipt']});
  }
  if(day===5){
    await annotation('answer.q.rule','d4.leah.rule-report','Confirm the new rule and effective date.','Policy document P-09 confirms the future threshold and date; historical decisions remain unchanged.','person.noah',['d5.noah.confirm-rule']);
    for(const a of state.annotations.filter(a=>['q.rule','answer.q.rule'].includes(a.simulation_key)))resolutions.push({annotation_id:a.id,explanation:'New policy documented for future work; earlier decisions preserved.',source_ids:['d5.noah.confirm-rule','d5.leah.new-quote']});
  }
  const map=projectActivityMap({company,observations,review,day,mapId,sourceRoot,priorMap});
  await post('publish','day-'+day,{map,source_root:sourceRoot,author:'Synthetic replay · authored analysis + generic evidence projection',reason:`Day ${day}: ${review.title}`,annotation_resolutions:resolutions});
  if(!replay){await write(`maps/day-0${day}.json`,map);await write(`maps/day-0${day}.state.json`,state);}
  if(day===1){
    for(const q of review.questions)await annotation(q.id,q.node,q.ask,'',q.ask_whom,q.source_ids);
  }
  if(day===2){
    for(const o of review.opportunities)await record('op.'+o.id,o.type,o.title,o.detail+' Success: '+o.success_measure+' Owner: '+o.owner+'. Rollback: '+o.rollback,o.sources);
  }
  if(day===3){
    for(const t of review.trials)await record(t.id,'Assumed trial · '+t.state,t.id+' · '+t.state,t.detail,t.sources,['op.'+t.opportunity_id]);
    await record('feedback.A1','Attributed employee feedback','Leah asks for a clearer handoff label','Leah says the pilot seems useful but Matched is confusing. This is one person’s explicit opinion, not inferred sentiment.',['d3.leah.feedback'],['trial.A1']);
    await record('early-effort.A2','Early simulated measurement','Draft handling looks quicker before rework','Two pilot cases show 4 active minutes each versus 12 each for two different baseline cases. Small sample; wait for failures and rework before calling it a benefit.',['d1.noah.baseline','d3.noah.pilot-measure'],['trial.A2']);
  }
  if(day===4){
    await record('failure.A2','Simulated failure report','Retry creates duplicate invoice drafts','The same quote event creates two drafts. Neither was sent. Preserve the failure and investigate idempotency.',['d4.noah.duplicate-failure'],['trial.A2']);
    await record('pause.A2','Simulated rollback / pause','Invoice pilot paused; manual preparation restored','A2 is paused; the duplicate is archived under finance review and manual preparation is retained until retry behavior is verified. No repair or restart is assumed.',['d4.noah.pause-pilot','d4.noah.rework'],['failure.A2']);
    await record('label.A1','Simulated trial adjustment','Clarify approval matched versus released','Assumed A1 wording now explicitly says waiting for planner release. Human authority and quality gates are unchanged.',['d4.isha.label-update'],['feedback.A1','trial.A1']);
    await record('feedback.P1','Attributed employee feedback','QC marker helps but is sometimes forgotten','Ben reports fewer repeated questions and occasional forgotten markers. No measured use rate or time saving is available.',['d4.ben.qc-feedback'],['trial.P1']);
    await record('delivery-conflict','Workflow clarification','Booked collection is not customer delivery','A misleading customer message is contradicted by dispatch evidence. Preserve both source states; final delivery remains open.',['d4.leah.wrong-delivered','d4.eva.correct-delivery'],[]);
    await annotation('q.rule','d4.leah.rule-report','Can finance confirm the threshold, effective date and non-retrospective scope?','','person.noah',['d4.leah.rule-report']);
  }
  if(day===5){
    const measurement=observations.find(o=>o.measurements?.metric==='eligible_proof_handoff_adoption').measurements;
    const used=new Set(measurement.used_cases).size,eligible=new Set(measurement.eligible_cases).size;
    const efforts=observations.filter(o=>o.measurements?.metric==='invoice_draft_active_minutes').map(o=>o.measurements);
    const vals=m=>Object.values(m.cases),sum=xs=>xs.reduce((a,b)=>a+b,0);
    const baseline=vals(efforts[0]),pilot=vals(efforts[1]);
    const expected=sum(baseline)/baseline.length*pilot.length;
    const handling=sum(pilot),rework=sum(Object.values(observations.find(o=>o.measurements?.metric==='invoice_duplicate_rework_minutes').measurements.cases));
    const metrics={proof_handoff:{used,eligible,adoption_percent:used/eligible*100,source_ids:['d5.leah.adoption'],excluded_cases:measurement.excluded_cases},invoice_pilot:{baseline_cases:baseline.length,pilot_cases:pilot.length,baseline_average_active_minutes:sum(baseline)/baseline.length,pilot_handling_minutes:handling,expected_baseline_minutes_for_pilot_count:expected,rework_minutes:rework,gross_minutes_saved:expected-handling,net_minutes_saved:expected-handling-rework,causal_benefit_proven:false,source_ids:['d1.noah.baseline','d3.noah.pilot-measure','d4.noah.rework']}};
    await record('outcome.A1','Simulated adoption result','Proof handoff used on 3 of 4 eligible jobs (75%)','JP-806 is excluded because artwork approval is absent. One eligible job bypassed A1. Stale-proof blocking and uptake are encouraging; net business benefit is not proven.',['d5.leah.adoption','d3.isha.approval-event'],['trial.A1','label.A1']);
    await record('outcome.A2','Simulated net effort result','Invoice pilot costs 4 extra active minutes in this sample',`Expected baseline effort ${expected} minutes minus ${handling} handling minutes and ${rework} rework minutes = ${expected-handling-rework} net minutes saved. Different cases, n=2; not a causal estimate. Pilot remains paused.`,metrics.invoice_pilot.source_ids.concat('d5.noah.paused-still'),['trial.A2','early-effort.A2','failure.A2','pause.A2']);
    await record('outcome.P1','Uncertain process-change outcome','QC handoff adoption still needs evidence','There is a visible marker and attributed positive feedback, but forgotten markers and absent afternoon evidence prevent a measured effectiveness claim.',['d3.ben.qc-marker','d4.ben.qc-feedback','d5.ben.absent-context'],['trial.P1','feedback.P1']);
    if(!replay)await write('metrics.json',metrics);
  }
  days.push({day,date:company.business_days[day-1],title:review.title,summary:review.summary,revision:state.revision,map_version:map.version,observations:observations.length});
  if(!replay)await write(`maps/day-0${day}.end-state.json`,state);
  priorMap=map;
  console.log(`Day ${day}: ${observations.length} observations, ${map.nodes.length} nodes, ${map.edges.length} edges; service revision ${state.revision}`);
}
const manifest={schema_version:'aevn.synthetic-loop-run/1',company:company.company,map_id:mapId,synthetic:true,real_deployment:false,source_packet_count:30,employee_count:company.people.length,observation_count:observations.length,days,
 summary:'Six fictional employees across five virtual days. Activity is mapped, opportunities are proposed, pilots are assumed, failures and feedback arrive, then maps and decisions are revised.',
 outcomes:[{subject:'A1 · proof handoff',result:'75% eligible adoption; benefit not proven',detail:'3 of 4 eligible jobs use the assumed pilot. One bypass and an excluded unapproved job remain explicit.'},{subject:'A2 · invoice drafts',result:'Paused after duplicate drafts; sampled net effort is worse',detail:'16 gross handling minutes saved minus 20 rework minutes = 4 extra minutes. No real automation was built.'},{subject:'P1 · physical QC handoff',result:'Promising feedback, insufficient measured coverage',detail:'The marker is visible and feedback is attributed. Missing afternoon evidence prevents a complete adoption claim.'}],
 validation_scope:'Authored end-to-end simulation and service replay, not a blinded AI accuracy benchmark. Semantic interpretation was supplied by the primary assistant; the production automatic analyst remains unconnected.',
 analysis_method:'Primary-assistant-authored analysis plus generic observation projection. No separate model call or actual recording was used.'};
if(!replay){await write('run-summary.json',manifest);await write('final-state.json',state);}
const after=await(await fetch(endpoint)).json();
const receipt={replay,initial_revision:initialRevision,final_revision:after.revision,revision_delta:after.revision-initialRevision,records:after.records.length,annotations:after.annotations.length,real_deployment:false,sha256_current_map:createHash('sha256').update(JSON.stringify(after.map)).digest('hex')};
if(replay&&receipt.revision_delta!==0)throw Error('Replay duplicated state.');
await write(replay?'replay-receipt.json':'run-receipt.json',receipt);console.log(JSON.stringify(receipt));
