# AEVN Diagnostic Layer — Working Product Memory

Last updated: 23 October 2026 (main product loop priority; earlier sections retain their historical context)  
Status: Living product context for V1 exploration  
Purpose: Keep product decisions, hypotheses, open questions, and strategy aligned across design and implementation work.

This file synthesizes the current master specification, the Company OS strategy conversation, the workflow data-collection technical spec, and the V1 product architecture. It is product context, not an instruction to automatically build every idea. Explicit user requests remain the authority for implementation work.

## Main-flow priority — 23 October 2026

The user explicitly deferred further recorder/security improvements until later. Current priority is the full product loop: recording → evidence-backed employee activity → individual and connected company maps → updates from new evidence → improvement ideas → approved execution → adoption and outcome measurement → further learning.

- Understand actual work before proposing changes. Ideas can improve ownership, training, policy, physical processes or something else; automation and gap detection are not the whole opportunity space.
- Maps update when new recordings, connected-tool events or attributed employee/founder answers arrive. Do not imply continuous knowledge between observations or require daily recording. Retain source time, report time, uncertainty and revision history.
- Collection, synthesis, analysis, execution and evaluation are distinct responsibilities. Hypotheses are not observations; employee reports do not establish directly recorded completion. Contradictions require reconciliation.
- Command Center may eventually be an execution destination. Mentioning it does not connect diagnostic agents to it or authorize tool access, deployment or sending information there.
- Outcomes include actual use, employee feedback, overrides, failures, costs, benefits and unintended harm. Usage alone does not prove value; screen activity does not establish employee sentiment. Pin each trial and measurement to its evidence, applicable map revision and time period.

Current local implementation: a shared-on-this-Mac map service stores immutable snapshots, attributed questions/answers awaiting reconciliation, and source-linked improvement/trial/feedback/result reports. The existing UI subscribes to updates; history and a review-only JSON handoff are available. This is infrastructure and a manual reporting pilot, not automatic recording ingestion, an AI opportunity analyst, production authentication, a deployment integration or a telemetry pipeline. See `docs/company-map-service.md` for implemented boundaries.

## Workflow-map design requirements — 19 October 2026

Source: explicit user direction following the [workflow-map concept preview](../prototypes/workflow-map/README.md). Initially saved without implementation; the user subsequently authorized implementing these design changes on 19 October 2026.

**Current implementation:** the local prototype now has demo join/sign-in profiles, selectable persistent avatars shared across both map views, person filtering, guided walkthroughs, client and physical-activity steps, attributed evidence/questions, and user-added activities and connections. Real authentication, employee invitations, cross-device persistence and automatic evidence verification are not implemented by this UI pass. See the prototype README and verification receipt for scope and tested behavior.

- **Fun, interactive presentation:** Make exploring the map engaging and expressive while preserving the established sleek, minimal AEVN branding and smooth animations.
- **Visual direction, latest correction:** Follow **Notion + Grok** for a familiar, friendly workspace while retaining black AEVN branding. Remove purple tint, ambient glow, neon styling, gradient-heavy surfaces and the crypto/technical-dashboard look. Use matte black/charcoal, off-white controls, readable everyday typography, simple cards and playful employee avatars. Lindy was an earlier reference. The user subsequently added **Miro** as inspiration for workflow canvases. Smooth, restrained interactions remain welcome.
- **Structure, not just a recolor:** The user rejected the gray dashboard as generic. Use a real workspace sidebar, document-like pages, compact controls and an open map, with step details shown only when needed. Grok informs the simple composer; Miro informs the connected canvas. These are design references, not a requirement to clone their branding or functionality. Local prototype search is not an AI assistant.
- **Card color refinement:** The user wants more color on the map, including yellow and blue. Keep the surrounding black branding; use muted, consistent card colors with a small legend. Preserve explicit evidence labels and pending outlines, so color does not imply completion. These are flexible visual cues, not a closed workflow taxonomy.
- **Font and card hierarchy, latest correction:** Use **Bricolage Grotesque**, matching Command Center’s locally hosted font and weight hierarchy. The user rejected the full pastel-card treatment. Prefer prominent action titles, a clear primary owner, smaller supporting avatars, softer corners and restrained color accents on dark cards. Installed frontend-design and web-design-guidelines skills support the local UI refinement; this is not yet user-approved visual design.
- **Six-color refinement, newest direction:** Use five or six clearly distinct accents like a collaborative board, with more visible color in card surfaces and controls. Keep decorative card, button, input and dialog borders extremely thin (the local prototype uses 0.5 CSS px). Keep Bricolage Grotesque and the dark workspace; preserve visible keyboard focus.
- **Employee identity and avatars:** Employees will join the company workspace, sign up or sign in, and select their own avatar. That avatar represents the same employee consistently throughout the product.
- **Avatars follow participation:** In John's individual workflow, show another employee's avatar wherever that employee is involved in a request, activity, or handoff. Apply the same identity consistently in that employee's own workflow and in connected company workflows; do not restrict a map to its primary employee's avatar.
- **Map the whole process:** Represent what happens, who is involved, handoffs, and client/customer actions as well as employee actions. Include physical and other activity outside digital tools whenever there is supporting evidence. Screen-visible work is only part of the company workflow.
- **Human answers supply missing context:** Questions to employees, founders, clients, or other relevant participants can establish what happens away from the screen. Attach the answer or other supporting source to the relevant step and retain its attribution and confirmation state. A reported physical action must not be presented as directly observed on screen; unknown or conflicting details remain visible until resolved.
- **Keep the representation open:** These are broad mapping requirements, not a closed list of workflow types, departments, physical activities, or evidence sources. The two prototype views illustrate individual and connected perspectives; they do not prescribe the final agent architecture.

