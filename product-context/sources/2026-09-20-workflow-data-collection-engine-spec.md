# Diagnostic Layer — Workflow Data Collection Engine
## Codex Context / Technical Product Spec

### Purpose

We are building a diagnostic layer for businesses that can understand how work actually happens inside a company, reconstruct workflows, identify bottlenecks, and later use the Command Center / agent runtime to improve or automate those workflows.

The hardest foundational problem is **data collection**.

We do not want to rely only on founders or employees manually explaining their workflows because:

- people forget steps;
- they describe the official process rather than the real process;
- many workflows contain hidden workarounds;
- people may not know where time is actually being lost;
- cross-department workflows are difficult for one person to explain;
- some bottlenecks only become visible when many instances of the same workflow are compared.

The system therefore needs multiple complementary evidence sources.

The current model has **four data-collection layers**:

1. Screen Understanding
2. Interaction / Task Telemetry
3. System Ground Truth through Integrations
4. Human Clarification and Context

These layers should feed one common event/evidence model.

The goal is not surveillance for its own sake. The goal is to convert messy real-world work into a structured representation of tasks, workflows, outcomes, and unanswered questions.

---

# 1. Core Principle

No single data source is enough.

A screenshot can show what is visible.

Interaction telemetry can show what the user physically did.

Integrations can show what actually happened inside the business system.

Humans can explain why it happened.

So the model is:

SCREEN
+
INTERACTIONS
+
SYSTEM EVENTS
+
HUMAN CONTEXT
=
TRUSTWORTHY WORKFLOW MODEL

Each source contributes a different type of evidence.

---

# 2. Layer 1 — Screen Understanding

## Objective

Understand what employees and founders appear to be doing on their computers without permanently storing continuous screen recordings.

The system observes the screen, interprets the current activity, converts it into structured events, and discards the raw screenshots after processing.

## Basic Architecture

Example loop:

1. Capture screenshot.
2. Run local or secure vision analysis.
3. Extract structured information.
4. Store only the structured event where possible.
5. Delete raw screenshot.
6. Repeat.

Possible sampling rates:

- every 1–2 seconds during high activity;
- every 5–10 seconds during normal activity;
- event-triggered capture when active window changes;
- event-triggered capture after important UI interactions;
- slower sampling when the user is idle.

The sampling strategy should eventually become adaptive instead of fixed.

## What Layer 1 Can Detect

Examples:

- active application;
- visible website;
- approximate task;
- document being edited;
- CRM record being viewed;
- Slack conversation being handled;
- spreadsheet being edited;
- proposal being prepared;
- support ticket being reviewed;
- email being composed;
- file being uploaded;
- information being copied manually between systems;
- repeated navigation patterns.

## Example

A sales employee performs:

Gmail
→ LinkedIn
→ HubSpot
→ Slack
→ HubSpot

Layer 1 may infer:

> Employee is researching a lead, updating the CRM, and discussing the lead internally.

That is useful, but still somewhat fuzzy.

The screen shows **what appears to be happening**, not necessarily every action or final business outcome.

## Important Privacy Principle

The default architecture should avoid permanently storing raw screens.

Prefer:

SCREEN
→ UNDERSTAND
→ STRUCTURED EVENT
→ DELETE RAW IMAGE

Possible exceptions can exist for:

- user-approved debugging;
- short diagnostic samples;
- explicitly approved recordings;
- enterprise compliance/archive mode.

These should be opt-in and permission-controlled.

---

# 3. Layer 2 — Interaction and Task Telemetry

## Objective

Capture the user's interaction breadcrumbs so the system can understand the actual task sequence, not merely infer it from pixels.

Layer 1 sees the screen.

Layer 2 sees the actions.

## Examples of Telemetry

Desktop:

- active-window changes;
- application opened;
- application closed;
- foreground/background changes;
- duration in each application;
- idle periods;
- file opened;
- file saved;
- file downloaded;
- file uploaded;
- copy event;
- paste event;
- button/action invocation where available;
- UI Automation events;
- dialog opened;
- form submission;
- navigation between application views.

Browser:

- browser tab changed;
- URL/domain changed;
- page title;
- tab created;
- tab closed;
- form submission;
- browser download;
- browser upload;
- copy/paste metadata;
- click metadata where safe and useful.

Do **not** build a raw keylogger.

The goal is task reconstruction, not capturing passwords or private text.

