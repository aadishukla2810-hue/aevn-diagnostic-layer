# Juniper Print Studio · Day 2 · Connect handoffs and missing context

Map: juniper.five-day-loop-v2 · Version: day-2

**Synthetic dataset simulation. No video or real deployment exists.**

## Current understanding
- The late receiver view of M801-P completes the handoff evidence without backdating receipt to day 1.
- An old proof approval is visible; the current proof remains unapproved. Production is still on hold. Stock is a report: 18 total packs, 4 quarantined, 14 usable.
- Ben’s attributed answer explains an offline QC handoff. Eva’s report supports repeated checking, but does not establish how long it took.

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

## Connected relationships
- activity.d1.leah.brief → activity.d1.leah.quote-v1: explicit_continuation [observed_relation] · d1.leah.brief, d1.leah.quote-v1
- activity.d1.leah.quote-v1 → activity.d1.leah.quote-v2: explicit_continuation [observed_relation] · d1.leah.quote-v1, d1.leah.quote-v2
- activity.d1.leah.design-request → activity.d1.isha.receive-brief: matched_message_handoff [observed_relation] · d1.leah.design-request, d1.isha.receive-brief
- activity.d1.isha.receive-brief → activity.d1.isha.save-proof: explicit_continuation [observed_relation] · d1.isha.receive-brief, d1.isha.save-proof
- activity.d1.isha.send-proof → activity.d2.leah.receive-proof: matched_message_handoff [observed_relation] · d1.isha.send-proof, d2.leah.receive-proof
- activity.d1.ben.other-job → activity.d1.ben.qc-report: explicit_continuation [observed_relation] · d1.ben.other-job, d1.ben.qc-report
- activity.d1.omar.capacity → activity.d2.omar.hold: explicit_continuation [observed_relation] · d1.omar.capacity, d2.omar.hold
- activity.d1.eva.dispatch-board → activity.d2.eva.collection: explicit_continuation [observed_relation] · d1.eva.dispatch-board, d2.eva.collection
- activity.d1.leah.quote-v2 → activity.d1.leah.design-request: observation_sequence_not_causality [observed_relation] · d1.leah.quote-v2, d1.leah.design-request
- activity.d1.leah.design-request → activity.d2.leah.receive-proof: observation_sequence_not_causality [observed_relation] · d1.leah.design-request, d2.leah.receive-proof
- activity.d2.leah.receive-proof → activity.d2.leah.old-approval: observation_sequence_not_causality [observed_relation] · d2.leah.receive-proof, d2.leah.old-approval
- activity.d1.isha.save-proof → activity.d1.isha.send-proof: observation_sequence_not_causality [observed_relation] · d1.isha.save-proof, d1.isha.send-proof
- activity.d1.isha.send-proof → activity.d2.isha.correction: observation_sequence_not_causality [observed_relation] · d1.isha.send-proof, d2.isha.correction
- activity.d1.omar.capacity → activity.d1.omar.stock-request: observation_sequence_not_causality [observed_relation] · d1.omar.capacity, d1.omar.stock-request
- activity.d1.omar.stock-request → activity.d2.omar.receive-stock-request: observation_sequence_not_causality [observed_relation] · d1.omar.stock-request, d2.omar.receive-stock-request
- activity.d2.omar.receive-stock-request → activity.d2.omar.hold: observation_sequence_not_causality [observed_relation] · d2.omar.receive-stock-request, d2.omar.hold
- activity.d1.ben.qc-report → activity.d2.ben.qc-answer: observation_sequence_not_causality [observed_relation] · d1.ben.qc-report, d2.ben.qc-answer
- activity.d1.eva.dispatch-board → activity.d2.eva.verbal-receipt: observation_sequence_not_causality [observed_relation] · d1.eva.dispatch-board, d2.eva.verbal-receipt
- activity.d2.eva.verbal-receipt → activity.d2.eva.collection: observation_sequence_not_causality [observed_relation] · d2.eva.verbal-receipt, d2.eva.collection
- activity.d1.noah.quote-copy → activity.d1.noah.baseline: observation_sequence_not_causality [observed_relation] · d1.noah.quote-copy, d1.noah.baseline
- activity.d1.noah.baseline → activity.d2.noah.duplicate-entry: observation_sequence_not_causality [observed_relation] · d1.noah.baseline, d2.noah.duplicate-entry
- activity.d2.noah.duplicate-entry → activity.d2.noah.suggestion: observation_sequence_not_causality [observed_relation] · d2.noah.duplicate-entry, d2.noah.suggestion
- activity.d2.ben.qc-answer → activity.d2.eva.verbal-receipt: reported_physical_handoff [reported_relation] · d2.ben.qc-answer, d2.eva.verbal-receipt

## Handoffs
- Leah Brooks → Isha Rao · juniper-team-workspace/jobs/M801-D · receiver evidence present · d1.leah.design-request, d1.isha.receive-brief
- Isha Rao → Leah Brooks · juniper-team-workspace/jobs/M801-P · receiver evidence present · d1.isha.send-proof, d2.leah.receive-proof
- Omar Chen → Ben Ortiz · juniper-team-workspace/jobs/M801-S · receipt not observed · d1.omar.stock-request
- Isha Rao → Leah Brooks · juniper-team-workspace/jobs/M801-C · receipt not observed · d2.isha.correction

## Questions
- What happens between physical colour check and dispatch? [answered_as_report] Signed paper traveller and first sheet in blue tray; verbal handoff to Eva. Not directly observed or independently verified. · d2.ben.qc-answer, d2.eva.verbal-receipt
- How much stock is usable? [answered_as_report] Reported 18 packs total, 4 quarantined, 14 usable; quality release remains separate. · d2.omar.receive-stock-request
- What evidence establishes the quality release before production can start? [open] · d2.omar.hold

## Rules
[]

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
