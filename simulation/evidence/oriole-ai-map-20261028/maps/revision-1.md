# Oriole Calibration Services: OC-472 intake, results, review, collection and billing

Map: oriole.ai-map-20261028 · activity-d31ff2e27d97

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

Limits: Viewing saved results does not directly observe physical testing. No retest or quality approval appears.

### Send draft results for quality review

Mateo Silva · observed · outgoing_only

Mateo sends quality-lab / review message Q-52 to Lin, linking OC-472-R1 and flagging the failed 47B reading.

Evidence: `m.quality-send`

Limits: No matching incoming observation establishes Lin’s receipt or opening of this message.

### View approval for separate job OC-427

Lin Wu · observed · displayed_approved

Lin opens certificate QA-427 for OC-427, which displays Approved.

Evidence: `l.other-approval`

Limits: This is a different job and supplies no approval evidence for OC-472.

### Check OC-472 pending review state

Lin Wu · observed · displayed_awaiting_review

Lin checks a pending review list showing OC-472 as Awaiting review.

Evidence: `l.pending`

Limits: The list does not show Lin opening quality-lab / review Q-52 or reviewing its results.

### View next-afternoon collection booking

Felix Grant · observed · booked_handover_blank

Felix views an OC-472 collection slot booked for the next afternoon; the handover field remains blank.

Evidence: `f.booked`

Limits: The booking does not establish collection or physical handover.

### Ask which probes are released

Felix Grant · observed · outgoing_only

Felix sends dispatch-desk / collection message Q-52 to Nadia asking which OC-472 probes are actually released.

Evidence: `f.pickup-send`

Limits: No matching receipt or reply is supplied. This message is distinct from quality-lab / review Q-52.

### View draft invoice covering both probes

Sana Patel · observed · draft_revision_1

Sana views INV-472 revision 1 covering both OC-472 probes, marked Draft.

Evidence: `s.draft`

Limits: No sent receipt or payment entry is supplied.

### View outgoing claim that both probes are ready

Nadia Cole · observed · outgoing_readiness_claim

Nadia’s Sent folder shows an email to Ruth saying both OC-472 probes are ready for collection.

Evidence: `n.ready-claim`

Limits: Observed execution is viewing the Sent-folder item; readiness is an attributed claim. No client receipt or underlying quality-release evidence is supplied. The claim does not resolve the earlier draft failure or pending review state.

## Connections

- n1 → n2: Nadia views the intake record after reading the client request (sequence; `n.request`, `n.intake`)
- n2 → n3: Nadia sends the bench handoff after viewing intake (sequence; `n.intake`, `n.bench-send`)
- n3 → n4: Mateo opens Nadia’s handoff; namespace intake-desk, channel bench, ID B-11 and reciprocal identities match (matched_message; `n.bench-send`, `m.bench-receive`)
- n4 → n5: Mateo views draft results after opening the handoff (sequence; `m.bench-receive`, `m.results-r1`)
- n5 → n6: The quality request explicitly links OC-472-R1 and flags its failed 47B reading (explicit_link; `m.results-r1`, `m.quality-send`)
- n7 → n8: Lin checks the OC-472 pending list after viewing the separate OC-427 certificate (sequence; `l.other-approval`, `l.pending`)
- n6 → n8: OC-472 appears Awaiting review after Mateo sends the review request; this does not establish message receipt (sequence; `m.quality-send`, `l.pending`)
- n9 → n10: Felix requests release details after viewing the collection booking (sequence; `f.booked`, `f.pickup-send`)
- n3 → n12: Nadia’s outgoing readiness claim is displayed later than her bench handoff (sequence; `n.bench-send`, `n.ready-claim`)
- n5 → n12: The later both-probes readiness claim appears inconsistent with the earlier failed 47B draft result unless intervening work occurred; no such resolution is supplied (inference; `m.results-r1`, `n.ready-claim`)

## Current understanding

- OC-472 concerns Kestrel Foods probes 47A and 47B. The client request and displayed Received intake status establish screen evidence of intake, but do not establish physical receipt. (observed; `n.request`, `n.intake`)
- The bench handoff from Nadia to Mateo is supported by matching outgoing and incoming intake-desk / bench B-11 observations. (observed; `n.bench-send`, `m.bench-receive`)
- OC-472-R1 displays a passing 47A reading and an initial failing 47B reading in Draft status. Mateo’s outgoing request explicitly forwards that version and failure for quality review. (observed; `m.results-r1`, `m.quality-send`)
- Lin’s supplied OC-472 view shows Awaiting review. The Approved certificate belongs to OC-427; neither observation establishes OC-472 quality approval. (observed; `l.pending`, `l.other-approval`)
- The two Q-52 messages are distinct: Mateo sends quality-lab / review Q-52 to Lin, while Felix sends dispatch-desk / collection Q-52 to Nadia. Both remain outgoing-only in the supplied evidence. (observed; `m.quality-send`, `f.pickup-send`)
- Nadia’s email claims that both probes are ready. The supplied earlier failure, pending review state and release-details request leave the basis for that claim unresolved; they do not prove what happened between those displays and the email. (inferred; `n.ready-claim`, `m.results-r1`, `l.pending`, `f.pickup-send`)
- Collection is represented by a future booking with blank handover, and billing by INV-472 revision 1 in Draft status. Collection, invoice sending and payment are not established by these displays. (observed; `f.booked`, `s.draft`)

## Questions

- **Nadia Cole — open:** How were probes 47A and 47B physically received and identified for OC-472, and what action produced the Received intake status? (`n.request`, `n.intake`)
- **Mateo Silva — open:** How were the readings in OC-472-R1 obtained and recorded, and was 47B retested or documented in a later result version after its initial failure? (`m.results-r1`, `m.quality-send`)
- **Lin Wu — open:** Did you review OC-472-R1 or a later version, and what probe-specific review decision and release record, if any, resulted? (`m.quality-send`, `l.pending`)
- **Nadia Cole — open:** What information supported your email saying both probes were ready, and how did you establish each probe’s release status before sending it? (`n.ready-claim`, `m.results-r1`, `l.pending`, `f.pickup-send`)

## Limits

- Entirely fictional activity datasets; no videos or real accounts were used.
- Two selected virtual workdays, not a complete company or full working-day recording.
- Observation timestamps identify displayed states and reports, not task durations.
- The supplied activity is entirely fictional; no videos or real accounts were used.
- Coverage consists of selected displayed states and attributed reports, not complete working-day recordings.
- Timestamps establish displayed order, not task durations.
- Execution flags refer to the stated screen actions; no physical receipt, testing or handover execution is directly observed.
- No prior map was supplied.
- No observations establish retesting, OC-472 quality release, client receipt of the readiness email, completed collection, invoice sending or payment.