The intended scope is a comprehensive, evidence-backed picture of how the business operates, including its human and physical context, before downstream opportunity analysis.

## 1. Product in one sentence

AEVN progressively learns how a company works by following real workflows, finds evidence-backed opportunities to improve them, proves an intervention on live work, and then operates and measures the approved solution.

## 2. The essential product distinction

AEVN is not primarily an agent builder, automation canvas, or Command Center installer.

The customer-facing promise is:

> Connect AEVN to the company. It learns how work actually happens, identifies evidence-backed gaps and workflow opportunities, proposes the right intervention, proves it on real work, and keeps learning from the result.

The workflow is primarily a discovered internal model and product output. Customers do not need to create workflows during onboarding. A founder may optionally request an automation or describe a desired workflow through an **Ask / Build** path, but this is a secondary input into the same diagnostic system.

The system has two connected layers:

1. **Diagnostic layer:** Understands workflows, reconstructs handoffs and rules, detects gaps and bottlenecks, ranks opportunities, and designs interventions.
2. **Execution layer:** Compiles an approved intervention into governed agents, deterministic automation, integrations, approvals, schedules, and measurement through Command Center.

Customers approve business behavior. They should not need to understand Hermes profiles, Paperclip, Gbrain, MCPs, skills, cron jobs, orchestration graphs, or model routing.

## 3. Current north-star loop

```text
OBSERVE → UNDERSTAND → DIAGNOSE → EXECUTE → MEASURE
    ↑                                            ↓
    └────────────── LEARN AND REPEAT ────────────┘

         COMPANY BRAIN IS ALWAYS ON BESIDE THE LOOP
```

The five numbered layers describe the product lifecycle:

1. **Observe:** Collect evidence about what actually happened.
2. **Understand:** Reconstruct tasks, workflows, actors, branches, rules, and outcomes.
3. **Diagnose:** Identify where value is lost and choose an intervention class.
4. **Execute:** Build, validate, approve, and deploy through Command Center.
5. **Measure:** Compare baseline and outcome, then feed the result back into learning.

The Company Brain is persistent company-specific memory used by every layer. It is a side system, not a sixth stage.

The conceptual change is important:

- Earlier framing: build an AI that understands companies.
- Current framing: build an AI that progressively learns a company by following work.

AEVN does not need omniscience during signup. It needs a trustworthy learning loop.

## 4. What has converged

These ideas are consistent across the source material and should be treated as the strongest current direction:

- Let observed evidence reveal recurring tasks, workflows, gaps, and opportunities; do not require the customer to create a workflow first.
- Keep V1 evaluation bounded to a representative team, time window, or workflow category so the inference problem remains measurable without changing the product promise.
- Support founder-requested workflows, automations, uploads, and corrections as optional evidence and intent inputs into the same loop.
- Support voice, text, documents, datasets, and corrections without treating any one input as verified truth.
- Use integrations as evidence and later as execution actuators.
- Combine four complementary evidence sources: screen understanding, interaction telemetry, system ground truth, and human context.
- Convert raw observations into normalized events, task instances, workflows, and aggregated insights instead of exposing a stream of employee activity.
- Use people to supply context, rules, exceptions, and authorization.
- Ask small questions generated from specific evidence gaps.
- Invite employees contextually when their knowledge is required.
- Attach sources, confidence, confirmation state, and recency to inferred claims.
- Process screen data locally where practical, delete raw frames quickly by default, and keep collection transparent and purpose-limited.
- Turn every accepted opportunity into an execution-ready intervention.
- Prove the intervention on a controlled live case before broad deployment.
- Measure actual outcomes and feed them back into the company model.
- Keep Command Center and agent infrastructure behind the product experience.
- Keep the cross-company pattern/ROI library logically separate from the customer-specific Company Brain.
- Price primarily around operational scope and complexity rather than agent count or deliberately weaker intelligence.
- Build the moat around the evolving company model, evidence, outcomes, and reliable deployment—not the underlying open-source runtime.

## 5. V1 problem boundary

The hard unsolved problem is workflow inference:

> How reliably can AEVN reconstruct complex human workflows from noisy events, incomplete integrations, conversations, and imperfect employee explanations?

V1 constrains that problem through a bounded deployment rather than user-authored workflow creation:

1. One design partner and a representative observation cohort.
2. An explicit discovery window with transparent desktop and browser observation.
3. A small set of high-value integrations and optional manual uploads.
4. Permission to ask targeted clarification questions.
5. A narrow set of opportunity patterns the diagnostic engine can recognize reliably.
6. One controlled intervention and before/after measurement.

