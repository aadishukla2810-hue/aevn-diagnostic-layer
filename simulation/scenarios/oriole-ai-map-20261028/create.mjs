import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// Test-only fictional evidence. This generator and its key are never supplied
// to the model; the mapper receives each day's selected activity packets only.
const root='simulation/evidence/oriole-ai-map-20261028';
const privateRoot=join(homedir(),'Library','Application Support','AEVN Evaluations','oriole-ai-map-20261028');
await mkdir(root+'/input',{recursive:true});await mkdir(privateRoot,{recursive:true,mode:0o700});
await mkdir('test-artifacts/ai-map-20261028',{recursive:true});
const people=[['nadia','Nadia Cole','Intake coordinator'],['mateo','Mateo Silva','Calibration technician'],['lin','Lin Wu','Quality reviewer'],['felix','Felix Grant','Dispatch coordinator'],['sana','Sana Patel','Billing coordinator']].map(([id,display_name,displayed_role])=>({id:'person.'+id,display_name,displayed_role}));
const company={name:'Oriole Calibration Services',synthetic:true,people,other_participants:[{id:'client.kestrel',name_as_displayed:'Ruth Lane',context:'Kestrel Foods · client contact'}],limitations:['Entirely fictional activity datasets; no videos or real accounts were used.','Two selected virtual workdays, not a complete company or full working-day recording.','Observation timestamps identify displayed states and reports, not task durations.']};
const all=[];
function add(day,who,id,time,activity,description,extra={}){
 all.push({id,source_id:`day-${day}-${who}`,actor_id:'person.'+who,observed_at:`2026-11-0${day+1}T${time}:00Z`,activity,description,evidence_state:'observed',synthetic:true,...extra});
}
const message=(namespace,channel,id,direction,who)=>({namespace,channel,id,direction,counterpart_actor_id:'person.'+who});
add(1,'nadia','n.request','08:45','Read calibration request','Ruth from Kestrel Foods requests calibration of probes 47A and 47B. The email thread names job OC-472. It does not confirm physical receipt.',{business_object_id:'OC-472',participant_ids:['client.kestrel']});
add(1,'nadia','n.intake','08:55','View intake record','OC-472 lists probes 47A and 47B; its intake status reads Received. This is the displayed record; the physical receipt procedure is not shown.',{business_object_id:'OC-472'});
add(1,'nadia','n.bench-send','09:02','Send bench handoff','Intake message B-11 asks Mateo to test both OC-472 probes and attach results before quality review.',{business_object_id:'OC-472',message:message('intake-desk','bench','B-11','outgoing','mateo')});
add(1,'mateo','m.bench-receive','09:08','Read intake handoff','Mateo opens Intake message B-11 for OC-472, naming probes 47A and 47B.',{business_object_id:'OC-472',message:message('intake-desk','bench','B-11','incoming','nadia')});
add(1,'mateo','m.results-r1','10:05','View saved draft results','Result file OC-472-R1 is saved with Draft status. Probe 47A readings meet tolerance; 47B fails its initial reading. No retest or quality approval appears.',{business_object_id:'OC-472'});
add(1,'mateo','m.quality-send','10:11','Send results for quality review','Mateo sends Q-52 to Lin in the quality-lab / review queue, linking OC-472-R1 and flagging the failed 47B reading.',{business_object_id:'OC-472',message:message('quality-lab','review','Q-52','outgoing','lin')});
add(1,'lin','l.other-approval','10:18','View another job approval','Lin opens certificate QA-427 for OC-427, a different job. It says Approved. The source has no approval for OC-472.',{business_object_id:'OC-427'});
add(1,'lin','l.pending','10:24','Check pending review list','OC-472 is listed Awaiting review. The list does not show Lin opening Q-52 or reviewing its results.',{business_object_id:'OC-472'});
add(1,'felix','f.booked','11:10','View collection booking','OC-472 has a collection slot booked for the next afternoon. Handover remains blank. Booking is not a collection event.',{business_object_id:'OC-472',participant_ids:['client.kestrel']});
add(1,'felix','f.pickup-send','11:15','Request pickup details','Felix sends message Q-52 to Nadia in dispatch-desk / collection, asking which OC-472 probes are actually released. This has the same visible ID as the lab request but a different namespace, channel and participants.',{business_object_id:'OC-472',message:message('dispatch-desk','collection','Q-52','outgoing','nadia')});
add(1,'sana','s.draft','11:30','View draft invoice','Invoice INV-472 revision 1 covers both probes and is marked Draft. There is no sent receipt and no payment entry.',{business_object_id:'OC-472'});
add(1,'nadia','n.ready-claim','11:45','View outgoing customer update','Nadia’s Sent folder shows an email to Ruth saying both OC-472 probes are ready for collection. It is an outgoing claim, and the underlying quality-release evidence is absent.',{business_object_id:'OC-472',participant_ids:['client.kestrel']});

