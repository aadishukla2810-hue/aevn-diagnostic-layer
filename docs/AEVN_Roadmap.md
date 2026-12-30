# AEVN product plan and phase status

**30 December 2026 · Engineering handoff**
[Repository and setup](../README.md) · [Original SaaS brief](AEVN_SaaS.md) · [Product overview PDF](AEVN_Product_Brief.pdf) · [Release checklist](AEVN_Release_Checklist.md)

AEVN is the company memory layer for AI assistants. A company should be able to start with one or two people, capture the judgment behind real decisions, and take that knowledge with it when it changes AI tools. People and their existing tools still perform the work.

**Current milestone** — Phases 1 and 2 are complete for local testing. An employee can explain a decision and the company owner can approve a rule. **Next** — Turn that approved guidance into a sourced entry on the company map. The remaining phases below are the proposed build order. All nine release checks remain open.

## The test case that ties the product together

Sales offered 25% off an annual prepaid deal. A monthly customer asks for the same discount. The CRM shows the first offer, but leaves out the reason it was allowed. Finance knows that monthly deals need written approval.

1. **Works locally today.** The owner selects the Finance employee and describes the two cases. The employee explains the difference, who approves exceptions and what evidence counts. The owner can request corrections and approve the guidance.
2. **Next milestone.** A reviewer selects the exact rule to publish, links it to Sales and Finance, and limits its audience. The map shows the decision, evidence reference and review date.
3. **Target experience.** An authorized assistant asks about the monthly deal and receives “Get written Finance approval before offering 25% off a monthly plan” with a citation. The private interview, internal margins and unrelated deals stay out of the response. The offer remains a draft. When the rule changes, every authorized assistant should get the corrected answer.

The missing reason is **dark data**. Screens and connected systems may show what happened. A targeted question can uncover the unwritten condition, exception, workaround or handoff that determined the outcome.

## Build sequence

| Phase | Deliverable | Status |
| --- | --- | --- |
| 1 | Company structure, identity and onboarding | Complete locally |
| 2 | Employee interviews and review of unwritten decisions | Complete locally |
| 3 | Living company map and GBrain memory | Separate prototypes exist. Integration is next. |
| 4 | Permission gateway and read-only assistant access | Fictional local pilot only |
| 5 | Consented recording, documents and business integrations | Recorder and activity prototypes exist |
| 6 | Conversation and task capture from connected agents | Planned |
| 7 | Daily updates, conflicts and knowledge gaps | Planned |
| 8 | Real-team evaluation and model improvements | Planned |
| 9 | Production operations and rollout | Planned |

## Completed local phases

### 1. Company workspace

- Create an account, sign in, switch companies and recover access with a previously saved one-time code. Password resets end existing sessions.
- Start with a founder’s outline or an empty company. Add departments, nested teams and leads. One person can hold several roles across teams.
- Invite people through expiring, single-use links and manage owner, admin and member permissions. Review locally suggested roles from a saved work description or assign them manually.
- Persist membership and structure in local SQLite. Reject stale edits and enforce workspace boundaries on the server.

**Limits.** Invitations run on the same Mac. Email delivery, mailbox verification and hosted multi-user access are still pending. A role assignment alone grants no administrative rights.

[Workspace UI](../src/workspace/Workspace.jsx) · [Organization store](../lib/organization.mjs) · [Authenticated API](../lib/workspace-api.mjs) · [Local role suggestions](../lib/local-roles.mjs)

### 2. Decision interviews

- Start a self-interview or have the owner request an interview from a specific employee. Compare two cases or walk through one case without recording.
- Ask what happened, why it happened, what would change the decision, who takes responsibility and what a colleague should do next. Save a private draft, resume it or mark gaps unknown.
- With permission, send just the saved decision explanation to local Ollama. Qwen selects a follow-up from a fixed list and quotes the explanation. Guided questions remain available offline.
- Let the employee review and share the answers with the owner. Personal practices and uncertain accounts stay distinct from proposed rules. Only the owner can approve a complete proposal or return it for correction.
- Keep the respondent, questions, answers, timestamps and review decision together. Support withdrawal and deletion. Removing a respondent deletes their interviews and associated approvals.

**Limits.** Approval records a human decision. It does not prove that a reported action succeeded. The current version stores the latest answers in local SQLite, readable by anyone with direct file access. Interviews have no revision archive, automatic map publication, agent access or training use.

[Interview UI](../src/workspace/Interviews.jsx) · [Interview permissions and state](../lib/interviews.mjs) · [Local interviewer](../lib/local-interviewer.mjs)

### Verification record

Local checks used fictional companies and isolated profiles on 30 December 2026. A clean checkout of the staged code passed **65 automated tests** and the Chromium workspace scenario with the model unavailable. A separate browser run with local `qwen3:14b-q4_K_M` exercised role suggestions and a follow-up about whose approval counts. These checks cover the local workflow. A real-team trial, recording quality and production security still need independent evaluation.