## Example

Layer 1 sees:

Gmail → HubSpot → Slack.

Layer 2 adds:

- Gmail active at 10:03;
- copy event;
- switch to HubSpot;
- paste event;
- CRM field changed;
- Save clicked;
- switch to Slack;
- message sent;
- switch back to HubSpot.

The system can now infer something much more specific:

> Task: transfer inbound lead details from email into CRM and notify sales team.

It can calculate:

- duration: 6m 31s;
- number of application switches: 5;
- number of manual transfer actions: 3;
- repeated instances: 137 this month;
- employees performing it: 6.

This is much more useful than simply knowing that HubSpot was open.

## Layer 1 + Layer 2 Together

Layer 1 provides semantic context.

Layer 2 provides action structure.

Example:

Layer 1:
> User is viewing customer email.

Layer 2:
> Copy → switch app → paste → save.

Combined:
> Employee manually transfers customer information from email into CRM.

That becomes a candidate task node.

---

# 4. Layer 3 — System Ground Truth Through Integrations

## Objective

Determine what actually happened inside the business systems.

Screens and interactions show what the human did.

Integrations show the resulting system state and backend events.

This is the ground-truth layer.

## Potential Integrations

Examples:

- HubSpot
- Salesforce
- Slack
- Gmail
- Outlook
- Google Calendar
- Microsoft Calendar
- Stripe
- Zendesk
- Intercom
- Jira
- Linear
- Notion
- Google Drive
- Microsoft 365
- QuickBooks
- Xero
- Shopify
- internal APIs
- databases
- data warehouses
- ERP systems
- custom internal tools

## Examples of System Events

CRM:

- lead created;
- stage changed;
- owner changed;
- property updated;
- opportunity closed;
- opportunity lost;
- task created;
- note added.

Email:

- sent;
- delivered;
- bounced;
- opened if available;
- replied;
- attachment received.

Payments:

- invoice created;
- payment attempted;
- payment failed;
- payment succeeded;
- refund initiated;
- refund completed.

Support:

- ticket opened;
- ticket assigned;
- ticket escalated;
- ticket resolved;
- SLA breached.

Project management:

- task created;
- task reassigned;
- status changed;
- blocked;
- completed.

## Why Layer 3 Matters

Layer 1 and Layer 2 might show:

> Employee completed the refund process.

But Layer 3 may show:

> Refund failed 12 minutes later.

Without Layer 3, the system could diagnose the human workflow incorrectly.

## Example 1 — Refund

Layer 1:

Zendesk → Slack → Stripe.

Layer 2:

- opens ticket;
- copies order ID;
- pastes into Stripe;
- enters refund;
- clicks confirm;
- posts update in Slack.

Layer 3:

- refund requested at 10:05;
- refund status = pending;
- refund completed at 10:12.

Now the system knows:

Human handling time:
2 minutes.

Backend completion time:
7 minutes.

If the employee spends 2 minutes but customers wait 3 hours, the bottleneck is probably not the employee workflow.

## Example 2 — Sales Proposal

Layer 1:

Gmail → HubSpot → Google Docs → Gmail.

Layer 2:

- customer details copied;
- proposal edited;
- PDF exported;
- email composed;
- send clicked.

Layer 3:

- email delivered;
- proposal opened;
- deal stage changed;
- follow-up task created or not created;
- bounce recorded.

The system can discover:

> The sales rep creates proposals quickly, but 20% of proposals are never opened and no follow-up task is created.

That creates a completely different diagnosis.

## Layer 3 Is Not Only for Diagnosis

The same integrations later become the execution layer.

Initially:

Integrations = observe.

Later:

Integrations = act.

For example:

Observe:
HubSpot deal was updated manually.

Later:
Agent updates HubSpot automatically.

---

# 5. Layer 4 — Human Clarification and Context

## Objective

Resolve ambiguity that cannot reliably be inferred from software traces.

This should not mean interviewing everybody constantly.

Questions should be generated only when evidence leaves an important gap.

The system should ask precise questions based on what it already observed.

## Bad Question

> Explain how your finance department works.

Too broad.

## Better Question

> We see that proposals involving discounts above 15% wait an average of 18 hours after the demo. What happens during that period?

Now the employee or founder can answer:

> Sarah manually checks the margin before approving it.

That answer becomes structured evidence.

## Why Humans Are Still Necessary

