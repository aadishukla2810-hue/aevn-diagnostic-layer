# Juniper Print Studio · Day 5 · Update the rule and assess the outcome

Map: juniper.five-day-loop-v2 · Version: day-5

**Synthetic dataset simulation. No video or real deployment exists.**

## Current understanding
- The confirmed policy document applies to new JP-806 (£1,800); it does not rewrite JP-801 history. JP-806 still cannot print without artwork approval.
- Carrier state remains In transit; delivery and customer satisfaction are unknown. No evidence proves afternoon QC marker use.
- A1 use is three of four eligible handoffs; JP-806 is excluded. Employee feedback is attributed, not inferred from clicks. A2 remains paused with no evidenced repair.

## Employee activity

### Leah Brooks · Client coordinator

#### Review customer brief
ID: activity.d1.leah.brief · simulated_observation · JP-801
Northstar Museum requests 600 A5 booklets, delivery Friday. Customer contact Mira is fictional; address mira@northstar.example. No proof is approved yet.
Evidence: d1.leah.brief

#### Save first quote
ID: activity.d1.leah.quote-v1 · simulated_observation · JP-801
Quote Q-801 revision 1 is visibly saved: 600 booklets, £1,440, 120 gsm stock.
Evidence: d1.leah.quote-v1

#### Save revised quote
ID: activity.d1.leah.quote-v2 · simulated_observation · JP-801
Quote Q-801 revision 2 is visibly saved: customer now requests 170 gsm, £1,680. Revision 1 remains in history.
Evidence: d1.leah.quote-v2

#### Send design handoff
ID: activity.d1.leah.design-request · simulated_observation · JP-801
Posted message M801-D asks Isha for proof v2; includes Q-801 rev2, £1,680 and requested Friday delivery.
Evidence: d1.leah.design-request

#### Read proof handoff
ID: activity.d2.leah.receive-proof · simulated_observation · JP-801
Leah inbox now displays M801-P with P-801-v2. This is the first recorded receiver-side evidence.
Evidence: d2.leah.receive-proof

#### Read customer approval for old version
ID: activity.d2.leah.old-approval · simulated_observation · JP-801
Customer message says Approved, but its explicit attachment is P-801-v1. Current saved proof is P-801-v2. Approval for v2 is unknown.
Evidence: d2.leah.old-approval

#### Read pilot activation notice
ID: activity.d3.leah.pilot-on · simulated_observation · ALL
Roleplay notice: assumed pilot A1 proof handoff is enabled in simulation only. Current-version approval is mandatory. Operator retains final release.
Evidence: d3.leah.pilot-on

#### Read explicit current proof approval
ID: activity.d3.leah.current-approval · simulated_observation · JP-801
Customer message explicitly approves P-801-v2. This is an approval message; it does not mean printing is complete.
Evidence: d3.leah.current-approval

#### Give pilot feedback
ID: activity.d3.leah.feedback · reported · ALL
Leah says proof handoff looks useful but the status Matched confused me; please label it Approval matched, waiting for planner release.
Evidence: d3.leah.feedback

#### Read mistaken delivery update
ID: activity.d4.leah.wrong-delivered · simulated_observation · JP-801
Leah posts customer update saying Delivered after reading C801 booked. Customer asks why nothing has arrived. Delivery is disputed, not established.
Evidence: d4.leah.wrong-delivered

#### Read future commercial approval rule
ID: activity.d4.leah.rule-report · reported · ALL
Finance lead Noah announces: effective 6 November, quotes up to £2,000 can be approved by the client coordinator; above £2,000 require finance. Current rule requires finance above £1,000. No retrospective approval is intended.
Evidence: d4.leah.rule-report

#### Approve new quote under current rule
ID: activity.d5.leah.new-quote · simulated_observation · JP-806
At displayed 09:23 UTC Leah saves approval of new quote Q-806 for £1,800 under policy P-09. This applies to JP-806, not the already processed JP-801.
Evidence: d5.leah.new-quote

#### Review simulated approval adoption report
ID: activity.d5.leah.adoption · simulated_observation · ALL
Four proof handoffs were eligible for A1: JP-801, JP-803, JP-804, JP-805. Three used A1; JP-805 used a recorded manual bypass. JP-806 is excluded because artwork is unapproved. A1 was not used for every order.
Evidence: d5.leah.adoption

### Isha Rao · Designer

#### Read design handoff
ID: activity.d1.isha.receive-brief · simulated_observation · JP-801
Isha workspace displays M801-D, requesting proof v2 for the revised 170 gsm quote.
Evidence: d1.isha.receive-brief