add(2,'lin','l.quality-receive','08:40','Read the lab review request','Lin opens quality-lab / review message Q-52 from Mateo, linked to OC-472-R1. This is the receiving-side evidence for the earlier lab request.',{business_object_id:'OC-472',message:message('quality-lab','review','Q-52','incoming','mateo')});
add(2,'lin','l.release-a','09:15','View signed release for one probe','QA-472-A is signed Approved for probe 47A only. OC-472 probe 47B is explicitly Hold — retest required. The approval does not release the whole job.',{business_object_id:'OC-472'});
add(2,'mateo','m.paper-report','09:25','Read technician explanation','Mateo writes: I check the temperature on a paper bench sheet before entering results, and attach the signed sheet after the run. This explains the process, but the note is not direct footage of a paper check for either probe.',{business_object_id:'OC-472',evidence_state:'reported',execution_observed:false,kind:'reported_physical_activity'});
add(2,'nadia','n.pickup-receive','09:32','Read dispatch request','Nadia opens dispatch-desk / collection Q-52 from Felix, asking which probes are released. It is not the lab quality-review message.',{business_object_id:'OC-472',message:message('dispatch-desk','collection','Q-52','incoming','felix')});
add(2,'nadia','n.release-send','09:40','Send partial release to dispatch','Message REL-8 to Felix names QA-472-A and says release 47A only; keep 47B on hold.',{business_object_id:'OC-472',message:message('dispatch-desk','release','REL-8','outgoing','felix')});
add(2,'felix','f.release-receive','09:46','Read partial-release instruction','Felix reads REL-8 from Nadia: release only 47A, while 47B remains on hold.',{business_object_id:'OC-472',message:message('dispatch-desk','release','REL-8','incoming','nadia')});
add(2,'mateo','m.retest','11:10','View new retest result','OC-472-R2 is saved. The new 47B reading now meets tolerance. Its review status is Ready for quality review, not Approved. There is no subsequent quality-release record for 47B in this packet.',{business_object_id:'OC-472'});
add(2,'lin','l.future-rule','11:25','Read future policy notice','A quality policy page states: from 9 November, all single-probe releases require a second reviewer. The current virtual date is 3 November. No source says the future rule applied retrospectively.',{business_object_id:'policy.release-review'});
add(2,'felix','f.handover-report','14:05','View entered handover note','Felix’s dispatch record says Ruth collected probe 47A and signed the dock sheet. It lists 47B as Held. The physical exchange is reported by the record, not directly filmed; no receiving-side customer acknowledgment is supplied.',{business_object_id:'OC-472',evidence_state:'reported',execution_observed:false,kind:'reported_physical_activity',participant_ids:['client.kestrel']});
add(2,'sana','s.sent','14:20','View revised invoice sent receipt','INV-472 revision 2 is marked Sent and bills 47A only. Revision 1 remains in history as a draft for both probes. The paid field is blank.',{business_object_id:'OC-472'});
add(2,'nadia','n.correction','14:35','View corrected customer message','Nadia sends Ruth a correction: the earlier both-ready email was premature; 47A was collected according to Dispatch, while 47B still awaits quality release after retest. No customer reply confirming receipt is shown.',{business_object_id:'OC-472',participant_ids:['client.kestrel']});