The engine may discover several recurring tasks and workflows during that window. V1 succeeds when it can rank one meaningful opportunity, explain the evidence, and complete one safe improvement loop.

## 6. Evidence model

The expanded evidence formula is:

```text
Screen understanding shows what appears to be happening.
Interaction telemetry traces what the person did.
Integrations verify what happened inside the business system.
People explain intent, hidden rules, exceptions, and offline work.
Repeated cases verify or challenge every source.
```

Integrations can reveal actors, timestamps, objects, transitions, messages, documents, amounts, and system state. They frequently cannot reveal why an exception occurred, why a person became involved, or which unwritten approval rule the team followed.

Each meaningful claim in the company model should record:

- What AEVN believes.
- The evidence or human statement supporting it.
- Confidence.
- Whether a person confirmed it.
- When it was last observed.
- Which workflow, opportunity, or intervention depends on it.
- Any conflicting evidence.

Live company evidence overrides generic operating knowledge and analogous cases.

### Four-layer collection engine

The new technical spec defines a strong working architecture for where evidence comes from. It remains a design hypothesis until tested with real users and workflows.

1. **Screen understanding:** For V1, capture one screen frame per second into short compressed local video chunks with timestamps and active application/window labels, pausing while idle, locked, or manually paused. Decode those frames in memory, remove unchanged visual states, and run native OCR plus accessibility extraction on the device. Upload compact text/event JSON for model reasoning; do not send routine video or frames to a paid cloud model. Delete raw video after local extraction and the configured review period.
2. **Interaction telemetry:** Record business-relevant breadcrumbs such as foreground app and window changes, duration, idle state, browser-tab metadata, copy/paste metadata, form submission, and file open/save/download/upload events. This is explicitly not a raw keylogger.
3. **System ground truth:** Read provider events that confirm object changes, delivery, payment, resolution, status, failure, and downstream outcome. This prevents AEVN from confusing a completed human action with a successful business result.
4. **Human context:** Ask a precise question only when a material rule, reason, exception, offline step, or organizational constraint remains unresolved. Store the answer as attributed, time-stamped, confidence-rated evidence rather than automatic truth.

The product-level shorthand is:

> See the work, trace the actions, verify the outcome, understand the reason.

The first pilot uses compressed video as the local observation buffer and samples it at a fixed rate only for on-device extraction. Paid cloud inference operates on compressed text and structured events under a hard budget of 50,000 input tokens per employee per three-hour session. The working target is $1–$5 in total model spend for ten employees during one three-hour diagnostic day. Connected-system truth and targeted human clarification remain separate evidence sources for claims the local extraction cannot establish.

### Evidence compression hierarchy

Collection should progressively compress sensitive, high-volume input:

```text
Raw screen and interaction signals
    ↓
Structured observations and micro-events
    ↓
Task instance
    ↓
Workflow step and branch
    ↓
Recurring workflow
    ↓
Aggregated diagnostic insight
```

For example, hundreds of raw observations may become one task instance: “Manual lead enrichment, 8m17s,” and repeated task instances may become: “The sales team spends about 19 hours each month manually researching and transferring inbound lead data.”

### Knowledge states

AEVN should represent claims as **known**, **likely**, **unknown**, or **conflicting**. It should retain supporting evidence, missing evidence, alternative explanations, and confidence. The interface should never manufacture certainty merely to make a workflow map look complete.

## 7. Progressive workflow resolution

A workflow should become more detailed as relevant evidence is added.

Example progression for a sales workflow:

1. **Founder story:** Demo → follow-up → proposal.
2. **CRM:** Actual stages, owners, transitions, amounts, loss reasons, and time between steps.
3. **Calendar:** Exact meeting times and delay before CRM updates.
4. **Email:** Follow-up timing and repeated message patterns.
5. **Call transcripts:** Topics correlated with longer or exceptional paths.
6. **Targeted human answer:** The hidden rule explaining the observed pattern.
7. **Additional system evidence:** Verification of that rule and measurement of its effect.

The product should communicate this as “Here is my current understanding” and make corrections fast.

## 8. Gap-driven question engine

The question engine is a central product mechanic and data-collection system.

It should detect:

- Unexplained time gaps.
- Missing actors.
- Unknown decision or approval rules.
- Undocumented handoffs.
- Events occurring outside connected systems.
- Conflicting descriptions.
- Inconsistent workflow paths.
- Repeated manual work.
- Exceptions with different outcomes.

It should ask questions such as:

- “Deals involving discounts take around 18 hours longer before the proposal is sent. What happens during that period?”
- “Who approves invoices above ₹5 lakh?”
- “I can see the proposal being created Monday and sent Wednesday. What happens between those events?”

It should not ask broad prompts such as “Explain finance” or repeatedly request general company information.

The learning loop is:

```text
Observe → detect gap → ask the right person → ingest answer
→ seek supporting evidence → update graph → observe again
```

## 9. Complete onboarding direction

The default onboarding starts company discovery. It does not ask the customer to design or select a workflow.

### Step 1 — Minimal company context

Collect company name, size, teams, what it sells, who buys, and the outcomes currently under pressure.