Software often cannot reveal:

- undocumented rules;
- reasons for exceptions;
- informal approvals;
- why a particular person is involved;
- company policy;
- intent;
- context;
- hidden offline steps;
- private phone calls;
- manual decisions;
- "we have always done it this way";
- workaround spreadsheets;
- unofficial Slack/WhatsApp processes;
- political/organizational constraints.

## Example

Data shows:

Demo
→ 18 hour delay
→ Proposal sent.

System asks:

> What occurs during this delay?

Finance employee:

> Sales requests pricing approval in Slack. I manually calculate margin in a spreadsheet.

Now the workflow becomes:

Demo
→ Discount requested
→ Finance receives request in Slack
→ Margin manually calculated in spreadsheet
→ Finance approval
→ Proposal generated
→ Proposal sent

That hidden spreadsheet step may have been invisible to the CRM.

## Human Input as Evidence

Human responses should not automatically be treated as absolute truth.

They should be stored as:

- source;
- timestamp;
- role/person;
- workflow;
- statement;
- confidence;
- verification status.

Example:

```json
{
  "type": "human_statement",
  "person": "Sarah",
  "role": "Finance Manager",
  "claim": "Discounts over 15% require margin review",
  "workflow": "enterprise_sales",
  "confidence": 0.8,
  "verified": false
}
```

Then integrations and future observations can support or contradict it.

---

# 6. The Four Layers Together

Consider a lead-enrichment workflow.

An employee receives a new inbound lead.

## Layer 1 — Screen

System sees:

Gmail
→ LinkedIn
→ HubSpot
→ Slack.

Inference:

> Employee may be researching and processing a lead.

## Layer 2 — Interaction

System sees:

- reads email;
- copies domain;
- switches to LinkedIn;
- searches company;
- copies employee count;
- opens HubSpot;
- pastes data;
- changes lead status;
- sends Slack message.

Inference becomes:

> Employee manually enriches inbound leads, updates CRM, then alerts sales.

Duration:
8m 17s.

## Layer 3 — Integration

HubSpot confirms:

- lead record updated;
- lead owner assigned;
- stage changed.

Slack confirms:

- sales channel notification sent.

Later CRM events show:

- demo booked;
- deal created.

Now the system knows the task produced a business outcome.

## Layer 4 — Human

System sees that some leads receive much deeper research.

It asks:

> Why do some leads require additional research?

Employee:

> If company size is above 200 employees, we also check funding and tech stack before assigning it.

Now the system knows a hidden decision rule.

Final workflow:

Inbound Lead
→ Check company size
→ IF < 200:
   basic enrichment
→ IF >= 200:
   funding lookup
   tech stack lookup
   deeper research
→ CRM update
→ Owner assignment
→ Slack notification

That is a much more accurate workflow than any individual layer could produce.

---

# 7. Shared Event Model

All four layers should eventually feed a normalized event schema.

Possible structure:

```json
{
  "event_id": "evt_123",
  "timestamp": "2026-09-20T10:05:21Z",
  "actor_id": "employee_17",
  "device_id": "device_4",
  "source_layer": "interaction",
  "source": "desktop_agent",
  "application": "HubSpot",
  "action": "record_updated",
  "object_type": "lead",
  "object_id": "lead_883",
  "workflow_candidate": "lead_enrichment",
  "confidence": 0.91,
  "metadata": {},
  "privacy_class": "business_operational"
}
```

Different layers can create related events.

Example:

Screenshot event:
> HubSpot lead page visible.

Interaction event:
> Copy/paste into Company Size field.

Integration event:
> HubSpot company_size changed from null to 240.

Human event:
> Reps manually research company size for inbound leads.

These can later be linked into one task instance.

---

# 8. Task Instance Model

Raw events should be compressed into tasks.

Example:

```json
{
  "task_instance_id": "task_481",
  "task_type": "manual_lead_enrichment",
  "actor_id": "employee_17",
  "started_at": "10:03:11",
  "ended_at": "10:11:28",
  "duration_seconds": 497,
  "applications": [
    "Gmail",
    "LinkedIn",
    "HubSpot",
    "Slack"
  ],
  "manual_steps": 11,
  "outcome": "lead_qualified",
  "confidence": 0.94
}
```

Hundreds of task instances can then reveal recurring workflows.

---

# 9. Workflow Reconstruction

