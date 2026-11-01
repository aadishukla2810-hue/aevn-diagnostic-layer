# AEVN V1 — Scale, Screen Evidence, and Agent Stack

Date: 23 September 2026  
Status: Working technical recommendation; validate with prototype measurements before treating limits as fixed.

## Decision summary

AEVN can support thousands of participating employees if the desktop observer acts as an edge sensor. **The V1 capture format is short, compressed screen-video chunks stored locally at one captured frame per second; no paid cloud model receives video or images.** The device decodes those frames in memory without saving them as separate image files, removes unchanged visual states, runs native OCR and accessibility extraction, attaches timestamps and active application/window labels, and converts the session into compact task-episode JSON. GPT-5.6 Sol receives only that compressed text through the Batch API. Raw video chunks stay in a short encrypted local buffer and are deleted after extraction and the configured review period.

The product should be a modular monolith during V1. The five product layers remain clear module boundaries, while shared schemas and one durable job system connect them. Split them into independent services only when measured load or team ownership requires it.

## Post-V1 optimization candidate — semantic evidence before pixels

Do not make the first workflow-inference pilot depend on this architecture. Test it only after the fixed-rate screenshot baseline produces a labeled dataset and reveals which frames were useful or redundant.

The observer should prefer the strongest available evidence in this order:

1. **Connected-system truth:** API events, webhooks, audit logs, and object-state changes from systems such as CRM, support, finance, email, and project tools.
2. **Semantic interface events:** foreground app, window and browser-tab changes; accessibility/UI Automation tree changes; clicked control identity; form submission; file open/save/upload/download; and copy/paste metadata without recording clipboard contents by default.
3. **Selective screen evidence:** representative before/after frames around meaningful state changes, app transitions, or unexplained activity. OCR or a UI parser may convert visible text and controls into structured data locally.
4. **Short rolling video fallback:** an encrypted local circular buffer, retained only when a trigger needs surrounding visual context and deleted otherwise.
5. **Human clarification:** one precise question when evidence cannot establish a rule, reason, offline step, or exception.

This later design does not eliminate screen capture. It makes pixels supporting evidence instead of the entire sensing system. It may reduce upload volume and vision-model calls, improve privacy, and produce more reliable workflow claims, but it requires substantially more cross-platform instrumentation and coverage testing than the V1 baseline.

### Candidate model cascade

- Use deterministic code first for timestamps, app/window identity, UI-tree diffs, perceptual hashing, image change detection, and schema validation.
- Use local OCR and a UI parser for visible text and controls when native accessibility data is incomplete.
- Use a low-cost multimodal model for high-volume structured classification of selected frames and short event windows.
- Use a stronger reasoning model only to segment event windows into task instances, compare repeated instances, reconstruct branches, and identify missing evidence.
- Escalate the small set of conflicting or high-impact cases to the strongest model and, when necessary, a person.

Model outputs must cite evidence IDs and express uncertainty. Models may propose a task or workflow interpretation; connected-system events and attributed human answers determine whether the claimed action and business outcome actually occurred.

## Why continuous upload fails

Illustrative eight-hour workday estimates:

| Collection method | Per employee/day | 1,000 employees/day |
|---|---:|---:|
| 1080p video at 2 Mbps | 7.2 GB | 7.2 TB |
| 200 KB screenshot every five seconds | 1.15 GB | 1.15 TB |
| 100 selected 100 KB frames + 2,000 1 KB events | about 12 MB | about 12 GB |

These are planning examples rather than production measurements. The architectural conclusion is stable: select and compress evidence on the device before upload.

## Hard V1 inference budget

Target paid-model cost for a three-hour diagnostic day across ten employees: **$1–$5 total**.

- Budget at most 50,000 cloud input tokens per employee per three-hour session after local compression.
- Ten employees therefore produce at most 500,000 input tokens for the daily diagnostic pass.
- At GPT-5.6 Sol Batch pricing of $2 per million input tokens and $10 per million output tokens, 500,000 input tokens plus 20,000 output tokens costs about $1.20.
- A deliberately heavy payload of two million input tokens plus 50,000 output tokens costs about $4.50.
- Enforce the budget in code. If the structured evidence exceeds it, aggregate repeated events and preserve evidence references instead of sending more raw material.