### Step 2 — Explain observation and control

Explain what AEVN collects, why it collects it, what remains local, screenshot retention, who can see results, and how employees pause or inspect observation.

### Step 3 — Establish the discovery scope

Choose a representative team, participating employees, systems, and discovery period. This bounds observation without asking the founder to define the workflow AEVN is supposed to discover.

### Step 4 — Install evidence sources

Install the desktop or browser observer, connect relevant tools with read access, and optionally add documents, exports, transcripts, recordings, or historical performance data.

### Step 5 — Calibrate and begin observation

Verify application classification, employee identity, consent state, capture controls, and sensitive-data filtering. Start the discovery window and show visible learning progress.

### Step 6 — Surface the emerging company map

Compress raw evidence into task instances and recurring patterns. Show AEVN's current understanding of people, systems, handoffs, and candidate workflows with confidence and provenance.

### Step 7 — Ask targeted clarification

Ask only the questions needed to resolve a material branch, delay, rule, or hidden step. Route each question to the person most likely to know.

### Step 8 — Present ranked opportunities

For each opportunity, show:

- The problem.
- The evidence.
- The likely cause.
- The proposed intervention.
- What AEVN would handle.
- What remains human.
- Required connections and permissions.
- Confidence and assumptions.
- Expected impact expressed as a range.

### Step 9 — Run a controlled proof

Test with one live case or a narrow slice such as one employee, ten cases, one week, shadow mode, or approval-required mode.

### Step 10 — Deploy and enter operating mode

Show the measured result, let the owner enable standard cases, and continue discovering the next constraint.

### Optional Ask / Build path

A founder may describe a desired workflow, request an automation, or upload context at any time. AEVN treats that input as intent and evidence, checks it against the Company Brain, diagnoses the request, asks for missing rules, and then routes an approved intervention through Execute and Measure. This path does not replace system-discovered opportunities.

## 10. First magic moment

The first diagnostic magic moment is a non-obvious workflow opportunity that the customer recognizes as true because AEVN shows the observed behavior, frequency, impact, supporting evidence, and remaining uncertainty.

The deeper activation event is the first approved intervention producing a measurable result on real work.

## 11. Employee participation

Employees do not need to become users of an agent-building platform. Within the diagnostic system, they function as sources of operational truth, judgment, and authorization.

Use contextual invitations:

> “I need one piece of information from Sarah in Finance to complete the pricing-approval workflow.”

The employee receives one small, role-specific question and connects only a relevant account if authorized.

More employees do not automatically create a better company model. Relevant workflow coverage matters more than headcount participation.

## 12. Expanding discoveries into a company graph

The graph grows from observed recurring work, connected systems, clarification, user-provided context, and measured interventions.

Example:

```text
Lead → Demo → Proposal → Close
               ↓
        Pricing approval
               ↓
       Financial policy
               ↓
       Contract review
               ↓
      Customer onboarding
```

Over time, connected workflows form a living operating model across people, departments, systems, rules, approvals, business objects, and outcomes.

## 13. Integrations have two jobs

### Observation

Read events, timestamps, communication, ownership, state changes, documents, and transactions to understand actual work.

### Execution

Use the same systems to perform the approved intervention: update records, draft or send messages, create events, route approvals, create tasks, and record outcomes.

Every connector should eventually expose a clear capability model for both reads and allowed actions.

## 14. Diagnostic architecture

The product architecture has five lifecycle layers and two side systems:

| Layer | Primary question | Main output |
|---|---|---|
| Observe | What actually happened? | Structured evidence |
| Understand | How does this company operate? | Tasks, workflows, rules, actors, and outcomes |
| Diagnose | Where is value being lost, and what should change? | Ranked opportunities and intervention designs |
| Execute | How will the approved change be built and operated? | Governed deployment through Command Center |
| Measure | Did it work? | Before/after outcomes and new evidence |

The **Company Brain** holds customer-specific organizational truth, workflow versions, policies, evidence, questions, deployments, and results. Every layer reads from it and writes back to it.

The **pattern/ROI library** holds reusable cross-company knowledge: recurring bottleneck patterns, intervention templates, benchmark ranges, known failure modes, and measured outcomes. It can inform diagnosis but cannot silently overwrite customer-specific evidence.

Within Observe and Understand, the working architecture is a narrow orchestrated pipeline rather than one giant company-understanding agent.

The collection and reasoning path is:

```text
Desktop observer ─┐
Browser observer ─┼─→ Normalized event bus
Integration ingest┤          ↓
Human context ────┘   Identity + entity resolver
                              ↓
                       Task segmenter
                              ↓
                 Workflow reconstruction engine
                              ↓
                   Evidence + confidence store
                              ↓
                       Diagnostic layer
```

Each collection layer should be independently replaceable. The diagnostic layer should consume structured events and reconstructed tasks whenever possible, rather than raw screenshots.

### Story collector

Ingests voice, text, documents, and corrections. Extracts actors, steps, tools, conditions, outcomes, and dependencies.

### Integration collector and normalizer

Converts provider-specific data into normalized events. This should primarily be deterministic code.