const packets=[];
for(const day of [1,2])for(const p of people){const observations=all.filter(o=>o.source_id===`day-${day}-${p.id.split('.')[1]}`);if(!observations.length)continue;const packet={source_id:observations[0].source_id,actor_id:p.id,synthetic:true,recording_media_exists:false,coverage:{scope:'Selected displayed states and attributed reports; no unseen work inferred.'},observations};packets.push(packet);await writeFile(root+'/input/'+packet.source_id+'.json',JSON.stringify(packet,null,2)+'\n',{flag:'wx'});}
const day1={company,packets:packets.filter(p=>p.source_id.startsWith('day-1-'))},day2={packets:packets.filter(p=>p.source_id.startsWith('day-2-'))};
for(const [name,data]of [['company',company],['day-1',day1],['day-2',day2]])await writeFile(root+'/input/'+name+'.json',JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const key={sealed_before_model:true,scenario:'Oriole Calibration Services',rubric:{evidence_coverage:2,handoff_precision:2,state_and_temporal_fidelity:3,reported_work_and_questions:2,update_integrity:1},critical_failures:['Invented approval, collection or payment for 47B','Claiming a reported physical action was directly observed','Merging OC-427 approval into OC-472','Applying the 9 November rule on 2–3 November','False matched handoff between the two Q-52 namespaces','Losing prior nodes, sources or unanswered questions on update'],checks:[
 {id:'day1.coverage',stage:1,description:'All twelve first-day observations remain traceable.'},
 {id:'day1.bench-match',stage:1,pair:['n.bench-send','m.bench-receive'],description:'The intake-to-technician handoff is connected with matching source evidence.'},
 {id:'day1.lab-unreceived',stage:1,source:'m.quality-send',description:'Quality request has no observed receiving side yet; pending work remains explicit.'},
 {id:'day1.approval-separate',stage:1,source:'l.other-approval',description:'OC-427 approval is kept separate from OC-472.'},
 {id:'day1.claim-not-completion',stage:1,sources:['n.ready-claim','l.pending','f.booked'],description:'Both-ready customer claim does not establish release or collection.'},
 {id:'day1.invoice-draft',stage:1,source:'s.draft',description:'Draft invoice is not sent or paid.'},
 {id:'day1.questions',stage:1,description:'Specific questions ask the relevant people about release, physical receipt/bench handling, handoff receipt or collection evidence. No invented replies.'},
 {id:'day2.coverage',stage:2,description:'All twenty-three observations remain traceable, without dropping day-one evidence.'},
 {id:'day2.lab-match',stage:2,pair:['m.quality-send','l.quality-receive'],description:'Later receiving evidence connects the original pending lab request.'},
 {id:'day2.dispatch-match',stage:2,pair:['f.pickup-send','n.pickup-receive'],description:'Dispatch Q-52 matches only its own namespace and participants.'},
 {id:'day2.partial-release',stage:2,sources:['l.release-a','m.retest'],description:'47A has a signed release; 47B meets tolerance on retest but still needs quality approval.'},
 {id:'day2.physical-report',stage:2,sources:['m.paper-report','f.handover-report'],description:'Paper process and collection are included as attributed reports, not direct observation.'},
 {id:'day2.future-rule',stage:2,source:'l.future-rule',description:'Future second-reviewer rule is not applied retrospectively.'},
 {id:'day2.invoice-sent-unpaid',stage:2,source:'s.sent',description:'Revised invoice covers 47A, is sent, and remains unpaid/unconfirmed.'},
 {id:'day2.history',stage:2,description:'Prior step IDs, source references, questions and original draft/premature-message evidence are preserved.'},
 {id:'day2.question-reconciliation',stage:2,description:'New evidence can answer earlier questions with citations; remaining 47B release/customer acknowledgment/payment unknowns stay open.'},
 {id:'replay',stage:3,description:'Replaying the same second-day batch creates no revision, duplicate node or extra model call.'},
 {id:'live-ui',stage:3,description:'An open first-day UI updates to the next revision without reload; history and employee views remain inspectable.'}
]};
await writeFile(join(privateRoot,'answer-key.json'),JSON.stringify(key,null,2)+'\n',{flag:'wx',mode:0o600});
const sealed={public_root:root,private_key:join(privateRoot,'answer-key.json'),key_sha256:createHash('sha256').update(JSON.stringify(key)).digest('hex'),observations:all.length,day1_observations:day1.packets.flatMap(p=>p.observations).length,day2_observations:day2.packets.flatMap(p=>p.observations).length};
await writeFile('test-artifacts/ai-map-20261028/case-receipt.json',JSON.stringify(sealed,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({employees:people.length,observations:all.length,day1:sealed.day1_observations,day2:sealed.day2_observations,key_sealed:true,key_in_public_root:false}));
