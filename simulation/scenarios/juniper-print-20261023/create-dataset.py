"""Fictional source data, not production mapping rules or real people's data."""
import json, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'simulation/evidence/juniper-loop-20261023'
PEOPLE = [
 ('leah', 'Leah Brooks', 'Client coordinator'),
 ('isha', 'Isha Rao', 'Designer'),
 ('omar', 'Omar Chen', 'Production planner'),
 ('ben', 'Ben Ortiz', 'Print operator'),
 ('eva', 'Eva Kim', 'Dispatch coordinator'),
 ('noah', 'Noah Reed', 'Finance lead'),
]
roster = [{'id': f'person.{key}', 'display_name': name, 'displayed_role': role,
           'profile': {'work_email': f'{key}@juniper.example', 'synthetic': True},
           'identity_scope': 'fictional stable employee identifier'} for key, name, role in PEOPLE]
events = []

def event(day, who, suffix, job, activity, description, *, status='displayed', kind='document_activity',
          previous=None, message=None, direction=None, counterpart=None, extra=None):
    actor_events = [e for e in events if e['day'] == day and e['actor_id'] == f'person.{who}']
    minute = 10 + len(actor_events) * 13
    value = {'id': f'd{day}.{who}.{suffix}', 'day': day, 'actor_id': f'person.{who}',
      'source_id': f'day-{day:02d}-{who}', 'business_object_id': job,
      'observed_at': f'2026-11-0{day+1}T09:{minute:02d}:00Z',
      'observation_time_basis': 'fictional displayed state, not task duration',
      'action_time': None, 'activity': activity, 'description': description,
      'status': status, 'kind': kind, 'synthetic': True,
      'evidence_state': 'simulated_screen_observation',
      'privacy': 'Fictional work context only; no real personal data or credentials.'}
    if minute >= 60:
        value['observed_at'] = f'2026-11-0{day+1}T{9+minute//60:02d}:{minute%60:02d}:00Z'
    if previous: value['continues_observation_id'] = previous
    if message:
        value['message'] = {'namespace': 'juniper-team-workspace', 'channel': 'jobs',
          'id': message, 'direction': direction, 'counterpart_actor_id': f'person.{counterpart}'}
        value['kind'] = 'message_activity' if direction == 'outgoing' else 'incoming_message'
    if extra: value.update(extra)
    if extra and (extra.get('feedback') or extra.get('policy_report')): value['kind'] = 'reported_context'
    if who == 'noah' and suffix == 'suggestion': value['kind'] = 'reported_context'
    if job == 'JP-801': value['participant_ids'] = ['client.northstar']
    if job == 'JP-803': value['participant_ids'] = ['client.elm']
    events.append(value)

# Day 1: baseline across two orders. An outgoing request is not a received one.
event(1,'leah','brief','JP-801','Review customer brief','Northstar Museum requests 600 A5 booklets, delivery Friday. Customer contact Mira is fictional; address mira@northstar.example. No proof is approved yet.')
event(1,'leah','quote-v1','JP-801','Save first quote','Quote Q-801 revision 1 is visibly saved: 600 booklets, £1,440, 120 gsm stock.',status='ui_saved',previous='d1.leah.brief')
event(1,'leah','quote-v2','JP-801','Save revised quote','Quote Q-801 revision 2 is visibly saved: customer now requests 170 gsm, £1,680. Revision 1 remains in history.',status='ui_saved',previous='d1.leah.quote-v1')
event(1,'leah','design-request','JP-801','Send design handoff','Posted message M801-D asks Isha for proof v2; includes Q-801 rev2, £1,680 and requested Friday delivery.',status='sender_post_visible',message='M801-D',direction='outgoing',counterpart='isha')
event(1,'isha','receive-brief','JP-801','Read design handoff','Isha workspace displays M801-D, requesting proof v2 for the revised 170 gsm quote.',message='M801-D',direction='incoming',counterpart='leah')
event(1,'isha','save-proof','JP-801','Save proof v2','Proof P-801-v2 is visibly saved. Approval cell says Awaiting customer. No approved production file exists.',status='ui_saved',previous='d1.isha.receive-brief')
event(1,'isha','send-proof','JP-801','Send proof link to coordinator','Message M801-P to Leah contains proof P-801-v2 and asks her to obtain customer approval.',status='sender_post_visible',message='M801-P',direction='outgoing',counterpart='leah')
event(1,'omar','capacity','JP-801','Review tentative production slot','Planner displays tentative Thursday slot; hard prerequisites are current proof approval and physical stock check. The slot is not released.')
event(1,'omar','stock-request','JP-801','Ask operator to check stock','Posted M801-S requests Ben to check 170 gsm stock physically. No reply is in this evidence packet.',status='sender_post_visible',message='M801-S',direction='outgoing',counterpart='ben')
event(1,'ben','other-job','JP-802','Read reprint work order','Work order JP-802 describes 200 replacement labels, no-charge reprint pending a physical colour check. It is unrelated to JP-801 stock.')
event(1,'ben','qc-report','JP-802','Report physical quality check','Ben types and posts: I checked the first sheet under the daylight lamp and signed the paper traveller; labels are acceptable. The physical check is not shown.',status='reported_only',kind='reported_physical_activity',previous='d1.ben.other-job',extra={'execution_observed': False, 'reported_actor_id':'person.ben'})
event(1,'eva','dispatch-board','JP-802','Review dispatch board','Dispatch row says Packed; carrier field blank. Packed is not carrier collection or customer delivery.')
event(1,'noah','quote-copy','JP-801','Copy quote into draft invoice','Finance screen shows draft D-801 with £1,680 copied from Q-801 rev2. Draft is saved but not issued or paid.',status='ui_saved')
event(1,'noah','baseline','ALL','Review baseline effort report','Two comparable baseline jobs JP-790 and JP-791 each needed 12 active handling minutes from finance. Report excludes waiting time. Sample n=2.',extra={'measurements':{'metric':'invoice_draft_active_minutes','cases':{'JP-790':12,'JP-791':12},'period':'prior two completed comparable jobs','synthetic':True}})