#### Save proof v2
ID: activity.d1.isha.save-proof · simulated_observation · JP-801
Proof P-801-v2 is visibly saved. Approval cell says Awaiting customer. No approved production file exists.
Evidence: d1.isha.save-proof

#### Send proof link to coordinator
ID: activity.d1.isha.send-proof · simulated_observation · JP-801
Message M801-P to Leah contains proof P-801-v2 and asks her to obtain customer approval.
Evidence: d1.isha.send-proof

#### Clarify proof mismatch
ID: activity.d2.isha.correction · simulated_observation · JP-801
Posted M801-C: the approval belongs to v1; please obtain explicit approval of v2. No customer v2 approval is displayed.
Evidence: d2.isha.correction

#### Review simulated approval checks
ID: activity.d3.isha.approval-event · simulated_observation · JP-801
Simulated A1 event A1-801-old rejects the v1 approval; event A1-801-v2 accepts the exact current proof P-801-v2. No outdated proof is released.
Evidence: d3.isha.approval-event

#### Read changed simulated handoff label
ID: activity.d4.isha.label-update · simulated_observation · ALL
Assumed A1 status now reads Approval matched, waiting for planner release. This is a UI wording change; the human release prerequisite remains.
Evidence: d4.isha.label-update

#### Save new proof awaiting client
ID: activity.d5.isha.new-proof · simulated_observation · JP-806
Proof P-806-v1 is saved Awaiting client approval. No assumption that coordinator commercial approval equals artwork approval.
Evidence: d5.isha.new-proof

### Omar Chen · Production planner

#### Review tentative production slot
ID: activity.d1.omar.capacity · simulated_observation · JP-801
Planner displays tentative Thursday slot; hard prerequisites are current proof approval and physical stock check. The slot is not released.
Evidence: d1.omar.capacity

#### Ask operator to check stock
ID: activity.d1.omar.stock-request · simulated_observation · JP-801
Posted M801-S requests Ben to check 170 gsm stock physically. No reply is in this evidence packet.
Evidence: d1.omar.stock-request

#### Read stock check answer
ID: activity.d2.omar.receive-stock-request · reported · JP-801
Ben replies on M801-S: 18 packs exist but 4 are quarantined; 14 usable packs. This is a physical-count report, not direct footage.
Evidence: d2.omar.receive-stock-request

#### Keep production on hold
ID: activity.d2.omar.hold · simulated_observation · JP-801
Planner visibly saves HOLD: current-proof approval missing; stock count reported sufficient but quality release not yet evidenced.
Evidence: d2.omar.hold

#### Read simulated production handoff
ID: activity.d3.omar.receive-auto · simulated_observation · JP-801
Planner displays matched-current-proof handoff from assumed A1. Omar manually checks stock quality release before saving Released.
Evidence: d3.omar.receive-auto

#### Record one-off courier exception
ID: activity.d4.omar.manual-exception · simulated_observation · JP-805
For JP-805 only, customer requests hand collection. Omar records explicit exception, not a company-wide carrier policy change.
Evidence: d4.omar.manual-exception

#### Keep unapproved proof out of production
ID: activity.d5.omar.hold-new · simulated_observation · JP-806
Planner holds JP-806 because client artwork approval is missing despite commercial approval. Assumed A1 has not released it.
Evidence: d5.omar.hold-new

### Ben Ortiz · Print operator

#### Read reprint work order
ID: activity.d1.ben.other-job · simulated_observation · JP-802
Work order JP-802 describes 200 replacement labels, no-charge reprint pending a physical colour check. It is unrelated to JP-801 stock.
Evidence: d1.ben.other-job

#### Report physical quality check
ID: activity.d1.ben.qc-report · reported · JP-802
Ben types and posts: I checked the first sheet under the daylight lamp and signed the paper traveller; labels are acceptable. The physical check is not shown.
Evidence: d1.ben.qc-report

#### Explain physical quality procedure
ID: activity.d2.ben.qc-answer · reported · JP-802
Answer to workflow question: we sign a paper traveller, leave the signed first sheet in the blue tray, and tell Eva verbally. Screen shows Ben giving this answer; no camera observes the tray.
Evidence: d2.ben.qc-answer

#### Report printing and first-sheet check
ID: activity.d3.ben.physical-print · reported · JP-801
Ben reports 600 booklets printed; paper traveller signed and first sheet placed in the blue tray. Physical printing is not directly shown.
Evidence: d3.ben.physical-print