This budget excludes ordinary storage, queueing, observability, and endpoint compute, which must be measured separately. It does prohibit image-token spending during the default diagnostic pass.

## Device architecture

```text
Local compressed screen-video chunks + metadata
                         ↓
 Decode at one frame/second; policy, filters, deduplication
                         ↓
   Native OCR + accessibility/UI Automation extraction
                         ↓
        Deterministic event and episode segmentation
                         ↓
       Compact structured observations and task episodes
                         ↓
       Batched text/JSON upload; no default image upload
                         ↓
             GPT-5.6 Sol workflow inference
```

The capture API's frame queue and AEVN's evidence buffer are separate concepts. The OS frame queue exists only to receive screen frames. AEVN extracts text and semantic interface evidence locally, packages compact JSON into retryable batches, and keeps raw pixels out of the default cloud inference path.

Video is the V1 local capture and buffer format because inter-frame compression is substantially more storage-efficient than thousands of separately encoded screenshots. Capture and local extraction both use one frame per second; decoded frames are not persisted as individual files. Neither video nor frames are uploaded for routine model interpretation; the durable cloud representation is structured JSON with evidence hashes and timestamps.

Recommended V1 defaults to test:

- Record the selected full display or displays at one frame per second into short hardware-encoded video chunks. Decode those frames for local extraction.
- Use the same rate for every active session; no real-time model or adaptive capture policy is required.
- Package raw local evidence into encrypted 60-second chunks and extract it asynchronously on the device.
- Record active application, active window, display, idle/locked state, and timestamps deterministically alongside every chunk.
- Stop capture while the device is idle, locked, or the user pauses observation; this is an operating-system state check rather than AI reasoning.
- Keep an encrypted disk queue for offline upload with a strict maximum size.
- Upload only structured text/events in compressed batches every 15–60 seconds.
- Delete local raw chunks after structured extraction and the configured short review period.
- Exclude password managers, authentication windows, private applications, and configured domains before capture.
- Give the employee a persistent status indicator, pause control, and view of the active policy.

Two frames per second doubles frame volume and model input cost. Adopt it only if labeled V1 sessions demonstrate that one frame per second misses a material percentage of workflow steps.

## Three-hour workload model

Three hours contains 10,800 seconds. At the fixed V1 sampling rate, that becomes 10,800 captured frames. A conventional 30 FPS recording contains 324,000 frames, although the diagnostic pipeline would still need to sample or extract a much smaller set for vision analysis.

Approximate storage before inter-frame video compression:

| Average encoded frame | Three-hour total at 1 FPS |
|---:|---:|
| 50 KB | 0.54 GB |
| 100 KB | 1.08 GB |
| 200 KB | 2.16 GB |
| 500 KB | 5.4 GB |
| 1 MB | 10.8 GB |

Approximate fixed-bitrate video equivalents for three hours:

| Encoded bitrate | Three-hour total |
|---:|---:|
| 0.25 Mbps | 0.34 GB |
| 0.5 Mbps | 0.68 GB |
| 1 Mbps | 1.35 GB |
| 2 Mbps | 2.7 GB |
| 4 Mbps | 5.4 GB |

Actual size depends on resolution, codec, text sharpness, display count, motion, and application content. Static office screens compress much better than video or animated content.

The paid model should not receive the 10,800 frames. V1 uses local extraction followed by text-only cloud inference:

1. Capture at one frame per second and package 60-second chunks.
2. Apply deterministic perceptual hashing or image-difference grouping after capture to collapse visually unchanged frames. This is local batch preprocessing, not real-time reasoning.
3. Run native OCR and accessibility/UI Automation extraction on the remaining states.
4. Record text differences, control changes, app/window transitions, time, and permitted interaction metadata as normalized events.
5. Segment events deterministically into task episodes using app changes, idle boundaries, repeated objects, and time gaps.
6. Send the compact episode JSON to GPT-5.6 Sol through Batch within the enforced token budget.
7. Reconstruct recurring tasks and workflow candidates from task episodes, then diagnose gaps and opportunities from those structured tasks.