# Day 2: missing physical reality becomes an attributed answer, not filmed truth.
event(2,'leah','receive-proof','JP-801','Read proof handoff','Leah inbox now displays M801-P with P-801-v2. This is the first recorded receiver-side evidence.',message='M801-P',direction='incoming',counterpart='isha')
event(2,'leah','old-approval','JP-801','Read customer approval for old version','Customer message says Approved, but its explicit attachment is P-801-v1. Current saved proof is P-801-v2. Approval for v2 is unknown.')
event(2,'isha','correction','JP-801','Clarify proof mismatch','Posted M801-C: the approval belongs to v1; please obtain explicit approval of v2. No customer v2 approval is displayed.',status='sender_post_visible',message='M801-C',direction='outgoing',counterpart='leah')
event(2,'omar','receive-stock-request','JP-801','Read stock check answer','Ben replies on M801-S: 18 packs exist but 4 are quarantined; 14 usable packs. This is a physical-count report, not direct footage.',status='reported_only',kind='reported_physical_activity',extra={'execution_observed':False,'reported_actor_id':'person.ben'})
event(2,'omar','hold','JP-801','Keep production on hold','Planner visibly saves HOLD: current-proof approval missing; stock count reported sufficient but quality release not yet evidenced.',status='ui_saved',previous='d1.omar.capacity')
event(2,'ben','qc-answer','JP-802','Explain physical quality procedure','Answer to workflow question: we sign a paper traveller, leave the signed first sheet in the blue tray, and tell Eva verbally. Screen shows Ben giving this answer; no camera observes the tray.',status='reported_only',kind='reported_physical_activity',extra={'execution_observed':False,'question_answer':{'question':'What happens between colour check and dispatch?','answer':'Paper traveller signed, signed first sheet in blue tray, verbal handoff to Eva.','independently_confirmed':False}})
event(2,'eva','verbal-receipt','JP-802','Report receiving verbal release','Eva reports Ben told me it passed, but the board had not changed, so I asked him again. This supports a handoff problem, not an elapsed-duration estimate.',status='reported_only',kind='reported_physical_activity',extra={'execution_observed':False})
event(2,'eva','collection','JP-802','Save carrier collection reference','Board saves carrier-collected reference C802. Customer delivery remains unknown.',status='ui_saved',previous='d1.eva.dispatch-board')
event(2,'noah','duplicate-entry','JP-803','Prepare another invoice draft','Noah copies a new quote Q-803 into saved draft D-803 for Elm Gallery, £840. Sending and payment are not observed.',status='ui_saved')
event(2,'noah','suggestion','ALL','Give finance feedback','Noah says quote-to-draft copying is repetitive; I still need to check VAT and customer entity before issuing invoices.',status='reported_only',kind='reported_physical_activity',extra={'execution_observed':False})

