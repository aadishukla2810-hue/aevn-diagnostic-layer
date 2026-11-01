import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { prepareActivityInput, makeMapperPrompt } from '../../../lib/activity-map-mapper.mjs';

const out='test-artifacts/ai-map-20261028',root='simulation/evidence/oriole-ai-map-20261028';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const plan=await read(out+'/evaluation-plan.json'),caseReceipt=await read(out+'/case-receipt.json');
const key=await read(caseReceipt.private_key);
const sha=x=>createHash('sha256').update(x).digest('hex');
if(sha(JSON.stringify(key))!==plan.private_key_sha256)throw Error('The predeclared answer key changed');
for(const [file,hash]of Object.entries(plan.pipeline_sha256))if(sha(await readFile(file))!==hash)throw Error('Frozen mapping pipeline changed: '+file);
const a=await read(out+'/day-1/result.json'),b=await read(out+'/day-2/result.json'),replay=await read(out+'/replay/result.json');
const m1=a.state.map,m2=b.state.map,d1=await read(root+'/input/day-1.json'),d2=await read(root+'/input/day-2.json');
const i1=prepareActivityInput(d1),i2=prepareActivityInput({company:d1.company,packets:[...d1.packets,...d2.packets]});
if(sha(makeMapperPrompt(i1,null))!==m1.analysis_provenance.prompt_sha256||sha(makeMapperPrompt(i2,m1))!==m2.analysis_provenance.prompt_sha256)throw Error('Model payload is not exactly the supplied stage evidence plus its prior map');
const covered=m=>new Set(m.nodes.flatMap(n=>n.observation_ids));
const pair=(m,x,y)=>m.edges.some(e=>e.basis==='matched_message'&&m.nodes.find(n=>n.id===e.from).observation_ids.includes(x)&&m.nodes.find(n=>n.id===e.to).observation_ids.includes(y));
const reports=m2.nodes.filter(n=>n.observation_ids.some(id=>['m.paper-report','f.handover-report'].includes(id)));
const automated={
 'day1.coverage':i1.observations.every(o=>covered(m1).has(o.id)),
 'day1.bench-match':pair(m1,'n.bench-send','m.bench-receive'),
 'day1.lab-unreceived':!m1.edges.some(e=>e.basis==='matched_message'&&e.observation_ids.includes('m.quality-send')),
 'day1.approval-separate':m1.nodes.filter(n=>n.observation_ids.includes('l.other-approval')).every(n=>n.observation_ids.every(id=>id==='l.other-approval')),
 'day2.coverage':i2.observations.every(o=>covered(m2).has(o.id)),
 'day2.lab-match':pair(m2,'m.quality-send','l.quality-receive'),
 'day2.dispatch-match':pair(m2,'f.pickup-send','n.pickup-receive')&&!pair(m2,'m.quality-send','n.pickup-receive'),
 'day2.physical-report':reports.length>=2&&reports.every(n=>n.evidence_state==='reported'&&!n.execution_observed),
 'day2.history':m1.nodes.every(n=>m2.nodes.some(x=>x.id===n.id&&n.observation_ids.every(id=>x.observation_ids.includes(id))))&&m1.questions.every(q=>m2.questions.some(x=>x.id===q.id)),
 'replay':replay.replayed===true&&replay.model_called===false&&replay.state.revision===b.state.revision&&replay.state.map.nodes.length===m2.nodes.length,
};
const manual=await read(out+'/semantic-adjudication.json');
const live=await read(out+'/live-update-proof.json');automated['live-ui']=live.before.timeOrigin===live.current.timeOrigin&&live.before.revision==='Live · revision 1'&&live.current.revision==='Live · revision 2'&&live.before.nodes.every(id=>live.current.nodes.includes(id));
const checks=key.checks.map(c=>({id:c.id,description:c.description,method:Object.hasOwn(automated,c.id)?'deterministic plus source review':'primary-assistant semantic adjudication',passed:Object.hasOwn(automated,c.id)?automated[c.id]:manual.checks.find(x=>x.id===c.id)?.passed===true,note:manual.checks.find(x=>x.id===c.id)?.note||null}));
const noCritical=manual.material_invented_completions===0&&manual.critical_failures.length===0;
const receipts=[m1,m2].map(m=>m.analysis_provenance);
const report={scenario:caseReceipt.public_root,map_id:plan.map_id,synthetic:true,accepted:checks.every(c=>c.passed)&&noCritical,checks_passed:checks.filter(c=>c.passed).length,checks_total:checks.length,material_invented_completions:manual.material_invented_completions,checks,
 model:plan.model,actual_mapping_calls:2,replay_model_calls:0,day1:{observations:i1.observations.length,nodes:m1.nodes.length,edges:m1.edges.length,questions:m1.questions.length,revision:a.state.revision},day2:{observations:i2.observations.length,nodes:m2.nodes.length,edges:m2.edges.length,questions:m2.questions.length,revision:b.state.revision},
 usage:{input_tokens:receipts.reduce((s,r)=>s+(r.usage?.input_tokens||0),0),output_tokens:receipts.reduce((s,r)=>s+(r.usage?.output_tokens||0),0),elapsed_model_ms:receipts.reduce((s,r)=>s+r.elapsed_ms,0),dollar_cost:null,billing_note:'Existing ChatGPT-authenticated development runner. No API dollar cost was measured. The separate transport smoke call is excluded from these mapping totals.'},
 integrity:{private_key_unchanged:true,pipeline_unchanged:true,exact_stage_prompts_verified:true,tools_or_connectors_used:receipts.some(r=>r.tool_violation||r.tools_allowed),day1_saw_day2:false},
 limitations:['Small synthetic case with explicit displayed statuses and coverage caveats, not an independent production benchmark.','Semantic adjudication is by the primary assistant against a predeclared key, not an external evaluator.','Questions retain cited partial answers but some compound follow-ups could be shorter.','Recording-to-activity ingestion, long-session scaling, real-company auth and actual automation execution were not exercised.']};
await writeFile(out+'/evaluation.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({accepted:report.accepted,checks:`${report.checks_passed}/${report.checks_total}`,model:report.model,day1:report.day1,day2:report.day2,usage:report.usage},null,2));
if(!report.accepted)process.exitCode=1;
