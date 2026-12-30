# AEVN release checklist

**Product promise** — Start with one or two people. Learn how their company works, identify what is missing and give each approved AI tool the smallest useful piece of verified context. The company owns the map. Decisions and execution stay with people and their existing tools.

Keep each item open until the release candidate passes its check. Record the owner, build, date, result and a link to redacted evidence beside each completed item. Reopen affected checks when a connector, model or permission rule changes.

## Nine blockers to resolve before shipping

- [ ] **1. Demonstrate an advantage over existing memory tools.** Give the same assistant comparable access to a shared document, direct integrations, GBrain alone and AEVN in separate trials. Use unfamiliar cases that depend on unwritten exceptions. Compare answer accuracy, setup time and ongoing staff effort. Show a repeatable gain in correct decisions or time saved without losing accuracy. Include interview and review time.

- [ ] **2. Verify conversation and task capture for every supported agent.** List what each integration can read, what it can contribute and what remains invisible. Test authorized hooks, SDK events or imports separately from read-only MCP retrieval. Follow a task across sessions. Keep the relevant excerpt, author, source, time and task state. Disconnect, reconnect and replay events. Flag missing intervals, avoid duplicates and show when history cannot be recovered.

- [ ] **3. Recover dark data.** Give the app two similar cases with different outcomes and no recorded explanation. Verify that it asks the right employee what changed the decision. Link the answer to the case, capture when the exception applies and let an authorized owner review it. Repeat without screen recording.

- [ ] **4. Prevent false memories.** Test a suggestion, a personal habit, a failed action and an agent claiming success without evidence. Keep each distinct from an approved rule or confirmed result. Trace claims to their original sources. Repeated AI summaries of one claim must never count as independent evidence.

- [ ] **5. Keep memory current.** Change an approved rule and introduce a contradictory record. Verify that daily checks surface the conflict, route it to the owner and flag uncertainty until resolved. Check that two agents receive the corrected rule, prior versions remain distinguishable and rollback works.

- [ ] **6. Protect private information.** Test separate companies, teams, users and agents. Require authenticated identities, explicit capture permission and permission checks on each request. Verify that private conversations stay private by default. Inspect the exact outgoing context. Test denial, revocation and deletion across search, summaries, caches, history and exports. Check retention and audit records. Keep raw recordings local and require separate consent for training.

- [ ] **7. Make missing knowledge visible.** Remove a source, leave a workflow without an owner and skip an interview. The coverage dashboard should identify each gap, show the last successful sync and suggest the next useful question or invitation. Measure coverage against named sources and workflows. Unknown work stays unknown.

- [ ] **8. Prove processing costs are sustainable.** Set a per-customer budget and response-time target before the pilot. Measure onboarding, a normal day, an idle day and a backlog on representative hardware. Verify that unchanged inputs skip extraction. Include local hardware requirements, hosted compute, storage, backups, monitoring, payment fees and support in the cost review.

- [ ] **9. Prove simple onboarding.** Run one trial with a founder’s outline and another with no outline. One or two people should produce a useful, editable map and a sourced answer without developer assistance. Invite a colleague, link a person to two departments and verify that a second approved agent can reuse the same knowledge without repeating setup.

## End-to-end release test

Sales asks an assistant to draft a 25% discount offer. The earlier deal was prepaid annually. The new customer pays monthly. Only Finance knows why that difference matters.

1. Capture the authorized request as a draft. No evidence supports marking the offer approved or sent.
2. Ask Finance about the exception. Have the owner confirm the rule and its scope.
3. Ask a different assistant about the monthly offer. It should identify the approval requirement and cite the rule without exposing private messages or unrelated contracts.
4. Change the rule, disconnect a source and revoke the second assistant’s access. Verify that the map flags the gap, authorized users see the current rule and the revoked assistant receives no further context.

**Known starting point** — The [local map service](company-map-service.md#limits) documents gaps in production authentication, tenant isolation and shared-data retention. The [product brief](AEVN_SaaS.md) describes intended behavior. Neither is evidence that these checks have passed.