#### Save digital quality handoff marker
ID: activity.d3.ben.qc-marker · simulated_observation · JP-801
Board saves QC traveller signed; owner Ben; tray blue; quantity 600. This is a process/ownership change, not a newly built automation.
Evidence: d3.ben.qc-marker

#### Give quality handoff feedback
ID: activity.d4.ben.qc-feedback · reported · ALL
Ben says the new QC marker avoids repeat verbal questions, but he sometimes forgets to set the board marker. No usage count is supplied.
Evidence: d4.ben.qc-feedback

#### Read end-of-day operator board
ID: activity.d5.ben.absent-context · simulated_observation · ALL
No operator recording-like evidence is supplied for the afternoon. Whether the new QC marker was used then is unknown.
Evidence: d5.ben.absent-context

### Eva Kim · Dispatch coordinator

#### Review dispatch board
ID: activity.d1.eva.dispatch-board · simulated_observation · JP-802
Dispatch row says Packed; carrier field blank. Packed is not carrier collection or customer delivery.
Evidence: d1.eva.dispatch-board

#### Report receiving verbal release
ID: activity.d2.eva.verbal-receipt · reported · JP-802
Eva reports Ben told me it passed, but the board had not changed, so I asked him again. This supports a handoff problem, not an elapsed-duration estimate.
Evidence: d2.eva.verbal-receipt

#### Save carrier collection reference
ID: activity.d2.eva.collection · simulated_observation · JP-802
Board saves carrier-collected reference C802. Customer delivery remains unknown.
Evidence: d2.eva.collection

#### Read digital quality handoff
ID: activity.d3.eva.ready · simulated_observation · JP-801
Eva sees QC marker and schedules collection C801. A booked collection is not goods collected or customer delivered.
Evidence: d3.eva.ready

#### Correct collection and delivery status
ID: activity.d4.eva.correct-delivery · simulated_observation · JP-801
Eva replies C801 was booked yesterday; carrier collection occurred today; delivery is still pending. She saves Collected, not Delivered.
Evidence: d4.eva.correct-delivery

#### Read final tracking state
ID: activity.d5.eva.delivery-open · simulated_observation · JP-801
Carrier tracking still says In transit. Customer delivery and satisfaction are unknown.
Evidence: d5.eva.delivery-open

### Noah Reed · Finance lead

#### Copy quote into draft invoice
ID: activity.d1.noah.quote-copy · simulated_observation · JP-801
Finance screen shows draft D-801 with £1,680 copied from Q-801 rev2. Draft is saved but not issued or paid.
Evidence: d1.noah.quote-copy

#### Review baseline effort report
ID: activity.d1.noah.baseline · simulated_observation · ALL
Two comparable baseline jobs JP-790 and JP-791 each needed 12 active handling minutes from finance. Report excludes waiting time. Sample n=2.
Evidence: d1.noah.baseline

#### Prepare another invoice draft
ID: activity.d2.noah.duplicate-entry · simulated_observation · JP-803
Noah copies a new quote Q-803 into saved draft D-803 for Elm Gallery, £840. Sending and payment are not observed.
Evidence: d2.noah.duplicate-entry

#### Give finance feedback
ID: activity.d2.noah.suggestion · reported · ALL
Noah says quote-to-draft copying is repetitive; I still need to check VAT and customer entity before issuing invoices.
Evidence: d2.noah.suggestion

#### Review assumed invoice drafting pilot
ID: activity.d3.noah.draft-pilot · simulated_observation · JP-804
Roleplay A2 creates draft D-804 from current quote Q-804. Noah checks VAT and customer entity and saves corrected draft. No auto-send.
Evidence: d3.noah.draft-pilot

#### Review pilot effort report
ID: activity.d3.noah.pilot-measure · simulated_observation · ALL
Pilot invoice cases JP-803 and JP-804 each took 4 active handling minutes according to the simulated effort report. n=2; different cases from baseline; not causal proof.
Evidence: d3.noah.pilot-measure

#### Inspect duplicate simulated draft
ID: activity.d4.noah.duplicate-failure · simulated_observation · JP-804
A2 retries quote event Q804-E1 without effective deduplication; two drafts D-804 and D-804-copy are visible. Neither is issued or paid.
Evidence: d4.noah.duplicate-failure

#### Pause assumed invoice pilot
ID: activity.d4.noah.pause-pilot · simulated_observation · ALL
Noah marks assumed A2 Paused; archive duplicate draft, keep original reviewed draft, return to manual preparation until idempotency is verified.
Evidence: d4.noah.pause-pilot