Reproduce from the repository root with Node 24 and Chromium. The last command requires Ollama with the configured local model installed.

```sh
npm ci
npx playwright install chromium
node scripts/generate-privacy-rules.mjs --check
node --test scripts/*.test.mjs browser-extension/*.test.mjs privacy-rules/*.test.mjs
npm run workspace:e2e
AEVN_TEST_OLLAMA=1 npm run workspace:e2e
```

[Workspace API tests](../scripts/workspace.test.mjs) · [End-to-end browser scenario](../scripts/workspace.e2e.mjs)

## Remaining work and acceptance criteria

### 3. Living company map and GBrain

Start with one rule. Reuse the [map service](company-map-service.md), [map UI](../prototypes/workflow-map/README.md) and [GBrain pilot](../scripts/pilot-gbrain.mjs) behind authenticated workspace permissions. The existing map service is a single-user prototype. The memory pilot uses a temporary database and a prewritten excerpt.

1. Add a separate publication decision. Show the respondent and owner the exact excerpt and intended audience. Existing consent to owner review does not authorize broader use.
2. Give each published rule a stable ID, company, scope, owner, source reference, revision, review date and access policy. Preserve the private source separately. Index only permitted excerpts in company-scoped GBrain memory.
3. Build the zoomable view from company to departments, people, roles, workflows, steps, decisions and exceptions. Include cross-team handoffs and authorized evidence links. Support edits, version history, rollback and portable export.
4. Invalidate stale entries on corrections, withdrawal or deletion. Decide how a team can retain independently revalidated guidance when the original respondent leaves. Preserve the current deletion behavior until that policy is agreed.

**Pass when** the discount rule appears once after publication, survives a restart, links back to its source for authorized viewers and becomes unavailable on withdrawal. Another company cannot find it.

### 4. Permission gateway and read-only MCP

Authenticate both the requesting person and the connected assistant. Check company, team, purpose, rule status and scope on each request. Return the minimum approved excerpt with a citation. Preview and log what leaves the workspace. Deny ambiguous requests and apply revocation immediately, including cached results.

**Pass when** two authorized assistants independently answer the monthly discount question with the same current citation. A denied assistant gets no context. No raw interview or unrelated margin crosses the gateway. Run the first small team trial here before expanding capture.

### 5. Recording, documents and business systems

Connect the [macOS recorder](../observer-macos/), browser helper and [activity mapper](activity-map-pipeline.md) to the workspace. Keep recording optional, scoped and reviewable. Allow pause, exclusion, redaction and deletion. Import authorized documents and selected calendar, chat and CRM records with source IDs and timestamps. Keep observed activity separate from inferred workflows. Use local processing to propose steps and handoffs for human review.

**Pass when** a reviewer can reconstruct one case across sources, flag conflicting observations and ask the right employee about missing reasons. An interview-only route still works. Private or excluded material never enters the shared map.

### 6. Agent conversations and task history

Document each connector’s permissions and blind spots. Read-only MCP retrieval alone does not supply conversation history. Use authorized events, hooks or imports for relevant excerpts. Track author, time, task and state across sessions. Distinguish a proposed action, an attempt, a failure and a confirmed result.

**Pass when** a task resumes across sessions without duplicate evidence. Disconnecting stops collection. Reconnecting identifies missing intervals and the system leaves unverified outcomes unknown.

### 7. Daily updates and coverage

Keep the map available continuously. Process changes as events arrive and reconcile sources daily. Flag stale or contradictory guidance, show last successful sync and route unresolved decisions to owners. Show missing roles, unanswered questions, disconnected sources and workflows without owners. Suggest the next useful question or invitation.

**Pass when** changing a rule and disconnecting a source surfaces the conflict, pauses unsupported guidance and propagates the reviewed correction to both assistants. Older versions remain distinguishable and rollback works.

### 8. Prove value and evaluate the local model

Compare the same assistant using a shared document, direct integrations, GBrain alone and AEVN. Use unfamiliar cases where unwritten exceptions matter. Measure accuracy, time to answer, staff interview effort, maintenance work, latency and cost. Test local Qwen against the baseline before considering fine-tuning. Use separately authorized training data only. Keep company facts in customer-controlled storage.

**Pass when** a real team can onboard with or without an outline, correct a rule and reuse it in another assistant without developer help. Demonstrate a repeatable advantage over simpler alternatives. Adopt a fine-tune only if it improves performance on unseen cases.

### 9. Production operations and rollout

Choose the deployment model for the first customers. Implement verified invitations, production identity, tenant isolation, encryption, retention, audit trails, backup restoration and incident handling. Complete recorder signing and distribution. Set per-customer cost and response-time targets, instrument idle and active workloads, and validate billing and support before paid rollout.

**Pass when** the team has tested restore, access removal, data deletion and recovery, measured cost under load, and recorded redacted evidence for all nine [release checks](AEVN_Release_Checklist.md). Run the full discount scenario again on the release candidate.