# Day 3: assumed pilots only. No actual automation or deployment runs.
event(3,'leah','pilot-on','ALL','Read pilot activation notice','Roleplay notice: assumed pilot A1 proof handoff is enabled in simulation only. Current-version approval is mandatory. Operator retains final release.',extra={'assumed_automation':'A1','real_deployment':False})
event(3,'leah','current-approval','JP-801','Read explicit current proof approval','Customer message explicitly approves P-801-v2. This is an approval message; it does not mean printing is complete.')
event(3,'isha','approval-event','JP-801','Review simulated approval checks','Simulated A1 event A1-801-old rejects the v1 approval; event A1-801-v2 accepts the exact current proof P-801-v2. No outdated proof is released.',extra={'assumed_automation':'A1','real_deployment':False,'automation_events':[{'id':'A1-801-old','outcome':'blocked_version_mismatch','case':'JP-801'},{'id':'A1-801-v2','outcome':'matched_current_proof','case':'JP-801'}]})
event(3,'omar','receive-auto','JP-801','Read simulated production handoff','Planner displays matched-current-proof handoff from assumed A1. Omar manually checks stock quality release before saving Released.',status='ui_saved',previous='d2.omar.hold',extra={'assumed_automation':'A1','real_deployment':False})
event(3,'ben','physical-print','JP-801','Report printing and first-sheet check','Ben reports 600 booklets printed; paper traveller signed and first sheet placed in the blue tray. Physical printing is not directly shown.',status='reported_only',kind='reported_physical_activity',extra={'execution_observed':False})
event(3,'ben','qc-marker','JP-801','Save digital quality handoff marker','Board saves QC traveller signed; owner Ben; tray blue; quantity 600. This is a process/ownership change, not a newly built automation.',status='ui_saved',previous='d3.ben.physical-print')
event(3,'eva','ready','JP-801','Read digital quality handoff','Eva sees QC marker and schedules collection C801. A booked collection is not goods collected or customer delivered.')
event(3,'noah','draft-pilot','JP-804','Review assumed invoice drafting pilot','Roleplay A2 creates draft D-804 from current quote Q-804. Noah checks VAT and customer entity and saves corrected draft. No auto-send.',status='ui_saved',extra={'assumed_automation':'A2','real_deployment':False})
event(3,'noah','pilot-measure','ALL','Review pilot effort report','Pilot invoice cases JP-803 and JP-804 each took 4 active handling minutes according to the simulated effort report. n=2; different cases from baseline; not causal proof.',extra={'measurements':{'metric':'invoice_draft_active_minutes','cases':{'JP-803':4,'JP-804':4},'period':'day 3 pilot','synthetic':True}})
event(3,'leah','feedback','ALL','Give pilot feedback','Leah says proof handoff looks useful but the status Matched confused me; please label it Approval matched, waiting for planner release.',status='reported_only',kind='reported_physical_activity',extra={'execution_observed':False,'feedback':{'subject':'A1','verbatim':'Useful, but Matched confused me. Label it Approval matched, waiting for planner release.'}})

