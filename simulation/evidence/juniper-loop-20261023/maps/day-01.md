# Juniper Print Studio · Day 1 · See the existing work

Map: juniper.five-day-loop-v2 · Version: day-1

**Synthetic dataset simulation. No video or real deployment exists.**

## Current understanding
- Leah saves two different quotes before posting a design request. Isha receives that request and saves a proof, but the customer has not approved the current version.
- Omar reserves only a tentative slot and requests a physical stock count. Ben’s separate reprint QC report is not proof that JP-801 stock was checked.
- Noah saves a draft invoice; Eva sees Packed for another job. Neither is evidence of invoice issue, payment, carrier collection or delivery.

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

### Omar Chen · Production planner

#### Review tentative production slot
ID: activity.d1.omar.capacity · simulated_observation · JP-801
Planner displays tentative Thursday slot; hard prerequisites are current proof approval and physical stock check. The slot is not released.
Evidence: d1.omar.capacity

#### Ask operator to check stock
ID: activity.d1.omar.stock-request · simulated_observation · JP-801
Posted M801-S requests Ben to check 170 gsm stock physically. No reply is in this evidence packet.
Evidence: d1.omar.stock-request

### Ben Ortiz · Print operator

#### Read reprint work order
ID: activity.d1.ben.other-job · simulated_observation · JP-802
Work order JP-802 describes 200 replacement labels, no-charge reprint pending a physical colour check. It is unrelated to JP-801 stock.
Evidence: d1.ben.other-job

#### Report physical quality check
ID: activity.d1.ben.qc-report · reported · JP-802
Ben types and posts: I checked the first sheet under the daylight lamp and signed the paper traveller; labels are acceptable. The physical check is not shown.
Evidence: d1.ben.qc-report

### Eva Kim · Dispatch coordinator

#### Review dispatch board
ID: activity.d1.eva.dispatch-board · simulated_observation · JP-802
Dispatch row says Packed; carrier field blank. Packed is not carrier collection or customer delivery.
Evidence: d1.eva.dispatch-board

### Noah Reed · Finance lead

#### Copy quote into draft invoice
ID: activity.d1.noah.quote-copy · simulated_observation · JP-801
Finance screen shows draft D-801 with £1,680 copied from Q-801 rev2. Draft is saved but not issued or paid.
Evidence: d1.noah.quote-copy

#### Review baseline effort report
ID: activity.d1.noah.baseline · simulated_observation · ALL
Two comparable baseline jobs JP-790 and JP-791 each needed 12 active handling minutes from finance. Report excludes waiting time. Sample n=2.
Evidence: d1.noah.baseline

## Connected relationships
- activity.d1.leah.brief → activity.d1.leah.quote-v1: explicit_continuation [observed_relation] · d1.leah.brief, d1.leah.quote-v1
- activity.d1.leah.quote-v1 → activity.d1.leah.quote-v2: explicit_continuation [observed_relation] · d1.leah.quote-v1, d1.leah.quote-v2
- activity.d1.leah.design-request → activity.d1.isha.receive-brief: matched_message_handoff [observed_relation] · d1.leah.design-request, d1.isha.receive-brief
- activity.d1.isha.receive-brief → activity.d1.isha.save-proof: explicit_continuation [observed_relation] · d1.isha.receive-brief, d1.isha.save-proof
- activity.d1.ben.other-job → activity.d1.ben.qc-report: explicit_continuation [observed_relation] · d1.ben.other-job, d1.ben.qc-report
- activity.d1.leah.quote-v2 → activity.d1.leah.design-request: observation_sequence_not_causality [observed_relation] · d1.leah.quote-v2, d1.leah.design-request
- activity.d1.isha.save-proof → activity.d1.isha.send-proof: observation_sequence_not_causality [observed_relation] · d1.isha.save-proof, d1.isha.send-proof
- activity.d1.omar.capacity → activity.d1.omar.stock-request: observation_sequence_not_causality [observed_relation] · d1.omar.capacity, d1.omar.stock-request
- activity.d1.noah.quote-copy → activity.d1.noah.baseline: observation_sequence_not_causality [observed_relation] · d1.noah.quote-copy, d1.noah.baseline

## Handoffs
- Leah Brooks → Isha Rao · juniper-team-workspace/jobs/M801-D · receiver evidence present · d1.leah.design-request, d1.isha.receive-brief
- Isha Rao → Leah Brooks · juniper-team-workspace/jobs/M801-P · receipt not observed · d1.isha.send-proof
- Omar Chen → Ben Ortiz · juniper-team-workspace/jobs/M801-S · receipt not observed · d1.omar.stock-request

## Questions
- What happens between the physical colour check and dispatch, and where is its result handed over? [open] · d1.ben.qc-report, d1.eva.dispatch-board
- Who checks usable stock, and what excludes quarantined material? [open] · d1.omar.stock-request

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