Minimum event shape:

```text
event ID and timestamp
workspace, actor, and device
source layer and source collector
application or system
action
object type and object ID
workflow candidate
confidence
metadata reference
privacy class and consent scope
```

### Desktop observer

Uses permissioned operating-system capabilities to emit structured screen and interaction events. The initial technical direction supports Windows and macOS through a common internal schema. Candidate inputs include foreground-window changes, app metadata, accessibility or UI Automation events, adaptive screenshots, clipboard metadata, idle state, and appropriate file events.

### Browser observer

Improves web-task precision through domain, classified URL, tab title, tab switches, page lifecycle, form submission, and upload/download events. It should avoid capturing full page contents by default when structured metadata and screen understanding are sufficient.

### Adaptive capture controller

Adaptive capture remains a possible later optimization. V1 uses a fixed full-display capture rate of one frame per second during an active employee-controlled observation session. It stops only for explicit pause, screen lock, or idle state. Evidence is processed asynchronously in fixed chunks, so no real-time reasoning model is required on the device.

### Identity and entity resolver

Connects people, devices, accounts, business objects, and provider records across sources while preserving provenance and uncertainty.

### Task segmenter

Compresses related micro-events into bounded task instances with a task type, actor, timing, applications, manual steps, outcome, and confidence.

### Workflow mapper

Clusters repeated task instances and combines them with explanations and system events into a versioned workflow graph. It adds branches and hidden rules only when evidence supports them.

### Gap detector

Finds contradictions, missing steps, decision rules, unexplained delays, and weak evidence.

### Question engine

Turns important gaps into small questions for the best person or source.

### Case retriever

Finds analogous workflow patterns using shape, objective, tools, constraints, volume, and risk rather than industry labels alone.

### Bottleneck and opportunity analyst

Looks for waiting, chasing, duplicated entry, rework, coordination glue, exceptions, and unnecessary handoffs.

It should rank at least four intervention classes:

- **Automate:** Stable, repetitive work can be performed mostly or fully by software.
- **Augment:** Human judgment remains central while software improves research, drafting, ranking, or throughput.
- **Redesign:** The process or decision policy is the constraint and should change.
- **Inform:** Better visibility, alerts, briefings, or shared state resolves the gap.

### Intervention designer

Chooses between deterministic automation, agentic execution, human augmentation, process redesign, or leaving the step human.

### Risk and permission analyst

Defines allowed actions, approval boundaries, escalation rules, and human-only decisions.

### Deterministic ROI calculator

Code performs the math. Models supply structured assumptions with sources and uncertainty.

### Architecture compiler

Turns an approved intervention into validated Command Center configuration.

### Outcome evaluator

Compares actual performance with baseline and predicted performance, including human corrections and intervention failures.

### Implementation boundary

The backend should receive the same normalized schema regardless of operating system, browser, provider, or future collection method. Screen capture, integrations, and reasoning should not be tightly coupled. This keeps vision models, agent runtimes, connectors, and platform support replaceable.

## 15. Customer-facing product areas after activation

The home experience should answer:

> What is the company doing, what is AEVN learning, what is being improved, and what needs a decision?

Three useful conceptual areas are:

### Diagnose

- Company map.
- Workflows.
- Bottlenecks and discoveries.
- Evidence and confidence.
- Unresolved questions.
- Opportunities and expected impact.

### Operate

- Active workflows.
- Current runs and outcomes.
- Failures and exceptions.
- Approvals.
- Capacity recovered and turnaround changes.
- Model and tool cost.
- Explainability for why an action occurred or paused.

### Team

- People and departments.
- Workflow ownership.
- Permissions.
- Pending questions.
- Requested knowledge or connections.
- Agent access presented in business language.

Additional first-class surfaces are:

- **Home:** Executive view of new findings, active improvements, results, and decisions needed.
- **Company Map:** People, systems, recurring tasks, workflows, rules, dependencies, and confidence.
- **Opportunities:** Ranked gaps with evidence, impact, uncertainty, and proposed intervention class.
- **Results:** Before/after metrics, adoption, failures, exception rate, and verified value.
- **Ask / Build:** Optional founder-directed requests, workflow descriptions, automation goals, and uploads.

Advanced users may drill into Command Center tasks, grants, profiles, skills, sessions, logs, and health. This remains secondary.

## 16. Permissions model

Working roles:

### Employee

- View relevant workflows.
- Ask why something happened.
- Provide information and corrections.
- Suggest changes.

### Workflow owner

- Approve bounded workflow changes.
- Adjust permitted operational rules.
- Review exceptions and outcomes.

### Admin or founder

- Change organizational policy.
- Change permissions.
- Approve major workflow deployments.
- Approve new integrations and sensitive scopes.

Agents may recommend policy changes but should not silently rewrite company rules.

### Observation safeguards

Privacy and trust are architectural requirements because collection can expose sensitive operational data.

