import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareActivityInput, validateSynthesis } from '../lib/activity-map-mapper.mjs';
import { CompanyMapStore } from '../lib/company-map-store.mjs';
import { ActivityMapIngest } from '../lib/activity-map-ingest.mjs';

// Infrastructure tests use explicit mock model output. They are not an AI score.
const company={name:'Test organization',synthetic:true,people:[{id:'a',display_name:'A'},{id:'b',display_name:'B'}]};
const observation=(id,actor='a')=>({id,actor_id:actor,source_id:'p1',activity:'Read item '+id,description:'Displayed test state '+id,evidence_state:'observed'});
const packet=(observations=[observation('one')])=>({source_id:'p1',observations});
const bundle=()=>({company,packets:[packet()]});
function output(input,prior=null){return {title:'Test map',nodes:input.observations.map(o=>({id:'step.'+o.id,actor_id:o.actor_id,participant_ids:[],label:o.activity,kind:'activity',status:'displayed',summary:o.description,observation_ids:[o.id],evidence_state:o.evidence_state==='reported'?'reported':'observed',business_object_ids:[],execution_observed:o.evidence_state!=='reported',limits:[]})),edges:[],understanding:[{statement:'Supplied states are visible.',source_ids:[input.observations[0].id],evidence_state:'observed'}],questions:prior?.questions||[],unmapped_observations:[],limitations:[]}}
test('immutable source IDs deduplicate retries and reject changed observations',()=>{
 const b=bundle();assert.equal(prepareActivityInput({...b,packets:[...b.packets,...b.packets]}).observations.length,1);
 const changed=structuredClone(b.packets[0]);changed.observations[0].description='Different content';assert.throws(()=>prepareActivityInput({...b,packets:[...b.packets,changed]}),/changed/);
});
test('unknown citations and silent observation loss are rejected',()=>{
 const i=prepareActivityInput(bundle()),o=output(i);o.nodes[0].observation_ids=['missing'];assert.throws(()=>validateSynthesis(o,i),/unknown observation/);
 const two=prepareActivityInput({company,packets:[packet([observation('one'),observation('two')])]});assert.throws(()=>validateSynthesis(output(i),two),/silently disappeared/);
});
test('message namespace and endpoint sources must match before a handoff is observed',()=>{
 const a=observation('one'),b=observation('two','b');a.message={namespace:'n',channel:'c',id:'same',direction:'outgoing',counterpart_actor_id:'b'};b.message={namespace:'other',channel:'c',id:'same',direction:'incoming',counterpart_actor_id:'a'};
 const i=prepareActivityInput({company,packets:[packet([a,b])]}),o=output(i);o.edges=[{id:'e',from:'step.one',to:'step.two',relation:'Read sent message',basis:'matched_message',observation_ids:['one','two']}];assert.throws(()=>validateSynthesis(o,i),/reciprocal/);
 b.message.namespace='n';const matched=prepareActivityInput({company,packets:[packet([a,b])]});assert.doesNotThrow(()=>validateSynthesis(o,matched));
 o.edges[0].from='step.two';o.edges[0].to='step.one';assert.throws(()=>validateSynthesis(o,matched),/reciprocal/);
});
test('reported physical work cannot be upgraded to observed execution',()=>{
 const r=observation('report');r.evidence_state='reported';const i=prepareActivityInput({company,packets:[packet([r])]}),o=output(i);assert.doesNotThrow(()=>validateSynthesis(o,i));o.nodes[0].execution_observed=true;assert.throws(()=>validateSynthesis(o,i),/Report-only/);
});
test('updates retain old step IDs, sources and question ledger',()=>{
 const i=prepareActivityInput(bundle()),o=output(i);const prior={nodes:structuredClone(o.nodes),questions:[{id:'q',ask:'Who checks?',ask_whom:'a',source_ids:['one'],state:'open',answer:'',answer_source_ids:[]}]};
 assert.throws(()=>validateSynthesis(o,i,prior),/dropped a prior question/);o.questions=prior.questions;assert.doesNotThrow(()=>validateSynthesis(o,i,prior));o.nodes[0].id='changed';assert.throws(()=>validateSynthesis(o,i,prior),/prior step ID/);
});
async function setup(t,runner){const dir=await mkdtemp(join(tmpdir(),'aevn-map-test-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new CompanyMapStore(join(dir,'maps'));const engine=new ActivityMapIngest({store,ledgerRoot:join(dir,'ledger'),publicRoot:join(dir,'public'),modelRunner:runner});return {store,engine}}
const mockRunner=async ({prompt})=>{const data=JSON.parse(prompt.split('SUPPLIED DATA:\n')[1]),i=prepareActivityInput(data);return {output:output(i,data.prior_map),receipt:{transport:'unit-mock',requested_model:'mock'},events:''}};
test('incremental ingestion merges evidence and replay avoids a second model call/revision',async t=>{
 let calls=0;const {store,engine}=await setup(t,async p=>{calls++;return mockRunner(p)}),id='test.ingestion';const req={request_id:'first',expected_revision:0,source_root:'/simulation/evidence/test',...bundle()};
 const a=await engine.ingest(id,req);assert.equal(a.state.revision,1);assert.equal(calls,1);
 const replay=await engine.ingest(id,req);assert.equal(replay.replayed,true);assert.equal(replay.model_called,false);assert.equal(calls,1);
 const second={request_id:'next',expected_revision:1,source_root:req.source_root,packets:[{source_id:'p2',observations:[{...observation('two','b'),source_id:'p2'}]}]};const b=await engine.ingest(id,second);assert.equal(b.state.revision,2);assert.equal(b.state.map.nodes.length,2);assert.equal(calls,2);
 await engine.ingest(id,second);assert.equal(calls,2);assert.equal((await store.history(id)).length,2);
});
test('a rejected model output never replaces a saved map or fabricates fallback analysis',async t=>{
 let fail=false;const {engine,store}=await setup(t,async p=>{const r=await mockRunner(p);if(fail)r.output.nodes[0].observation_ids=['invented'];return r});const id='test.failure',req={request_id:'one',expected_revision:0,source_root:'/simulation/evidence/test',...bundle()};await engine.ingest(id,req);fail=true;
 await assert.rejects(engine.ingest(id,{request_id:'two',expected_revision:1,source_root:req.source_root,packets:[{source_id:'p2',observations:[{...observation('two'),source_id:'p2'}]}]}),/failed validation/);assert.equal((await store.get(id)).revision,1);
});
test('concurrent human changes survive a stale model publication',async t=>{
 let store;const built=await setup(t,async p=>{const r=await mockRunner(p);if(store&&await store.get('test.conflict'))await store.mutate('test.conflict',{request_id:'human',expected_revision:1,value:{node:'step.one',author:'A',question:'Who checks?'}},'annotate');return r});store=built.store;const req={request_id:'one',expected_revision:0,source_root:'/simulation/evidence/test',...bundle()};await built.engine.ingest('test.conflict',req);
 await assert.rejects(built.engine.ingest('test.conflict',{request_id:'two',expected_revision:1,source_root:req.source_root,packets:[{source_id:'p2',observations:[{...observation('two'),source_id:'p2'}]}]}),{status:409});assert.equal((await store.get('test.conflict')).annotations.length,1);assert.equal((await store.get('test.conflict')).map.nodes.length,1);
});
test('local public preview refuses non-synthetic input',async t=>{
 const {engine}=await setup(t,mockRunner);await assert.rejects(engine.ingest('real',{request_id:'one',expected_revision:0,source_root:'/simulation/evidence/test',company:{...company,synthetic:false},packets:[packet()]}),/fictional/);
});