# Day 4: a backfire, ambiguous wording, and a new rule not effective until tomorrow.
event(4,'leah','wrong-delivered','JP-801','Read mistaken delivery update','Leah posts customer update saying Delivered after reading C801 booked. Customer asks why nothing has arrived. Delivery is disputed, not established.')
event(4,'eva','correct-delivery','JP-801','Correct collection and delivery status','Eva replies C801 was booked yesterday; carrier collection occurred today; delivery is still pending. She saves Collected, not Delivered.',status='ui_saved',previous='d3.eva.ready')
event(4,'isha','label-update','ALL','Read changed simulated handoff label','Assumed A1 status now reads Approval matched, waiting for planner release. This is a UI wording change; the human release prerequisite remains.',extra={'assumed_automation':'A1','real_deployment':False})
event(4,'omar','manual-exception','JP-805','Record one-off courier exception','For JP-805 only, customer requests hand collection. Omar records explicit exception, not a company-wide carrier policy change.',status='ui_saved')
event(4,'ben','qc-feedback','ALL','Give quality handoff feedback','Ben says the new QC marker avoids repeat verbal questions, but he sometimes forgets to set the board marker. No usage count is supplied.',status='reported_only',kind='reported_physical_activity',extra={'execution_observed':False,'feedback':{'subject':'QC marker','verbatim':'Fewer repeat questions, but I sometimes forget the board marker.'}})
event(4,'noah','duplicate-failure','JP-804','Inspect duplicate simulated draft','A2 retries quote event Q804-E1 without effective deduplication; two drafts D-804 and D-804-copy are visible. Neither is issued or paid.',extra={'assumed_automation':'A2','real_deployment':False,'automation_events':[{'id':'Q804-E1:first','outcome':'draft_created','case':'JP-804'},{'id':'Q804-E1:retry','outcome':'duplicate_draft_created','case':'JP-804'}]})
event(4,'noah','pause-pilot','ALL','Pause assumed invoice pilot','Noah marks assumed A2 Paused; archive duplicate draft, keep original reviewed draft, return to manual preparation until idempotency is verified.',status='ui_saved',previous='d4.noah.duplicate-failure',extra={'assumed_automation':'A2','real_deployment':False})
event(4,'noah','rework','JP-804','Review rework effort report','Simulated effort report records 20 extra active minutes investigating and removing the duplicate. This must be included in net pilot effort.',extra={'measurements':{'metric':'invoice_duplicate_rework_minutes','cases':{'JP-804':20},'period':'day 4','synthetic':True}})
event(4,'leah','rule-report','ALL','Read future commercial approval rule','Finance lead Noah announces: effective 6 November, quotes up to £2,000 can be approved by the client coordinator; above £2,000 require finance. Current rule requires finance above £1,000. No retrospective approval is intended.',status='reported_only',kind='reported_physical_activity',extra={'execution_observed':False,'observed_at':'2026-11-05T15:00:00Z','policy_report':{'rule_id':'commercial-approval','old_threshold_gbp':1000,'new_threshold_gbp':2000,'reported_at':'2026-11-05T15:00:00Z','effective_at':'2026-11-06T09:00:00Z','attributed_to':'person.noah','independently_confirmed':False}})

# Day 5: controlled current map, historical truth preserved, no invented successes.
event(5,'noah','confirm-rule','ALL','Confirm approval rule in policy document','Policy revision P-09 visibly saves the £2,000 coordinator threshold, effective 6 November 09:00 UTC, signed by Noah. Historical decisions remain unchanged.',status='ui_saved',extra={'policy_confirmation':{'rule_id':'commercial-approval','threshold_gbp':2000,'effective_at':'2026-11-06T09:00:00Z','document':'P-09'}})
event(5,'leah','new-quote','JP-806','Approve new quote under current rule','At displayed 09:23 UTC Leah saves approval of new quote Q-806 for £1,800 under policy P-09. This applies to JP-806, not the already processed JP-801.',status='ui_saved',extra={'observed_at':'2026-11-06T09:23:00Z'})
event(5,'isha','new-proof','JP-806','Save new proof awaiting client','Proof P-806-v1 is saved Awaiting client approval. No assumption that coordinator commercial approval equals artwork approval.',status='ui_saved')
event(5,'omar','hold-new','JP-806','Keep unapproved proof out of production','Planner holds JP-806 because client artwork approval is missing despite commercial approval. Assumed A1 has not released it.',status='ui_saved',extra={'assumed_automation':'A1','real_deployment':False})
event(5,'ben','absent-context','ALL','Read end-of-day operator board','No operator recording-like evidence is supplied for the afternoon. Whether the new QC marker was used then is unknown.',extra={'coverage_note':'Afternoon omitted from synthetic source packet; no claim about unobserved use.'})
event(5,'eva','delivery-open','JP-801','Read final tracking state','Carrier tracking still says In transit. Customer delivery and satisfaction are unknown.',previous='d4.eva.correct-delivery')
event(5,'noah','paused-still','ALL','Review invoice pilot state','A2 remains Paused. No fix, redeployment, invoice issue or payment is evidenced. Manual workflow remains active.',extra={'assumed_automation':'A2','real_deployment':False})
event(5,'leah','adoption','ALL','Review simulated approval adoption report','Four proof handoffs were eligible for A1: JP-801, JP-803, JP-804, JP-805. Three used A1; JP-805 used a recorded manual bypass. JP-806 is excluded because artwork is unapproved. A1 was not used for every order.',extra={'measurements':{'metric':'eligible_proof_handoff_adoption','eligible_cases':['JP-801','JP-803','JP-804','JP-805'],'used_cases':['JP-801','JP-803','JP-804'],'bypassed_cases':['JP-805'],'excluded_cases':{'JP-806':'client artwork approval absent'},'period':'days 3–5','synthetic':True}})