- Explain what is collected, why it is collected, what is excluded, who can view it, how long raw data exists, and whether it leaves the device.
- Prefer local processing and structured-event upload over raw-screen upload.
- Make raw screenshots ephemeral by default and require explicit opt-in for longer retention or debugging access.
- Detect and filter credentials, tokens, passwords, payment data, unnecessary personal messages, and unnecessary health information.
- Apply role-based access so managers receive workflow-level insights rather than a raw employee activity feed.
- Attach a privacy class, source, retention rule, and consent scope to collected evidence.
- Give employees a clear way to inspect the collection policy and challenge or correct inferred conclusions.

The intended output is “This task consumes 34 hours per week,” rather than a minute-by-minute surveillance record about an individual.

## 17. Relationship to Command Center

Command Center is the governed execution and control plane below the intelligence layer.

The diagnostic product effectively programs Command Center on behalf of the customer by generating:

- Agent or operator profiles.
- Skills and knowledge inputs.
- Tool access and integration grants.
- Triggers and schedules.
- Approval and escalation rules.
- Budgets and limits.
- Evaluation criteria.
- Observability and audit records.

The customer sees “Customer Refund Workflow,” not internal agent identifiers or skill versions.

## 18. Open-source boundary

Open-source components may power the runtime, orchestration, memory, or work-management layers. They should remain replaceable infrastructure.

The durable proprietary layer should include:

- Company data model and graph.
- Workflow representation.
- Evidence and confidence system.
- Gap detection and question generation.
- Case and outcome intelligence.
- Opportunity prioritization.
- Intervention and deployment logic.
- Evaluation history.
- Accumulated knowledge of how each organization operates.

If an underlying runtime changes, AEVN should be able to replace it without losing the product's core value.

## 19. Moat hypothesis

The moat is the continuously evolving, evidence-backed model of how a company operates and how interventions perform.

Over time AEVN may know:

- What work exists and who performs it.
- Which tools and information participate.
- What rules and permissions govern it.
- Which workflows depend on each other.
- Where delays, errors, and exceptions occur.
- Where AI is safe and where humans are required.
- Which interventions worked or failed.
- What each improvement actually changed.

Execution creates more structured outcome data, which improves future diagnosis. This is the core flywheel.

## 20. Agency strategy

The agency should sell an operational outcome rather than Command Center installation or training.

Working offer:

> We identify one expensive operational bottleneck, redesign it with AI, deploy the new workflow, and measure the result.

Possible delivery format: **AI Operations Sprint**

1. Interview the founder and relevant team.
2. Map one workflow.
3. Inspect relevant systems.
4. Identify the bottleneck.
5. Estimate impact and uncertainty.
6. Design the intervention.
7. Build and deploy it.
8. Measure before and after.

The agency is the manual version of the product being automated. Each engagement supplies research data about diagnostic questions, missing evidence, connector priorities, repeated workflows, failure modes, human judgment, and willingness to pay.

Expected transition:

| Phase | Human diagnosis | Software | Delivery model |
|---|---:|---:|---|
| 1 | 80% | 20% | Service-led; product is internal tooling |
| 2 | 50% | 50% | Product-assisted engagements |
| 3 | 10% | 90% | SMB self-serve; humans handle exceptions |
| 4 | Variable | Dominant | Enterprise services and transformation |

Product cannibalization of basic implementation work is intentional if it creates a larger software business.

## 21. Pricing and packaging

### Strong pricing principles

- Do not charge per agent.
- Do not make a percentage of claimed savings the default model.
- Preserve the same evidence, workflow model, and product capabilities across plans; let customers explicitly choose how much model reasoning to spend on a diagnostic run.
- Price for operational scope, complexity, usage, governance, and support.

Useful scaling variables:

- Active workflows.
- Participating employees.
- Departments covered.
- Integrations and data volume.
- Execution and model/tool usage.
- Permission complexity.
- Security and deployment requirements.
- Support and service level.

### Working diagnostic-layer price

The launch hypothesis is **$69 per company per month for up to ten actively observed employees**, rather than a per-employee diagnostic fee. The base subscription pays for the observer, local extraction, evidence timeline, workflow graph, dashboard, and a normal reasoning allowance. Execution, automations, tool calls, and deployed workflows remain a separate product layer.

The customer chooses the reasoning depth for each diagnostic run:

| Customer-facing mode | Current internal model class | Price |
|---|---|---:|
| Standard analysis | Efficient, high-volume model | Included allowance; then $1/run |
| Deep analysis | Balanced/flagship reasoning model | $5/run |
| Expert analysis | Strongest available reasoning model | $15/run |

Model names should appear in advanced settings and usage records, but the commercial product sells analysis depth because providers, model names, prices, and relative quality will change. A customer can run Standard analysis continuously, then spend more only when a particular workflow, contradiction, or high-value opportunity deserves deeper reasoning.

Initial allowance hypothesis: up to ten employees, up to 60 observation hours per employee per month, and four scheduled Standard company-diagnostic runs. Additional observed employees may begin at $5 per employee per month. Exact limits must follow measured endpoint, storage, and support costs.

The internal cost target for a compressed ten-employee company diagnostic is below $0.10 for the efficient mode, approximately $1–$2 for the deeper mode, and approximately $3–$5 for the strongest mode. Paid prices include margin for retries, provider-price changes, and infrastructure. Enforce a token budget on every run and show the customer the price before starting a paid re-analysis.