The system should not immediately try to map the entire company.

It should progressively cluster repeated task sequences.

Example task instances:

A:
Email → LinkedIn → CRM → Slack

B:
Email → LinkedIn → CRM → Slack

C:
Email → LinkedIn → CRM → Slack

D:
Email → CRM → Slack

The engine may infer:

```text
New inbound lead
↓
Research company
↓
Update CRM
↓
Assign owner
↓
Notify sales
```

Then attach branches when enough evidence appears.

Example:

```text
New inbound lead
↓
Company size?
├── <200 → Basic enrichment
└── >=200 → Deep enrichment
↓
Update CRM
↓
Assign owner
↓
Notify sales
```

---

# 10. Evidence and Confidence

The system must distinguish:

KNOWN
LIKELY
UNKNOWN
CONFLICTING

Example:

Known:
HubSpot stage changed at 10:42.

Likely:
Sales rep changed it because of the preceding demo.

Unknown:
Why the rep waited 4 hours.

Conflicting:
Founder says finance approval happens in HubSpot, but observed behavior shows Slack.

Do not force certainty.

Store confidence.

Example:

```json
{
  "claim": "Finance approval causes proposal delay",
  "confidence": 0.63,
  "evidence": [
    "discounted deals wait 18h longer",
    "Slack finance message appears before proposal"
  ],
  "missing_evidence": [
    "confirmation from finance",
    "approval timestamps"
  ]
}
```

This allows the system to ask the right question.

---

# 11. Privacy and Trust Architecture

This product touches extremely sensitive operational data.

Privacy therefore needs to be architectural, not a marketing paragraph.

## Principles

### Local processing where possible

Screen → local vision analysis → structured event.

Avoid uploading raw frames unnecessarily.

### Ephemeral screenshots

Raw screenshots should have short retention by default.

Prefer immediate deletion after extraction.

### Sensitive-field filtering

Detect and remove:

- passwords;
- credit-card numbers;
- personal messages where unnecessary;
- health information where unnecessary;
- private credentials;
- security tokens.

### Employee transparency

Employees should know:

- what is collected;
- why it is collected;
- what is not collected;
- who can view the results;
- how long raw data exists;
- whether raw screen data leaves the machine.

### Role-based access

Managers should not automatically receive raw employee activity feeds.

The product should preferably surface aggregated operational insights:

> "This task consumes 34 hours/week."

rather than:

> "John spent exactly 17 minutes on Gmail at 2:13 PM."

The product should feel like workflow diagnostics, not employee spying.

---

# 12. Desktop Implementation Direction

Initial target:

- Windows
- macOS

Mobile can come later.

## Windows

Potential capabilities:

- foreground-window tracking;
- Windows UI Automation;
- process/app metadata;
- screenshot capture;
- browser extension;
- clipboard event metadata;
- idle detection;
- file-system events where appropriate.

## macOS

Potential capabilities:

- ScreenCaptureKit;
- Accessibility APIs;
- active application/window events;
- browser extension;
- clipboard metadata;
- file events;
- permission-based screen observation.

Both platforms should emit the same normalized internal event schema.

The backend should not care whether an event came from Windows or Mac.

---

# 13. Browser Extension

Even with full-screen observation, browser-specific telemetry is useful.

It can provide:

- domain;
- tab title;
- URL classification;
- tab switch;
- page lifecycle;
- download/upload;
- form submission;
- application identity;
- contextual metadata.

Do not capture full webpage contents by default if the vision layer already provides enough context.

The browser extension should mainly increase reliability and precision.

---

# 14. Adaptive Capture

Do not blindly screenshot every second forever.

Eventually use event-triggered capture.

Example:

Normal:
one screenshot every 8 seconds.

Window switch:
capture immediately.

Large UI change:
capture immediately.

Copy/paste:
capture surrounding context.

Idle:
stop frequent capture.

Known repetitive task:
reduce screenshots and rely more on telemetry.

Unknown task:
increase capture temporarily.

This lowers:

- compute cost;
- bandwidth;
- privacy exposure;
- battery usage;
- storage.

---

# 15. Data Compression

The system should progressively compress information.

RAW SCREEN
↓
SCREEN OBSERVATION
↓
MICRO EVENT
↓
TASK INSTANCE
↓
WORKFLOW STEP
↓
WORKFLOW
↓
AGGREGATED INSIGHT

