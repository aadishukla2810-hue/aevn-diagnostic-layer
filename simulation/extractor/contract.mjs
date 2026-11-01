// Pilot format: separate from the older Mac event-draft schema.
export const object=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
const str={type:'string'},array=items=>({type:'array',items});
const claim=object({id:str,actor:str,description:str,kind:{type:'string',enum:['observed','reported','inferred']},evidence:array(str),uncertainty:str});
export const workflowSchema=object({
 schema:{type:'string',enum:['aevn.video-workflow-pilot.v2']},
 summary:str,
 workflows:array(object({id:str,title:str,instanceReferences:array(str),trigger:str,steps:array(claim),
  handoffs:array(object({fromStep:str,toStep:str,toActor:str,receiptStatus:{type:"string",enum:["sent_only","received","acted_upon"]},description:str,evidence:array(str)})),outcome:str})),
 questions:array(object({id:str,askRole:str,question:str,whyNeeded:str,relatedSteps:array(str)})),
 limitations:array(str)
});
export function frameId(recordingId,second){return `${recordingId}@${second}`;}
export function validateFrameRequest(catalog,args){
 if(!args||Object.keys(args).some(k=>!['recordingId','seconds'].includes(k)))throw Error('Unexpected arguments');
 const entry=catalog.find(r=>r.id===args.recordingId);
 if(!entry)throw Error('Unknown recording');
 if(!Array.isArray(args.seconds)||args.seconds.length<1||args.seconds.length>6)throw Error('Request 1-6 timestamps');
 if(args.seconds.some(s=>!Number.isInteger(s)||s<0||s>=entry.durationSeconds))throw Error('Timestamp out of range');
 if(new Set(args.seconds).size!==args.seconds.length)throw Error('Duplicate timestamp');
 return entry;
}
export function validateWorkflow(value,catalog,receipts){
 // Schema is checked by Codex; independently check shape and every evidence link.
 const exact=(x,keys)=>{if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).sort().join()!==[...keys].sort().join())throw Error('Invalid object shape');};
 const string=x=>{if(typeof x!=='string')throw Error('Expected string');};
 const strings=x=>{if(!Array.isArray(x))throw Error('Expected list');x.forEach(string);};
 exact(value,['schema','summary','workflows','questions','limitations']);
 if(value.schema!=='aevn.video-workflow-pilot.v2')throw Error('Wrong schema');string(value.summary);strings(value.limitations);
 if(!Array.isArray(value.workflows)||!Array.isArray(value.questions))throw Error('Expected workflows and questions');
 const seen=new Set(receipts.filter(r=>r.kind==='frame').map(r=>r.evidenceId)),ids=new Set(),steps=new Set();
 const unique=id=>{string(id);if(!/^[a-z][a-z0-9-]*$/.test(id)||ids.has(id))throw Error('Invalid or duplicate ID');ids.add(id);};
 const refs=refs=>{strings(refs);if(!refs.length||refs.some(r=>!seen.has(r)))throw Error('Evidence was not inspected');};
 for(const w of value.workflows){exact(w,['id','title','instanceReferences','trigger','steps','handoffs','outcome']);unique(w.id);[w.title,w.trigger,w.outcome].forEach(string);strings(w.instanceReferences);
  if(!Array.isArray(w.steps)||!w.steps.length||!Array.isArray(w.handoffs))throw Error('Invalid workflow');
  for(const s of w.steps){exact(s,['id','actor','description','kind','evidence','uncertainty']);unique(s.id);steps.add(s.id);[s.actor,s.description,s.uncertainty].forEach(string);if(!['observed','reported','inferred'].includes(s.kind))throw Error('Invalid claim kind');refs(s.evidence);}
 }
 for(const w of value.workflows)for(const h of w.handoffs){exact(h,['fromStep','toStep','toActor','receiptStatus','description','evidence']);if(!steps.has(h.fromStep)||(h.toStep!==''&&!steps.has(h.toStep)))throw Error('Unknown handoff step');string(h.toActor);if(!['sent_only','received','acted_upon'].includes(h.receiptStatus))throw Error('Invalid handoff receipt status');if(h.receiptStatus==='sent_only'&&h.toStep!=='')throw Error('Sent-only handoffs cannot imply a recorded receiving step');string(h.description);refs(h.evidence);}
 for(const q of value.questions){exact(q,['id','askRole','question','whyNeeded','relatedSteps']);unique(q.id);[q.askRole,q.question,q.whyNeeded].forEach(string);strings(q.relatedSteps);if(q.relatedSteps.some(s=>!steps.has(s)))throw Error('Unknown question step');}
 const coverage=catalog.map(r=>{const times=[...new Set(receipts.filter(x=>x.kind==='frame'&&x.recordingId===r.id).map(x=>x.second))].sort((a,b)=>a-b);
  if(!times.length)throw Error(`Recording never inspected: ${r.id}`);
  return {recordingId:r.id,inspectedFrames:times.length,durationSeconds:r.durationSeconds,
   largestUnsampledGapSeconds:Math.max(times[0],r.durationSeconds-1-times.at(-1),...times.slice(1).map((t,i)=>t-times[i]))};});
 return {status:'structurally_valid_unreviewed',coverage,claimCount:value.workflows.reduce((n,w)=>n+w.steps.length,0),
  caveat:'Valid evidence IDs and sampling do not establish semantic accuracy. Requires independent review.'};
}
export function renderWorkflow(value,catalog,validation){
 const lines=['# Recorded workflow map — pilot draft','',value.summary,'','Status: unreviewed; synthetic simulation evidence.',''];
 for(const w of value.workflows){lines.push(`## ${w.title}`,'',`Instances: ${w.instanceReferences.join(', ')||'Not established'}`,`Trigger: ${w.trigger}`,'');
  for(const s of w.steps)lines.push(`### ${s.id} · ${s.actor}`,'',`**${s.kind}** — ${s.description}`,`Evidence: ${s.evidence.map(e=>'`'+e+'`').join(', ')}`,s.uncertainty?`Uncertainty: ${s.uncertainty}`:'','');
  if(w.handoffs.length){lines.push('Handoffs:','');for(const h of w.handoffs)lines.push(`- ${h.fromStep} → ${h.toStep||h.toActor+' (recipient action unconfirmed)'} [${h.receiptStatus}]: ${h.description} (${h.evidence.join(', ')})`);lines.push('');}
  lines.push(`Outcome: ${w.outcome}`,'');
 }
 lines.push('## Questions for employees','');for(const q of value.questions)lines.push(`- **${q.askRole}:** ${q.question} ${q.whyNeeded} [${q.id}; ${q.relatedSteps.join(', ')}]`);
 lines.push('','## Limits','',...value.limitations.map(l=>'- '+l),'','## Recording evidence','');
 for(const r of catalog){const c=validation.coverage.find(x=>x.recordingId===r.id);lines.push(`- ${r.id}: ${r.durationSeconds}s; SHA-256 ${r.sha256}; ${c.inspectedFrames} inspected frames; largest unsampled gap ${c.largestUnsampledGapSeconds}s.`);}
 lines.push('',validation.caveat,'');return lines.join('\n');
}
export function reviewMetrics(review){
 const supported=review.claims.filter(c=>c.verdict==='supported').length,total=review.claims.length;
 const visible=review.requiredFacts.filter(f=>f.visibleInActualExecution==='yes'),covered=visible.filter(f=>f.covered).length;
 const supportedStepRate=total?supported/total:null,coverageRate=visible.length?covered/visible.length:null;
 const majorUnsupported=review.claims.filter(c=>c.verdict==='unsupported'&&c.severity==='major').length;
 const majorUnresolvedClaims=review.claims.filter(c=>c.verdict!=='supported'&&c.severity==='major').length;
 return {supportedSteps:supported,totalSteps:total,supportedStepRate,visibleRequiredFacts:visible.length,coveredVisibleFacts:covered,coverageRate,majorUnsupported,majorUnresolvedClaims,
  passesInitialDiagnosticGate:supportedStepRate!==null&&supportedStepRate>=.95&&coverageRate!==null&&coverageRate>=.90&&majorUnresolvedClaims===0,
  status:'agent_diagnostic_not_human_certified'};
}
export function validateReviewEvidence(review,reads){
 const seen=new Set(reads.map(r=>r.evidenceId));
 for(const c of review.claims){
  if(!c.evidence.length||c.evidence.some(e=>!seen.has(e)))throw Error('Reviewer cited uninspected evidence');
  if(c.severity==='major'&&c.verdict!=='supported'&&!reads.some(r=>r.batchSize===1&&c.evidence.includes(r.evidenceId)))throw Error('Major review claim requires an isolated frame recheck');
 }
 for(const f of review.requiredFacts)if(f.evidence.some(e=>!seen.has(e))||(f.visibleInActualExecution==='yes'&&!f.evidence.length))throw Error('Fact lacks reviewed evidence');
}