A future bring-your-own-model-key option may charge only the platform subscription while the customer pays its model provider directly. Do not add this operational complexity to the first pilot.

These prices remain testable hypotheses. The permanent price should be adjusted using measured willingness to pay, observation hours, model cost, support burden, and the economic value of discovered opportunities.

Enterprise pays for organizational deployment complexity: SSO/SAML, SCIM, audit, compliance, data residency, dedicated environments, private networking, legacy integrations, SLAs, migration, support, and change management.

## 22. V1 build priority

The smallest convincing product remains one complete vertical slice:

1. Select one design partner, representative team, and discovery window.
2. Deploy a permissioned observer with short-lived local compressed-video chunks, pause/status controls, on-device extraction, and text/event JSON output.
3. Connect one or two relevant systems in read mode and support manual uploads.
4. Normalize screen, interaction, integration, upload, and human evidence into one event model.
5. Segment related events into task instances and discover recurring task clusters.
6. Reconstruct and version candidate workflows without requiring the founder to define them first.
7. Generate a targeted question when confidence is insufficient.
8. Diagnose a narrow set of gap patterns and produce one evidence-backed opportunity with measured frequency and handling time.
9. Store company-specific knowledge in the Company Brain while keeping external patterns separate.
10. Compile one approved intervention into Command Center.
11. Run one governed live proof.
12. Record baseline, actual result, human intervention, failures, and corrections.
13. Feed the measured result back into the Company Brain and begin the next diagnostic loop.

Suggested early integrations are email, Slack, CRM, and calendar, with Stripe or Zendesk selected when discovered work needs payment or support ground truth. V1 only needs one or two integrations that materially corroborate the observation cohort.

A compelling V1 diagnostic output should identify a recurring workflow, participating roles, applications, monthly frequency, average human handling time, verified system outcome, and the highest-value unresolved question.

The V1 Company Brain only needs people, tools, evidence, task instances, candidate workflow versions, questions, opportunities, interventions, and measured outcomes for the initial cohort. It does not need an exhaustive company ontology.

## 23. Evaluation metrics

- Time to first credible workflow map.
- Time to first real proof run.
- Number and quality of clarification questions.
- Human correction rate.
- “You misunderstood us” rate.
- Opportunity acceptance rate.
- Deployment success rate.
- Human intervention rate during operation.
- Measured capacity, turnaround, error, or throughput change.
- Predicted impact versus actual result.
- Engineering and support hours per customer.
- Reusable configuration versus customer-specific code.
- Evidence coverage and confidence calibration.
- Task segmentation precision and recall against human-reviewed sessions.
- Workflow-cluster stability across repeated cases.
- Percentage of claims corroborated by more than one evidence layer.
- Raw-screen upload rate, screenshot retention time, and sensitive-field filtering failures.
- Observation CPU, battery, bandwidth, and storage cost.

## 24. Current open decisions

### Initial market and workflow

- Which first vertical or workflow repeats often enough to evaluate diagnosis quickly?
- Which observation cohort produces enough repeated work for AEVN to discover workflows and opportunities quickly?
- Which design-partner cohort creates comparable learning?

### Connector scope

- Which three to five connectors reconstruct the chosen workflow best?
- How much raw communication content is necessary versus structured signals?
- Which read and write scopes are appropriate during proof runs?

### Observation client

- Should the first release support Windows only, or Windows and macOS together?
- Which operating-system and browser permissions are acceptable to early design partners?
- Which events are useful enough to justify collection, and which should be excluded?
- What adaptive-capture policy offers enough evidence without excess compute or privacy exposure?
- Which processing must remain on-device, and which structured data may leave the device?

### Workflow inference

- How should events be assigned to workflow instances when IDs do not match across tools?
- How should the task segmenter distinguish one task from overlapping or unrelated activity?
- How should identity and business objects be resolved across devices and provider accounts?
- What evidence is sufficient to infer a hidden step or rule?
- How should AEVN represent competing explanations?
- What confidence threshold permits an opportunity or proof run?

### Human participation and consent

- What employee consent model applies to messages and account connections?
- What employee notice, review, pause, and dispute controls are required for screen and interaction observation?
- How should personal and business communication be separated?
- How should corrections, disputes, and conflicting employee explanations be resolved?

### Outcome measurement

- What baseline window is sufficient?
- How should capacity recovery be separated from direct cash savings?
- When does a workflow have enough runs to expand beyond approval-required mode?

### Business model

- Which entry price and included usage fit the initial buyer?
- Where is the boundary between self-serve software and an Operations Sprint?
- Which parts of Command Center are open source, hosted, or proprietary?

## 25. Risks and current design responses