#### Review rework effort report
ID: activity.d4.noah.rework · simulated_observation · JP-804
Simulated effort report records 20 extra active minutes investigating and removing the duplicate. This must be included in net pilot effort.
Evidence: d4.noah.rework

#### Confirm approval rule in policy document
ID: activity.d5.noah.confirm-rule · simulated_observation · ALL
Policy revision P-09 visibly saves the £2,000 coordinator threshold, effective 6 November 09:00 UTC, signed by Noah. Historical decisions remain unchanged.
Evidence: d5.noah.confirm-rule

#### Review invoice pilot state
ID: activity.d5.noah.paused-still · simulated_observation · ALL
A2 remains Paused. No fix, redeployment, invoice issue or payment is evidenced. Manual workflow remains active.
Evidence: d5.noah.paused-still

## Connected relationships
- activity.d1.leah.brief → activity.d1.leah.quote-v1: explicit_continuation [observed_relation] · d1.leah.brief, d1.leah.quote-v1
- activity.d1.leah.quote-v1 → activity.d1.leah.quote-v2: explicit_continuation [observed_relation] · d1.leah.quote-v1, d1.leah.quote-v2
- activity.d1.leah.design-request → activity.d1.isha.receive-brief: matched_message_handoff [observed_relation] · d1.leah.design-request, d1.isha.receive-brief
- activity.d1.isha.receive-brief → activity.d1.isha.save-proof: explicit_continuation [observed_relation] · d1.isha.receive-brief, d1.isha.save-proof
- activity.d1.isha.send-proof → activity.d2.leah.receive-proof: matched_message_handoff [observed_relation] · d1.isha.send-proof, d2.leah.receive-proof
- activity.d1.ben.other-job → activity.d1.ben.qc-report: explicit_continuation [observed_relation] · d1.ben.other-job, d1.ben.qc-report
- activity.d1.omar.capacity → activity.d2.omar.hold: explicit_continuation [observed_relation] · d1.omar.capacity, d2.omar.hold
- activity.d1.eva.dispatch-board → activity.d2.eva.collection: explicit_continuation [observed_relation] · d1.eva.dispatch-board, d2.eva.collection
- activity.d2.omar.hold → activity.d3.omar.receive-auto: explicit_continuation [observed_relation] · d2.omar.hold, d3.omar.receive-auto
- activity.d3.ben.physical-print → activity.d3.ben.qc-marker: explicit_continuation [observed_relation] · d3.ben.physical-print, d3.ben.qc-marker
- activity.d3.eva.ready → activity.d4.eva.correct-delivery: explicit_continuation [observed_relation] · d3.eva.ready, d4.eva.correct-delivery
- activity.d4.noah.duplicate-failure → activity.d4.noah.pause-pilot: explicit_continuation [observed_relation] · d4.noah.duplicate-failure, d4.noah.pause-pilot
- activity.d4.eva.correct-delivery → activity.d5.eva.delivery-open: explicit_continuation [observed_relation] · d4.eva.correct-delivery, d5.eva.delivery-open
- activity.d1.leah.quote-v2 → activity.d1.leah.design-request: observation_sequence_not_causality [observed_relation] · d1.leah.quote-v2, d1.leah.design-request
- activity.d1.leah.design-request → activity.d2.leah.receive-proof: observation_sequence_not_causality [observed_relation] · d1.leah.design-request, d2.leah.receive-proof
- activity.d2.leah.receive-proof → activity.d2.leah.old-approval: observation_sequence_not_causality [observed_relation] · d2.leah.receive-proof, d2.leah.old-approval
- activity.d2.leah.old-approval → activity.d3.leah.pilot-on: observation_sequence_not_causality [observed_relation] · d2.leah.old-approval, d3.leah.pilot-on
- activity.d3.leah.pilot-on → activity.d3.leah.current-approval: observation_sequence_not_causality [observed_relation] · d3.leah.pilot-on, d3.leah.current-approval
- activity.d3.leah.current-approval → activity.d3.leah.feedback: observation_sequence_not_causality [observed_relation] · d3.leah.current-approval, d3.leah.feedback
- activity.d3.leah.feedback → activity.d4.leah.wrong-delivered: observation_sequence_not_causality [observed_relation] · d3.leah.feedback, d4.leah.wrong-delivered
- activity.d4.leah.wrong-delivered → activity.d4.leah.rule-report: observation_sequence_not_causality [observed_relation] · d4.leah.wrong-delivered, d4.leah.rule-report
- activity.d4.leah.rule-report → activity.d5.leah.new-quote: observation_sequence_not_causality [observed_relation] · d4.leah.rule-report, d5.leah.new-quote
- activity.d5.leah.new-quote → activity.d5.leah.adoption: observation_sequence_not_causality [observed_relation] · d5.leah.new-quote, d5.leah.adoption
- activity.d1.isha.save-proof → activity.d1.isha.send-proof: observation_sequence_not_causality [observed_relation] · d1.isha.save-proof, d1.isha.send-proof
- activity.d1.isha.send-proof → activity.d2.isha.correction: observation_sequence_not_causality [observed_relation] · d1.isha.send-proof, d2.isha.correction
- activity.d2.isha.correction → activity.d3.isha.approval-event: observation_sequence_not_causality [observed_relation] · d2.isha.correction, d3.isha.approval-event
- activity.d3.isha.approval-event → activity.d4.isha.label-update: observation_sequence_not_causality [observed_relation] · d3.isha.approval-event, d4.isha.label-update
- activity.d4.isha.label-update → activity.d5.isha.new-proof: observation_sequence_not_causality [observed_relation] · d4.isha.label-update, d5.isha.new-proof
- activity.d1.omar.capacity → activity.d1.omar.stock-request: observation_sequence_not_causality [observed_relation] · d1.omar.capacity, d1.omar.stock-request
- activity.d1.omar.stock-request → activity.d2.omar.receive-stock-request: observation_sequence_not_causality [observed_relation] · d1.omar.stock-request, d2.omar.receive-stock-request
- activity.d2.omar.receive-stock-request → activity.d2.omar.hold: observation_sequence_not_causality [observed_relation] · d2.omar.receive-stock-request, d2.omar.hold
- activity.d3.omar.receive-auto → activity.d4.omar.manual-exception: observation_sequence_not_causality [observed_relation] · d3.omar.receive-auto, d4.omar.manual-exception
- activity.d4.omar.manual-exception → activity.d5.omar.hold-new: observation_sequence_not_causality [observed_relation] · d4.omar.manual-exception, d5.omar.hold-new
- activity.d1.ben.qc-report → activity.d2.ben.qc-answer: observation_sequence_not_causality [observed_relation] · d1.ben.qc-report, d2.ben.qc-answer
- activity.d2.ben.qc-answer → activity.d3.ben.physical-print: observation_sequence_not_causality [observed_relation] · d2.ben.qc-answer, d3.ben.physical-print
- activity.d3.ben.qc-marker → activity.d4.ben.qc-feedback: observation_sequence_not_causality [observed_relation] · d3.ben.qc-marker, d4.ben.qc-feedback
- activity.d4.ben.qc-feedback → activity.d5.ben.absent-context: observation_sequence_not_causality [observed_relation] · d4.ben.qc-feedback, d5.ben.absent-context
- activity.d1.eva.dispatch-board → activity.d2.eva.verbal-receipt: observation_sequence_not_causality [observed_relation] · d1.eva.dispatch-board, d2.eva.verbal-receipt
- activity.d2.eva.verbal-receipt → activity.d2.eva.collection: observation_sequence_not_causality [observed_relation] · d2.eva.verbal-receipt, d2.eva.collection
- activity.d2.eva.collection → activity.d3.eva.ready: observation_sequence_not_causality [observed_relation] · d2.eva.collection, d3.eva.ready
- activity.d1.noah.quote-copy → activity.d1.noah.baseline: observation_sequence_not_causality [observed_relation] · d1.noah.quote-copy, d1.noah.baseline
- activity.d1.noah.baseline → activity.d2.noah.duplicate-entry: observation_sequence_not_causality [observed_relation] · d1.noah.baseline, d2.noah.duplicate-entry
- activity.d2.noah.duplicate-entry → activity.d2.noah.suggestion: observation_sequence_not_causality [observed_relation] · d2.noah.duplicate-entry, d2.noah.suggestion
- activity.d2.noah.suggestion → activity.d3.noah.draft-pilot: observation_sequence_not_causality [observed_relation] · d2.noah.suggestion, d3.noah.draft-pilot
- activity.d3.noah.draft-pilot → activity.d3.noah.pilot-measure: observation_sequence_not_causality [observed_relation] · d3.noah.draft-pilot, d3.noah.pilot-measure
- activity.d3.noah.pilot-measure → activity.d4.noah.duplicate-failure: observation_sequence_not_causality [observed_relation] · d3.noah.pilot-measure, d4.noah.duplicate-failure
- activity.d4.noah.pause-pilot → activity.d4.noah.rework: observation_sequence_not_causality [observed_relation] · d4.noah.pause-pilot, d4.noah.rework
- activity.d4.noah.rework → activity.d5.noah.confirm-rule: observation_sequence_not_causality [observed_relation] · d4.noah.rework, d5.noah.confirm-rule
- activity.d5.noah.confirm-rule → activity.d5.noah.paused-still: observation_sequence_not_causality [observed_relation] · d5.noah.confirm-rule, d5.noah.paused-still
- activity.d2.ben.qc-answer → activity.d2.eva.verbal-receipt: reported_physical_handoff [reported_relation] · d2.ben.qc-answer, d2.eva.verbal-receipt
- activity.d3.leah.current-approval → activity.d3.isha.approval-event: same_exact_current_proof_approval [simulated_observed_relation] · d3.leah.current-approval, d3.isha.approval-event
- activity.d3.isha.approval-event → activity.d3.omar.receive-auto: simulated_handoff_with_manual_release [simulated_observed_relation] · d3.isha.approval-event, d3.omar.receive-auto
- activity.d3.ben.qc-marker → activity.d3.eva.ready: quality_marker_read_by_dispatch [simulated_observed_relation] · d3.ben.qc-marker, d3.eva.ready
- activity.d4.leah.wrong-delivered → activity.d4.eva.correct-delivery: contradicted_delivery_claim [correction] · d4.leah.wrong-delivered, d4.eva.correct-delivery
- activity.d4.leah.rule-report → activity.d5.noah.confirm-rule: later_documented_rule [documented_update] · d4.leah.rule-report, d5.noah.confirm-rule
- activity.d5.noah.confirm-rule → activity.d5.leah.new-quote: new_rule_applies_to_new_quote [simulated_observed_relation] · d5.noah.confirm-rule, d5.leah.new-quote