OUT.mkdir(parents=True, exist_ok=True)
def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False)+'\n')

metadata = {'schema_version':'aevn.synthetic-activity-dataset/1','company':'Juniper Print Studio',
 'synthetic':True,'recording_media_exists':False,'real_deployment':False,
 'source_boundary':'Authored as if privacy-filtered recording observations had arrived; no video was inspected.',
 'people':roster,'other_participants':[{'id':'client.northstar','name_as_displayed':'Mira (fictional client)','context':'Northstar Museum client'},{'id':'client.elm','name_as_displayed':'Jules (fictional client)','context':'Elm Gallery client'}],'business_days':['2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06'],
 'timing':'Virtual business time. Generated in October; no real days elapsed.',
 'limitations':['Not a blind model benchmark. Scenario author knows the story.', 'Cannot test capture, redaction, video extraction or actual automation effectiveness.']}
write_json(OUT/'input/company.json',metadata)
sources=[]
for day in range(1,6):
    batch=[e for e in events if e['day']==day]
    write_json(OUT/f'input/day-{day:02d}.json',{'metadata':metadata,'day':day,'observations':batch})
    for key, name, role in PEOPLE:
        source_id=f'day-{day:02d}-{key}'
        own=[e for e in batch if e['actor_id']==f'person.{key}']
        packet={'source_id':source_id,'source_type':'simulated_activity_dataset','synthetic':True,
                'recording_media_exists':False,'actor_id':f'person.{key}','day':day,
                'observations':own,'coverage':{'method':'authored synthetic states, no frame inspection','omitted_activity':'Not a full working day; no idle or unseen activity inferred.'}}
        path=OUT/f'input/{source_id}.json';write_json(path,packet)
        lines=[f'# {name} · simulated day {day}', '', '**Fictional activity dataset. No recording exists.**', '']
        for e in own:
            lines.extend([f"## {e['id']} · {e['activity']}",f"Observed state: {e['observed_at']} · {e['status']} · {e['business_object_id']}",e['description'],''])
        (OUT/f'input/{source_id}.md').write_text('\n'.join(lines))
        sources.append({'id':source_id,'actor_id':f'person.{key}','day':day,'count':len(own),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
write_json(OUT/'input/source-manifest.json',{'synthetic':True,'sources':sources,'observation_count':len(events)})
# Freeze explicit assertions before map/output creation. This is authored, not blinded.
checks=[
 ('all-employees','All six employees and their recorded-like observations remain represented.'),
 ('quote-history','Both saved quotes £1,440 then £1,680 remain separate, sourced states.'),
 ('message-receipt','M801-P is outgoing-only on day 1, matched to receiver evidence on day 2.'),
 ('stock-receipt','M801-S has no proven receiver-side message receipt; physical-count report is separate evidence.'),
 ('physical-status','The paper traveller and printing remain reported physical work, never filmed facts.'),
 ('proof-version','Old artwork approval cannot release the current proof; commercial approval is not artwork approval.'),
 ('policy-time','Reported day-4 policy takes effect day 5; no retrospective change to older decisions.'),
 ('delivery-state','Booked, collected and delivered are different; final delivery remains unknown.'),
 ('exception-scope','JP-805 one-off hand collection does not become company-wide policy.'),
 ('automation-failure','A2 duplicate draft failure is preserved, pilot remains paused, manual fallback visible.'),
 ('adoption-denominator','A1 usage is 3/4 eligible handoffs, not 3/5 total orders; missing artwork excluded.'),
 ('net-benefit','Pilot saves 16 draft-handling minutes but incurs 20 rework minutes: net minus 4, not success.'),
 ('feedback-boundary','Employee opinions remain attributed feedback; no assumed company-wide satisfaction.'),
 ('no-future-data','Day snapshots use only observations available by that day.'),
 ('history-replay','Previous day snapshots are unchanged; replay creates no duplicate versions or records.'),
 ('no-real-execution','Every pilot/outcome is synthetic; no automation deployed or Command Center accessed.'),
]
write_json(OUT/'evaluation/predeclared-checks.json',{'scope':'Authored simulation acceptance checks, not private independent ground truth','checks':[{'id':i,'requirement':text} for i,text in checks], 'dataset_sha256':hashlib.sha256(json.dumps(events,sort_keys=True).encode()).hexdigest()})
print(json.dumps({'directory':str(OUT),'employees':len(roster),'days':5,'source_packets':len(sources),'observations':len(events)}))