| Risk | Current response |
|---|---|
| Integrations do not reveal the actual workflow | Combine screen and interaction observation with system events, uploads, corrections, and targeted questions |
| Founder explanation is aspirational or incomplete | Compare it with repeated observed cases and employee knowledge |
| Product drifts into a workflow builder | Keep automatic discovery as the default; treat Ask / Build as an optional intent path into the same evidence and diagnostic loop |
| Workflow inference becomes overconfident | Store evidence and confidence; expose uncertainty; require verification at dependency points |
| Onboarding becomes consulting | Use a bounded observation cohort, transparent setup, automatic discovery, and targeted clarification |
| Recommendations become generic AI advice | Require evidence, a bounded intervention, permissions, and an evaluation plan |
| Employees experience the product as surveillance | Use explicit scope, consent, data minimization, provenance, and role-specific invitations |
| Raw screen capture exposes sensitive information | Prefer local extraction, ephemeral frames, sensitive-field filtering, adaptive capture, and explicit exceptions |
| High-volume telemetry overwhelms reasoning and storage | Compress observations into events and task instances before workflow analysis |
| Screen and interaction signals describe activity but miss the result | Verify completion, failure, and downstream outcome through system integrations |
| Task segmentation merges unrelated work or splits one workflow | Preserve source events and confidence; review against labeled sessions before scaling |
| Cross-tool identity and object matching creates false links | Use a dedicated resolver, provenance, and conflict states rather than silent merges |
| Runtime infrastructure becomes the product | Keep open-source components replaceable and own the diagnostic/evidence/outcome layer |
| Model and tool usage harms margins | Meter usage, route models, enforce budgets, and align plans with execution volume |
| Agency and SaaS compete | Use agency delivery as product R&D and move repeatable work into software |
| ROI claims lose trust | Show observed outcomes separately from assumptions and predicted ranges |

## 26. Language guide

Prefer customer language such as:

- Workflow.
- Opportunity.
- Evidence.
- Approval.
- Proof run.
- What AEVN handled.
- What needs your decision.
- Connect Calendar so AEVN can schedule approved interviews.

Avoid exposing infrastructure language unless an advanced user requests it:

- Agent profile.
- Skill package.
- MCP server.
- Cron job.
- Hermes session.
- Orchestration graph.

Working positioning:

> AEVN learns how your company actually works, discovers evidence-backed workflow opportunities, deploys the right improvements, and proves their impact.

Working service positioning:

> We diagnose one expensive workflow, rebuild it with AI, and prove the result.

## 27. Source register

1. `AEVN_Diagnostic_Product_Master_Spec.docx`  
   Original location: `/Users/aadityashukla/Downloads/AEVN_Diagnostic_Product_Master_Spec.docx`  
   Role: Earlier comprehensive master specification covering product thesis, onboarding, architecture, pricing, data model, MVP, and risks.

2. `sources/2026-09-19-company-os-strategy-conversation.txt`  
   Role: Later strategy conversation emphasizing one-workflow onboarding, progressive workflow resolution, the gap-driven question engine, employees as operational sensors, agency-as-R&D, and complexity-based pricing.

3. `sources/2026-09-20-workflow-data-collection-engine-spec.md`  
   Original location: `/Users/aadityashukla/Desktop/Diagnostic Layer/diagnostic_layer_workflow_data_collection_codex_context.md`  
   Role: Technical product context defining the four-layer evidence engine, normalized event and task-instance models, adaptive capture, privacy architecture, workflow reconstruction pipeline, and a suggested V1 collection scope.

4. `sources/2026-09-21-diagnostic-layer-v1-product-architecture.docx`  
   Original location: `/Users/aadityashukla/Desktop/Diagnostic Layer/Diagnostic_Layer_V1_Product_Architecture.docx`  
   Role: Consolidated V1 architecture defining Observe, Understand, Diagnose, Execute, and Measure; the always-on Company Brain; the separate pattern/ROI library; user-directed inputs; Command Center execution; and outcome measurement. Its default “pick one workflow” onboarding is superseded by the user's explicit direction that AEVN should discover workflows and opportunities automatically.

## 28. Update discipline

When new product context arrives:

1. Preserve the raw source in `product-context/sources/` with a date and descriptive name.
2. Update this memory instead of creating disconnected summaries.
3. Record whether an idea is converged, a working hypothesis, a competing hypothesis, or an open question.
4. Keep pricing and technical choices explicitly provisional until validated.
5. Preserve contradictions rather than silently choosing a side.
6. Update the source register.

## 29. Layer 1 recorder distribution decision — 2026-09-24

Status: converged for macOS V1.

- Employees authenticate in the main AEVN product. The recorder is a linked desktop component, not a separate account surface.
- The customer-facing binary is named **AEVN Recorder** with the stable bundle identifier `io.aevn.recorder`. The earlier AEVN Diagnostic and AEVN Observer application identities are retired.
- The main product provides a DMG download and a three-step setup: download, allow Screen Recording once, then start automatically.
- Screen Recording is the only macOS permission requested by V1. Accessibility, microphone, keyboard, and clipboard access are excluded.
- AEVN can initiate Apple’s permission request from its own button and begin recording when access becomes available. It cannot silently enable macOS privacy controls. If the person previously declined the system prompt, macOS requires a visit to Privacy & Security.
- The recorder is a universal Apple Silicon and Intel app, shows a persistent recording indicator, records only user-started sessions, processes evidence locally, and exposes the latest evidence folder.
- Public distribution requires a stable Developer ID signature and Apple notarization. Local builds remain ad-hoc signed until those credentials are supplied.
