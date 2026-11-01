# Oriole Calibration Services: OC-472 intake, results, partial release, collection and billing

Map: oriole.ai-map-20261028 · activity-4f6766bb7fe4

Model: gpt-6.1-sol. Fictional activity data; no recording exists.

## Steps

### Read client calibration request

Nadia Cole · observed · request_read

Nadia reads Ruth Lane’s request from Kestrel Foods to calibrate probes 47A and 47B under OC-472.

Evidence: `n.request`

Limits: The email does not confirm physical receipt.

### View intake record marked Received

Nadia Cole · observed · displayed_received

Nadia views OC-472 listing probes 47A and 47B with intake status Received.

Evidence: `n.intake`

Limits: The physical receipt procedure and receipt execution are not shown.

### Send bench testing handoff

Nadia Cole · observed · sent_and_matched_to_receipt

Nadia sends intake-desk / bench message B-11 asking Mateo to test both OC-472 probes and attach results before quality review.

Evidence: `n.bench-send`

Limits: The request does not demonstrate that testing or attachment occurred.

### Open intake handoff

Mateo Silva · observed · opened

Mateo opens intake-desk / bench message B-11 from Nadia for OC-472, naming probes 47A and 47B.

Evidence: `m.bench-receive`

### View draft results with failed 47B reading

Mateo Silva · observed · draft_with_initial_failure

Mateo views saved result file OC-472-R1, marked Draft. Its 47A readings meet tolerance; 47B fails its initial reading.

Evidence: `m.results-r1`

Limits: Viewing saved results does not directly observe physical testing. No retest or quality approval appears in this observation; later evidence is represented separately.

### Send draft results for quality review

Mateo Silva · observed · sent_and_matched_to_receipt

Mateo sends quality-lab / review message Q-52 to Lin, linking OC-472-R1 and flagging the failed 47B reading. The prior outgoing-only interpretation is superseded by Lin’s day-2 opening of the matching message.

Evidence: `m.quality-send`, `l.quality-receive`

Limits: The earlier lack of receiving evidence is resolved by l.quality-receive; the request itself does not establish completed review.

### View approval for separate job OC-427

Lin Wu · observed · displayed_approved

Lin opens certificate QA-427 for OC-427, which displays Approved.

Evidence: `l.other-approval`

Limits: This is a different job and supplies no approval evidence for OC-472.

### Check OC-472 pending review state

Lin Wu · observed · displayed_awaiting_review

Lin checks a pending review list showing OC-472 as Awaiting review on 2 November.

Evidence: `l.pending`

Limits: This list does not show Lin opening quality-lab / review Q-52 or reviewing its results; later opening and release records are separate steps.

### View next-afternoon collection booking

Felix Grant · observed · booked_handover_blank

Felix views an OC-472 collection slot booked for the next afternoon; the handover field remains blank.

Evidence: `f.booked`

Limits: The booking does not establish collection or physical handover.

### Ask which probes are released

Felix Grant · observed · sent_and_matched_to_receipt

Felix sends dispatch-desk / collection message Q-52 to Nadia asking which OC-472 probes are actually released. The prior outgoing-only interpretation is superseded by Nadia’s day-2 opening of the matching message.

Evidence: `f.pickup-send`, `n.pickup-receive`

Limits: The earlier lack of receiving evidence is resolved by n.pickup-receive. This message is distinct from quality-lab / review Q-52.

### View draft invoice covering both probes

Sana Patel · observed · draft_revision_1_retained_in_history

Sana views INV-472 revision 1 covering both OC-472 probes, marked Draft. The later revision-2 display retains revision 1 in history as a draft for both probes.

Evidence: `s.draft`, `s.sent`

Limits: No sent receipt or payment entry is supplied for revision 1; the later sent receipt concerns revision 2.

### View outgoing claim that both probes are ready

Nadia Cole · observed · outgoing_readiness_claim_later_corrected

Nadia’s Sent folder shows an email to Ruth saying both OC-472 probes are ready for collection. On day 2 Nadia explicitly calls this earlier email premature and sends a correction.

Evidence: `n.ready-claim`, `n.correction`

Limits: Observed execution for the original observation is viewing the Sent-folder item; readiness is an attributed claim. No client receipt or underlying quality-release evidence for the original both-ready claim is supplied. The original claim did not resolve the earlier draft failure or pending review state; the later correction supersedes it.

### Open lab review request for R1

Lin Wu · observed · opened

At 08:40 on 3 November, Lin opens Mateo’s quality-lab / review Q-52 linked to OC-472-R1.

Evidence: `l.quality-receive`

Limits: Opening the request does not itself demonstrate all review actions.