Example:

Raw:
150 screenshots + 500 interaction events.

Compressed:

> Manual lead enrichment, 8m17s.

Further compressed:

> Sales team performs manual lead enrichment ~137 times/month.

Further:

> 18.9 hours/month spent manually transferring and enriching inbound lead information.

This is the level needed for diagnosis.

---

# 16. What the Collection Engine Should Eventually Answer

For any workflow, it should be capable of answering:

- What triggers this workflow?
- Who participates?
- Which systems are used?
- What are the major steps?
- Which steps are manual?
- Which steps are automated?
- What information is moved between systems?
- Where does copy/paste happen?
- Where are files downloaded and re-uploaded?
- Where do people wait?
- Where do handoffs happen?
- Where do approvals happen?
- Which branches exist?
- Which exceptions exist?
- How long does every step take?
- What is the final business outcome?
- Which steps fail?
- Which work is repeated?
- Which tasks consume the most human time?
- Which questions remain unanswered?

---

# 17. Important Constraint

Do not assume these four layers mean the data problem is "solved."

They form a strong evidence architecture.

Implementation challenges remain:

- privacy;
- permission management;
- event normalization;
- task segmentation;
- noisy observations;
- workflow clustering;
- identity resolution;
- cross-device stitching;
- distinguishing work from unrelated activity;
- data volume;
- inference errors;
- enterprise security.

The important achievement is that we now have a clear model for **where the evidence should come from**.

---

# 18. Suggested V1

Do not build the entire company-observation system at once.

### V1 Scope

Desktop:
- Windows first or Windows + macOS.

Layer 1:
- screenshot capture;
- vision interpretation;
- ephemeral deletion.

Layer 2:
- foreground application;
- active window;
- browser tab metadata;
- app switches;
- copy/paste metadata;
- idle state.

Layer 3:
Start with 3–5 important integrations.

Suggested:
- Gmail/Outlook;
- Slack;
- HubSpot/Salesforce;
- Google Calendar;
- optionally Stripe/Zendesk depending on target customer.

Layer 4:
- AI-generated clarification questions;
- founder/employee answer UI;
- answers stored as evidence.

### V1 Output

The product should be able to say something like:

> We observed a recurring workflow performed by six sales employees:
>
> Gmail → LinkedIn → HubSpot → Slack.
>
> It occurs approximately 137 times per month.
>
> Average human handling time is 6m31s.
>
> Most time is spent manually researching and transferring lead data.
>
> HubSpot confirms the record is updated after each task.
>
> One decision rule is still unclear: why some leads receive additional research.
>
> Ask the sales team?

That is already a compelling diagnostic capability.

---

# 19. Long-Term Loop

The complete system becomes:

OBSERVE SCREEN
↓
CAPTURE INTERACTIONS
↓
CHECK SYSTEM EVENTS
↓
RECONSTRUCT TASK
↓
RECONSTRUCT WORKFLOW
↓
IDENTIFY UNKNOWN
↓
ASK HUMAN
↓
UPDATE WORKFLOW
↓
REPEAT

The workflow model should continuously improve.

---

# 20. Architectural Principle for Codex

Build each collection layer independently.

Do not tightly couple screen capture, integrations, and reasoning.

Recommended logical components:

```text
Desktop Observer
Browser Observer
Integration Ingestor
Human Context Collector
        ↓
Normalized Event Bus
        ↓
Identity + Entity Resolver
        ↓
Task Segmenter
        ↓
Workflow Reconstruction Engine
        ↓
Evidence / Confidence Store
        ↓
Diagnostic Layer
```

Every collection source should emit normalized events.

The diagnostic layer should consume structured events and reconstructed tasks rather than raw screenshots whenever possible.

This lets us:

- swap vision models;
- add new integrations;
- support new operating systems;
- change the agent runtime;
- improve reasoning models;
- add mobile later;

without rebuilding the entire product.

---

# 21. One-Sentence Definition of Each Layer

**Layer 1 — Screen Understanding**
What appears to be happening?

**Layer 2 — Interaction Telemetry**
What did the human actually do?

**Layer 3 — System Ground Truth**
What happened inside the business system as a result?

**Layer 4 — Human Context**
Why did it happen, and what rule/context are we missing?

Together:

> See the work, trace the actions, verify the outcome, understand the reason.

That is the foundation of the workflow data collection engine.
