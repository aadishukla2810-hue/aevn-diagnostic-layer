import test from 'node:test';
import assert from 'node:assert/strict';
import {projectActivityMap} from '../project-activity-map.mjs';
const company={company:'Test business',people:[{id:'a'},{id:'b'}],limitations:[]};
const obs=(id,actor,extra={})=>({id,actor_id:actor,day:1,source_id:'source.'+actor,activity:'Read a state',description:'A fictional state',status:'displayed',kind:'reference',business_object_id:'job',...extra});
const review=(questions=[])=>({questions,rules:[],opportunities:[],understanding:[],provenance:{synthetic:true}});
const project=(observations,r,priorMap=null)=>projectActivityMap({company,observations,review:r,day:1,mapId:'test',sourceRoot:'/test',priorMap});
test('questions survive later packets and explicit answers replace their current state',()=>{
  const initial=project([obs('one','a')],review([{id:'question',state:'open',source_ids:['one']} ]));
  const later=project([obs('one','a'),obs('two','b')],review(),initial);
  assert.equal(later.questions[0].state,'open');
  const answered=project([obs('one','a'),obs('two','b')],review([{id:'question',state:'answered_as_report',source_ids:['two']}]),later);
  assert.equal(answered.questions.length,1);assert.equal(answered.questions[0].state,'answered_as_report');
  assert.equal(initial.questions[0].state,'open');
});
test('same message ID in a different namespace does not establish a handoff',()=>{
  const outgoing=obs('sent','a',{message:{id:'m',namespace:'one',channel:'c',direction:'outgoing',counterpart_actor_id:'b'}});
  const different=obs('seen','b',{message:{id:'m',namespace:'two',channel:'c',direction:'incoming',counterpart_actor_id:'a'}});
  const map=project([outgoing,different],review());
  assert.equal(map.handoffs[0].receipt_observed,false);
  assert.equal(map.edges.filter(e=>e.relation==='matched_message_handoff').length,0);
  different.message.namespace='one';
  assert.equal(project([outgoing,different],review()).handoffs[0].receipt_observed,true);
});
test('analysis cannot cite unavailable future activity',()=>{
  assert.throws(()=>project([obs('today','a')],review([{id:'q',source_ids:['tomorrow']} ])),/unavailable source/);
});
