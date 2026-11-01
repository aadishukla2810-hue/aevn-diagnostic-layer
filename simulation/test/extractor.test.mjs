import test from 'node:test';
import assert from 'node:assert/strict';
import {validateFrameRequest,validateWorkflow,renderWorkflow,reviewMetrics,validateReviewEvidence} from '../extractor/contract.mjs';
import {codexArgs} from '../runner/runtime.mjs';
const catalog=[{id:'recording-001',file:'recording-001.mp4',durationSeconds:30,sha256:'test'}];
const receipts=[{kind:'frame',recordingId:'recording-001',second:1,evidenceId:'recording-001@1'}];
const draft=()=>({schema:'aevn.video-workflow-pilot.v2',summary:'A saved note',workflows:[{id:'order-flow',title:'Order review',instanceReferences:['order-a'],trigger:'Request',steps:[{id:'review-request',actor:'Clerk',description:'Saved note is visible',kind:'observed',evidence:['recording-001@1'],uncertainty:''}],handoffs:[],outcome:'Note saved'}],questions:[],limitations:['Sampled frames only']});
test('video reader rejects arbitrary paths, timestamps, oversized requests and extra fields',()=>{
 assert.equal(validateFrameRequest(catalog,{recordingId:'recording-001',seconds:[0,29]}),catalog[0]);
 for(const args of [{recordingId:'../../private-evaluation',seconds:[0]},{recordingId:'recording-001',seconds:[30]},{recordingId:'recording-001',seconds:[-1]},{recordingId:'recording-001',seconds:[1.5]},{recordingId:'recording-001',seconds:[0,0]},{recordingId:'recording-001',seconds:[]},{recordingId:'recording-001',seconds:[0,1,2,3,4,5,6]},{recordingId:'recording-001',seconds:[0],path:'/etc/passwd'}])assert.throws(()=>validateFrameRequest(catalog,args));
});
test('workflow rejects invented citations, missing videos and broken handoffs',()=>{
 const d=draft();assert.equal(validateWorkflow(d,catalog,receipts).status,'structurally_valid_unreviewed');
 d.workflows[0].steps[0].evidence=['recording-001@2'];assert.throws(()=>validateWorkflow(d,catalog,receipts));
 const h=draft();h.workflows[0].handoffs=[{fromStep:'review-request',toStep:'missing',toActor:'Receiver',receiptStatus:'received',description:'handoff',evidence:['recording-001@1']}];assert.throws(()=>validateWorkflow(h,catalog,receipts));
 assert.throws(()=>validateWorkflow(draft(),[...catalog,{id:'recording-002',durationSeconds:3}],receipts));
});
test('Markdown renders the same claims, evidence and unresolved questions',()=>{
 const d=draft();d.questions=[{id:'confirm-delivery',askRole:'Clerk',question:'Was it delivered?',whyNeeded:'Not visible',relatedSteps:['review-request']}];const m=renderWorkflow(d,catalog,validateWorkflow(d,catalog,receipts));
 for(const v of ['Saved note is visible','recording-001@1','Was it delivered?','Not visible','Sampled frames only','28s'])assert.ok(m.includes(v));
});
test('extractor uses separate pixel-only MCP and disables other model tools',()=>{
 const args=codexArgs('extractor').join(' ');assert.ok(args.includes('/extractor/mcp.mjs'));assert.ok(args.includes('web_search="disabled"'));assert.ok(args.includes('--disable shell_tool'));assert.ok(args.includes('--disable multi_agent'));assert.ok(args.includes('--ephemeral'));
});
test('sent-only handoff cannot imply an observed receiving step',()=>{
 const d=draft();d.workflows[0].handoffs=[{fromStep:'review-request',toStep:'review-request',toActor:'Warehouse',receiptStatus:'sent_only',description:'Message sent',evidence:['recording-001@1']}];
 assert.throws(()=>validateWorkflow(d,catalog,receipts));d.workflows[0].handoffs[0].toStep='';assert.doesNotThrow(()=>validateWorkflow(d,catalog,receipts));
 assert.ok(renderWorkflow(d,catalog,validateWorkflow(d,catalog,receipts)).includes('recipient action unconfirmed'));
});

test('major partial support remains an unresolved gate failure',()=>{
 const r={claims:[...Array.from({length:99},()=>({verdict:'supported',severity:'none'})),{verdict:'partially_supported',severity:'major'}],requiredFacts:[{visibleInActualExecution:'yes',covered:true}]};
 const m=reviewMetrics(r);assert.equal(m.supportedStepRate,.99);assert.equal(m.majorUnsupported,0);assert.equal(m.majorUnresolvedClaims,1);assert.equal(m.passesInitialDiagnosticGate,false);
 r.claims.at(-1).verdict='supported';assert.equal(reviewMetrics(r).passesInitialDiagnosticGate,true);
 assert.equal(reviewMetrics({claims:[],requiredFacts:[]}).passesInitialDiagnosticGate,false);
});

test('major review objections need an individually inspected frame',()=>{
 const r={claims:[{verdict:'partially_supported',severity:'major',evidence:['recording-001@1']}],requiredFacts:[]};
 const batch=[{evidenceId:'recording-001@1',batchSize:6}];assert.throws(()=>validateReviewEvidence(r,batch));
 assert.doesNotThrow(()=>validateReviewEvidence(r,[...batch,{evidenceId:'recording-001@1',batchSize:1}]));
 assert.throws(()=>validateReviewEvidence(r,[{evidenceId:'recording-001@2',batchSize:1}]));
});