### View approval for 47A and hold for 47B

Lin Wu · observed · 47A_approved_47B_hold_retest_required

At 09:15 on 3 November, Lin views signed QA-472-A, Approved for 47A only. OC-472 probe 47B is explicitly Hold — retest required.

Evidence: `l.release-a`

Limits: The observed action is viewing the signed record; the signing and detailed review procedure are not shown. This approval does not release the whole job.

### Describe paper temperature check and signed-sheet attachment

Mateo Silva · reported · process_reported_case_execution_unconfirmed

Mateo writes that he checks temperature on a paper bench sheet before entering results and attaches the signed sheet after the run.

Evidence: `m.paper-report`

Limits: This is an attributed process explanation, not direct observation or confirmation of a paper check or attachment for either OC-472 probe.

### Open dispatch release-status request

Nadia Cole · observed · opened

At 09:32 on 3 November, Nadia opens Felix’s dispatch-desk / collection Q-52 asking which probes are released.

Evidence: `n.pickup-receive`

Limits: This is not Mateo’s quality-lab / review Q-52.

### Send 47A-only release instruction

Nadia Cole · observed · sent_and_matched_to_receipt

At 09:40 on 3 November, Nadia sends dispatch-desk / release REL-8 to Felix, naming QA-472-A and instructing release of 47A only while keeping 47B on hold.

Evidence: `n.release-send`

Limits: The instruction is not a physical handover.

### Read 47A-only release instruction

Felix Grant · observed · read

At 09:46 on 3 November, Felix reads Nadia’s dispatch-desk / release REL-8: release only 47A and keep 47B on hold.

Evidence: `f.release-receive`

Limits: Reading the instruction does not establish collection.

### View passing 47B retest awaiting quality review

Mateo Silva · observed · R2_ready_for_quality_review

At 11:10 on 3 November, Mateo views saved OC-472-R2. The new 47B reading meets tolerance; the review status is Ready for quality review.

Evidence: `m.retest`

Limits: Physical retesting is not directly observed. Passing tolerance and Ready for quality review do not establish approval; no subsequent 47B release record is supplied.

### Read future second-reviewer policy

Lin Wu · observed · effective_9_November_not_current_3_November

Lin reads a policy stating that from 9 November all single-probe releases require a second reviewer. The observation’s virtual date is 3 November.

Evidence: `l.future-rule`

Limits: No evidence makes the future rule retrospective or establishes that QA-472-A required or received a second review.

### Record reports Ruth collected 47A and signed dock sheet

Felix Grant · reported · 47A_collection_reported_47B_held

At 14:05 on 3 November, Felix’s dispatch record says Ruth collected 47A and signed the dock sheet; 47B is listed Held.

Evidence: `f.handover-report`

Limits: The physical exchange and signing are reported by the record, not directly observed. No receiving-side customer acknowledgment is supplied.

### View sent receipt for revised 47A-only invoice

Sana Patel · observed · revision_2_sent_paid_field_blank

At 14:20 on 3 November, Sana views a sent receipt for INV-472 revision 2, billing 47A only. Revision 1 remains a historical draft for both probes; the paid field is blank.

Evidence: `s.sent`

Limits: The sent receipt does not establish customer receipt or payment. No observation shows the invoice revision procedure or what triggered the revision.

### Send correction of premature both-ready claim

Nadia Cole · observed · correction_sent_outgoing_only

At 14:35 on 3 November, Nadia sends Ruth a correction calling the earlier both-ready email premature. She says Dispatch reports 47A collected, while 47B still awaits quality release after retest.

Evidence: `n.correction`

Limits: Collection is an attributed Dispatch report within the outgoing message. No customer reply confirming receipt is shown.

## Connections