The reduction rate must be measured. A stable office session may collapse heavily, while design, video, scrolling, or rapidly changing work may preserve many more frames.

For macOS V1, use Swift with ScreenCaptureKit and Accessibility APIs. ScreenCaptureKit supports filtered capture of selected displays, applications, or windows and single-frame screenshots. For Windows, use C#/.NET with Windows.Graphics.Capture and UI Automation. Share the event contracts, policy format, upload protocol, and local queue behavior across platforms; keep capture implementations native.

Tauri can host a shared React settings interface later, but the capture engines should remain native modules because permissions, accessibility metadata, screen APIs, signing, and enterprise deployment differ by operating system.

Linux can use the XDG Desktop Portal ScreenCast interface and PipeWire on modern Wayland desktops, but permission persistence and accessibility coverage vary by desktop environment. ChromeOS should initially use browser-extension and integration evidence. Mobile devices require a separate product and permission model. The shared event contract should support partial capabilities so missing capture features on one platform do not block the rest of the diagnostic system.

## Why video alone is incomplete

The structured timeline cannot truthfully promise to contain every detail from a recording. Video can miss or misread small text, hidden state, off-screen work, quick transitions, backend failures, copy/paste semantics, and the reason a person made a decision. The evidence engine therefore combines:

- selected video frames for visible state;
- app, window, accessibility, browser, and interaction events for actions;
- integrations for backend result and outcome;
- targeted human clarification for intent, policy, exceptions, and offline work.

JSON is the canonical machine representation because it can be validated, queried, versioned, and linked to evidence. Markdown summaries should be generated from the JSON for people to read.

## Enrolling every employee

1. The company creates an AEVN tenant.
2. An admin defines the participating cohort and observation policy.
3. Employees receive an installer, or IT deploys it through MDM/Intune.
4. Each installation exchanges a short-lived enrollment token for a device identity and key.
5. The device downloads its signed policy: allowed apps, exclusions, capture rules, retention, and region.
6. The observer sends heartbeats, health metrics, and evidence batches tagged with tenant, employee, device, policy version, and consent state.
7. Remote configuration changes are signed, versioned, auditable, and reversible.
8. Auto-update delivers signed observer releases without reinstalling every endpoint manually.

## Cloud data plane

```text
Desktop observers
       ↓ batched HTTPS with idempotency keys
Ingestion gateway
       ├──→ Object storage with short TTL for selected frames
       └──→ Durable event stream / queue
                     ↓
              Normalization workers
                     ↓
      Postgres evidence and Company Brain records
                     ↓
       Segmentation and diagnostic job workflows
                     ↓
         Questions, claims, and opportunities
```

Required behaviors:

- Device-side offline queue and exponential backoff.
- Idempotent batch IDs so retries do not duplicate events.
- Per-tenant encryption and authorization boundaries.
- Object-store lifecycle deletion as a backstop for temporary frames.
- Partition processing by tenant and device to preserve useful ordering.
- Backpressure: the server can lower sampling or stop frame upload remotely while structured telemetry continues.
- Separate collection health from employee productivity; device telemetry must not become a performance score.

At the first 1,000 employees, selected structured evidence is manageable with batched HTTPS, a managed queue, object storage, and horizontally scaled workers. A stream such as Kinesis becomes useful when measured event throughput, replay requirements, or multiple independent consumers justify it.

## Recommended V1 stack