## Handoffs
- Leah Brooks → Isha Rao · juniper-team-workspace/jobs/M801-D · receiver evidence present · d1.leah.design-request, d1.isha.receive-brief
- Isha Rao → Leah Brooks · juniper-team-workspace/jobs/M801-P · receiver evidence present · d1.isha.send-proof, d2.leah.receive-proof
- Omar Chen → Ben Ortiz · juniper-team-workspace/jobs/M801-S · receipt not observed · d1.omar.stock-request
- Isha Rao → Leah Brooks · juniper-team-workspace/jobs/M801-C · receipt not observed · d2.isha.correction

## Questions
- What happens between physical colour check and dispatch? [answered_as_report] Signed paper traveller and first sheet in blue tray; verbal handoff to Eva. Not directly observed or independently verified. · d2.ben.qc-answer, d2.eva.verbal-receipt
- How much stock is usable? [answered_as_report] Reported 18 packs total, 4 quarantined, 14 usable; quality release remains separate. · d2.omar.receive-stock-request
- What establishes the quality release? [answered_as_report] The planner report says quality release was checked before the visibly saved release; physical check is not directly filmed. · d3.omar.receive-auto
- What confirms final customer delivery and resolves the customer’s earlier concern? [open] · d5.eva.delivery-open, d4.leah.wrong-delivered
- Confirm the threshold and effective date. [answered_with_document] Policy P-09 documents the future rule without revising historical decisions. · d5.noah.confirm-rule
- Has idempotency been verified and who will approve any restart? [open] · d5.noah.paused-still
- How consistently is the QC marker used, including the unobserved afternoon? [open] · d4.ben.qc-feedback, d5.ben.absent-context

## Rules
[
  {
    "id": "commercial-approval",
    "state": "documented_for_future_work",
    "threshold_gbp": 2000,
    "effective_at": "2026-11-06T09:00:00Z",
    "source_ids": [
      "d5.noah.confirm-rule",
      "d5.leah.new-quote"
    ],
    "historical_decisions_rewritten": false,
    "artwork_approval_is_separate": true
  }
]

## Method and limits
{
  "author": "primary assistant in this conversation",
  "method": "authored analysis from synthetic observations, replayed by generic code",
  "blinded": false,
  "separate_model_call": false,
  "automatic_production_analyst": false
}
- Not a blind model benchmark. Scenario author knows the story.
- Cannot test capture, redaction, video extraction or actual automation effectiveness.