- n1 → n2: Nadia views the intake record after reading the client request (sequence; `n.request`, `n.intake`)
- n2 → n3: Nadia sends the bench handoff after viewing intake (sequence; `n.intake`, `n.bench-send`)
- n3 → n4: Mateo opens Nadia’s handoff; intake-desk / bench B-11 and reciprocal identities match (matched_message; `n.bench-send`, `m.bench-receive`)
- n4 → n5: Mateo views draft results after opening the handoff (sequence; `m.bench-receive`, `m.results-r1`)
- n5 → n6: The quality request explicitly links OC-472-R1 and flags its failed 47B reading (explicit_link; `m.results-r1`, `m.quality-send`)
- n7 → n8: Lin checks the OC-472 pending list after viewing the separate OC-427 certificate (sequence; `l.other-approval`, `l.pending`)
- n6 → n8: OC-472 appears Awaiting review after Mateo sends the review request; this list alone does not establish message receipt (sequence; `m.quality-send`, `l.pending`)
- n9 → n10: Felix requests release details after viewing the collection booking (sequence; `f.booked`, `f.pickup-send`)
- n3 → n12: Nadia’s outgoing readiness claim is displayed later than her bench handoff (sequence; `n.bench-send`, `n.ready-claim`)
- n5 → n12: Historical inference: the later both-ready claim appeared inconsistent with the earlier failed 47B draft absent intervening resolution. The earlier unresolved interpretation is superseded by Nadia’s explicit correction that the email was premature (inference; `m.results-r1`, `n.ready-claim`, `n.correction`)
- n6 → n13: Lin opens Mateo’s request; quality-lab / review Q-52 and reciprocal identities match (matched_message; `m.quality-send`, `l.quality-receive`)
- n10 → n16: Nadia opens Felix’s request; dispatch-desk / collection Q-52 and reciprocal identities match (matched_message; `f.pickup-send`, `n.pickup-receive`)
- n8 → n13: Lin’s opening of the R1 review request occurs the day after the displayed Awaiting review state (sequence; `l.pending`, `l.quality-receive`)
- n13 → n14: Lin views the probe-specific signed release after opening the R1 request; the intervening review procedure is not shown (sequence; `l.quality-receive`, `l.release-a`)
- n14 → n17: Nadia’s release instruction explicitly names QA-472-A and carries forward its 47A-only release and 47B hold (explicit_link; `l.release-a`, `n.release-send`)
- n16 → n17: Nadia sends the release instruction after opening Felix’s release-status request (sequence; `n.pickup-receive`, `n.release-send`)
- n17 → n18: Felix reads Nadia’s instruction; dispatch-desk / release REL-8 and reciprocal identities match (matched_message; `n.release-send`, `f.release-receive`)
- n5 → n19: The later OC-472-R2 retest record shows a new passing 47B reading after the initial failure recorded in OC-472-R1; R1 remains historical evidence (explicit_link; `m.results-r1`, `m.retest`)
- n14 → n19: The saved passing retest record is displayed after the release record’s 47B hold and retest requirement; this order does not establish how the retest was initiated (sequence; `l.release-a`, `m.retest`)
- n18 → n21: The dispatch record reports 47A collection after Felix reads the 47A-only release instruction (sequence; `f.release-receive`, `f.handover-report`)
- n11 → n22: The revision-2 sent receipt explicitly retains revision 1 as the historical draft for both probes while revision 2 bills 47A only (explicit_link; `s.draft`, `s.sent`)
- n21 → n22: The 47A-only invoice receipt is displayed after the reported 47A collection; a collection-triggered billing rule is not established (sequence; `f.handover-report`, `s.sent`)
- n12 → n23: Nadia explicitly corrects her earlier both-ready email as premature (explicit_link; `n.ready-claim`, `n.correction`)
- n21 → n23: The correction attributes the 47A collection claim to Dispatch, consistent with Felix’s earlier record; the exact transmission from Dispatch to Nadia is unobserved (inference; `f.handover-report`, `n.correction`)
- n19 → n23: Nadia’s later correction says 47B awaits quality release after retest, consistent with R2’s Ready for quality review state; her access to R2 is not shown (inference; `m.retest`, `n.correction`)
- n15 → n19: Mateo’s paper-sheet process explanation precedes the R2 display; the ordering does not establish a paper check or attachment for R2 (sequence; `m.paper-report`, `m.retest`)
- n14 → n20: Lin reads the future policy after viewing QA-472-A; the policy’s stated effective date does not establish requirements for that earlier release (sequence; `l.release-a`, `l.future-rule`)

## Current understanding