| Area | Recommendation |
|---|---|
| macOS observer | Swift, ScreenCaptureKit, Accessibility APIs, encrypted SQLite/file ring buffer |
| Windows observer | C#/.NET, Windows.Graphics.Capture, UI Automation; build after the Mac collection contract is stable |
| Web product | Next.js + React + TypeScript |
| API | TypeScript service with Fastify or equivalent typed HTTP framework |
| Contracts | Zod schemas generated/shared across API, workers, and agent outputs |
| Primary database | PostgreSQL with tenant IDs and row-level access policies |
| Temporary frames/uploads | S3-compatible object storage with encryption and lifecycle expiry |
| Async jobs | SQS for initial ingestion jobs; Temporal for long-running diagnostic, approval, proof-run, and measurement processes |
| Vector retrieval | pgvector only where semantic retrieval is useful; relational evidence links remain authoritative |
| Agent runtime | OpenAI Agents SDK for bounded reasoning specialists, structured outputs, guardrails, and tracing |
| Observability | OpenTelemetry plus infrastructure metrics; model traces must exclude or redact sensitive evidence |

The current Vite prototype can remain the design reference, but its single `server.mjs` process should not become the production ingestion and diagnostic backend.

## Where agents belong

Agents do not capture screens, buffer files, calculate durations, enforce retention, perform tenant authorization, or move raw events through the system. Deterministic services own those responsibilities.

Begin with four bounded reasoning specialists:

1. **Observation Interpreter** — Converts a selected frame and nearby metadata into a typed observation. It cannot retain images or make workflow-level conclusions.
2. **Workflow Reconstruction Agent** — Reviews task instances and proposes workflow candidates, branches, triggers, outcomes, and confidence with evidence IDs.
3. **Clarification Agent** — Finds the highest-value unresolved claim and drafts one targeted question for the right role.
4. **Diagnostic Agent** — Ranks gaps and produces typed opportunity candidates across automate, augment, redesign, and inform.

Add an **Opportunity Verifier** before customer display. It checks that evidence references exist, deterministic metrics match stored data, uncertainty is exposed, and the recommendation does not exceed the available evidence.

Use a deterministic coordinator or Temporal workflow to decide when each specialist runs. Avoid a free-roaming swarm. The OpenAI documentation recommends starting with one focused agent and adding specialists when ownership, instructions, tools, or approval policies differ.

All agent outputs should use strict schemas. Store the output, model/prompt version, evidence IDs, token usage, latency, and evaluation result. Company Brain records should contain accepted claims and provenance, not unfiltered chain-of-thought or entire conversation histories.

## Build sequence

1. Freeze event, batch, device-policy, observation, claim, task-instance, and opportunity schemas.
2. Build a macOS observer with full-display capture at one frame per second, encrypted 60-second chunks, application/window metadata, and visible controls; verify it can run for a workday with bounded memory, disk, CPU, and battery use.
3. Build enrollment, policy delivery, batched upload, offline retry, and server backpressure.
4. Process selected frames into structured observations and delete them.
5. Segment observations into task instances using deterministic rules first.
6. Add the reconstruction, clarification, diagnostic, and verification specialists.
7. Test with 5 devices, then 25, 100, 500, and 1,000. Measure bytes/device/day, CPU, memory, battery, upload failures, frame retention, task accuracy, and opportunity quality at each gate.
8. Add Windows after the shared collection contract survives real Mac deployments.

## Primary references

- [Apple ScreenCaptureKit](https://developer.apple.com/documentation/screencapturekit)
- [Apple single-frame screenshot manager](https://developer.apple.com/documentation/screencapturekit/scscreenshotmanager)
- [Microsoft Windows.Graphics.Capture guidance](https://learn.microsoft.com/en-us/windows/uwp/audio-video-camera/screen-capture)
- [AWS S3 lifecycle management](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html)
- [AWS Kinesis scaling and parallel processing](https://docs.aws.amazon.com/streams/latest/dev/kinesis-record-processor-scaling.html)
- [Temporal workflow execution](https://docs.temporal.io/workflow-execution)
- [OpenAI Agents SDK](https://developers.openai.com/api/docs/guides/agents/sdk)
- [OpenAI agent definitions](https://developers.openai.com/api/docs/guides/agents/define-agents)
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