- OC-472 concerns Kestrel Foods probes 47A and 47B. The client request and displayed Received intake status establish screen evidence of intake, without establishing physical receipt. (observed; `n.request`, `n.intake`)
- Nadia’s bench handoff to Mateo is matched by namespace, channel, message ID and reciprocal identities: intake-desk / bench B-11. (observed; `n.bench-send`, `m.bench-receive`)
- OC-472-R1 remains a historical Draft with passing 47A readings and an initial failed 47B reading. Mateo forwarded that version and failure for review. (observed; `m.results-r1`, `m.quality-send`)
- The day-1 Awaiting review display remains historical evidence. QA-427 belongs to separate job OC-427 and provides no OC-472 approval. (observed; `l.pending`, `l.other-approval`)
- The prior interpretation that both Q-52 messages were outgoing-only is superseded. Lin opens Mateo’s quality-lab / review Q-52, and Nadia opens Felix’s dispatch-desk / collection Q-52. These are separate matched exchanges, not one shared message. (observed; `m.quality-send`, `l.quality-receive`, `f.pickup-send`, `n.pickup-receive`)
- QA-472-A displays signed approval for 47A only and a retest-required hold for 47B. Nadia explicitly references that certificate in REL-8, and Felix reads the matching 47A-only instruction. (observed; `l.release-a`, `n.release-send`, `f.release-receive`)
- Mateo reports checking temperature on a paper bench sheet before entering results and attaching the signed sheet after the run. This describes work outside the screen but does not confirm its execution for either probe. (reported; `m.paper-report`)
- R2 supplies a new passing 47B retest reading and Ready for quality review status. It does not erase R1’s initial failure or establish 47B release; Nadia’s later correction still says quality release is awaited. (observed; `m.results-r1`, `m.retest`, `n.correction`)
- The earlier unresolved both-ready claim is explicitly corrected by Nadia as premature. The supplied correction establishes her retraction, while the original basis for sending the claim remains unexplained. Both customer communications lack receiving-side evidence. (observed; `n.ready-claim`, `n.correction`)
- Collection has progressed beyond the earlier booking in the supplied reports: Felix’s dispatch record says Ruth collected 47A and signed a dock sheet, while 47B remained held. Nadia repeats a Dispatch-attributed collection claim; this is not independent customer confirmation or directly observed physical handover. (reported; `f.booked`, `f.handover-report`, `n.correction`)
- Billing now includes a sent receipt for INV-472 revision 2 covering 47A only. Revision 1 remains a draft for both probes. The paid field is blank, so payment is not established. (observed; `s.draft`, `s.sent`)
- The 47A-only invoice is consistent with the partial release and reported collection, but the evidence does not establish what prompted Sana’s revision or how she learned the billable scope. (inferred; `l.release-a`, `f.handover-report`, `s.sent`)
- The second-reviewer policy takes effect on 9 November according to the displayed notice. It supplies no retrospective requirement or evidence of a second review for the 3 November single-probe release. (observed; `l.future-rule`, `l.release-a`)

## Questions

- **Nadia Cole — open:** How were probes 47A and 47B physically received and identified for OC-472, and what action produced the Received intake status? (`n.request`, `n.intake`)
- **Mateo Silva — open:** How were the readings in OC-472-R1 obtained and recorded, and was 47B retested or documented in a later result version after its initial failure? (`m.results-r1`, `m.quality-send`)
  Partially answered: Mateo reports a paper temperature check before results entry and signed-sheet attachment after the run, but does not establish those actions for R1. Observed OC-472-R2 records a new passing 47B retest reading awaiting quality review. How R1 readings were actually obtained and recorded remains open. (`m.paper-report`, `m.retest`)
- **Lin Wu — open:** Did you review OC-472-R1 or a later version, and what probe-specific review decision and release record, if any, resulted? (`m.quality-send`, `l.pending`)
  Partially answered by observation: Lin opens the request linked to R1 and subsequently views signed QA-472-A approving 47A only, with 47B held for retest. The detailed review execution, the result version underlying that release, and any review of R2 are not established. (`l.quality-receive`, `l.release-a`, `m.retest`)
- **Nadia Cole — open:** What information supported your email saying both probes were ready, and how did you establish each probe’s release status before sending it? (`n.ready-claim`, `m.results-r1`, `l.pending`, `f.pickup-send`)
  Nadia later calls the earlier both-ready email premature and corrects it. This resolves whether she stands by that claim, but does not explain its original information source or how she checked release status before sending it. (`n.correction`)
- **Sana Patel — open:** What information determines which probes you include when revising an invoice, and how did you obtain the 47A-only scope for INV-472 revision 2? (`s.draft`, `s.sent`, `f.handover-report`)

## Limits

- Entirely fictional activity datasets; no videos or real accounts were used.
- Two selected virtual workdays, not a complete company or full working-day recording.
- Observation timestamps identify displayed states and reports, not task durations.
- Coverage consists of selected displayed states and attributed reports across two virtual workdays, not complete company or working-day coverage.
- Observation timestamps establish displayed order and report timing, not task durations or the time of physical execution.
- Execution flags on observed nodes refer to their stated screen actions. Physical receipt, testing, paper checks, signing and handover are not directly observed.
- The prior map is retained as historical interpretation, not independent evidence. Its outgoing-only conclusions and blanket absence claims about retesting, release, collection and invoice sending are superseded to the extent supported by the new observations.
- No supplied evidence confirms customer receipt of the outgoing updates or invoice, payment, or subsequent quality release of 47B.
- Reported collection and the paper-sheet process remain attributed reports; neither is upgraded to directly observed physical execution.
- The future policy notice does not establish retrospective application to the displayed release.
