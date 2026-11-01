# Protected recording → workflow pilot

## Default for new recording data collection

Use the [recording-data-collection rulebook](../../skills/recording-data-collection/SKILL.md) for new recording-to-activity handoffs. It focuses on evidence-backed observations, incremental inspection, coverage, and consistent JSON/Markdown, with flexible action vocabulary and sampling. Supply the guide to isolated extraction sessions as well. The commands and workflow-map contracts below describe the older pilot; adding this guide does not change or deploy that runtime, implement checkpoints, or establish full-day extraction accuracy.

This adds semantic video extraction alongside the older event-to-draft exporter. It is a **synthetic-only test harness**, not the production after-recording privacy service. The normal Mac application is not changed by these files.

1. A fresh Codex creator researches a fictional company and writes an execution pack, public sources, and a separate private reference.
2. A standalone Codex coordinator starts role-isolated employee sessions. Employees read their own documents and perform actual browser actions. Confirmed notes/messages and protected recordings are preserved.
3. The root operator copies only finalized protected MP4 files into a read-only evidence directory. Videos receive neutral IDs and SHA-256 hashes. The mapping back to employee IDs stays root-only.
4. A fresh Codex extractor gets only `list_recordings` and `get_frames`. No execution pack, action logs, app state, answer key, web search, filesystem tool, or employee tools enter its context. The video may still contain visible assignments/policies; this is a limitation of a synthetic benchmark.
5. JSON and Markdown are generated from one output. Every step/handoff cites a successfully inspected video frame; source IDs, bounds, graph links and uninspected citations are checked. A sent message does not imply a receiving action. Frame sampling gaps are recorded, not hidden.
6. Only after extraction completes, a separate Codex reviewer receives the private reference and draft. It checks the actual videos. Intended script steps are not treated as proof that employees did them. Metrics are diagnostic, not human certification.

All model sessions use the existing standalone Codex login. No Command Center or Hermes. Default model remains `gpt-5.5`. No new API credentials or provider are introduced.

## Operator commands

From the repository root, using the existing private `.env.vps.local`:

```sh
python3 simulation/runner/remote.py create simulation/packs/initial-company-brief.txt
python3 simulation/runner/remote.py status CREATOR_JOB
# Review execution pack and source citations before running.
python3 simulation/runner/remote.py run-created CREATOR_JOB
python3 simulation/runner/remote.py status RUNNER_JOB
python3 simulation/runner/remote.py extract RUN_ID
python3 simulation/runner/remote.py extract-status EXTRACT_JOB
python3 simulation/runner/remote.py review EXTRACT_JOB CREATOR_JOB
python3 simulation/runner/remote.py review-status EXTRACT_JOB
python3 simulation/runner/remote.py fetch-extraction EXTRACT_JOB simulation/evidence/your-test
```

The creator’s `durationSeconds` is a maximum per employee, not a target clip duration. Inspect it before execution. The initial pack was corrected from the creator’s 3300 seconds to the requested 900-second per-role ceiling; the untouched creator artifact remains on the VPS. There is no idle padding.

To keep the stages running after disconnecting, start the durable wrapper once:

```sh
python3 simulation/runner/remote.py continue-pilot RUNNER_JOB CREATOR_JOB
python3 simulation/runner/remote.py pilot-status RUNNER_JOB CREATOR_JOB
```

It waits for successful employee completion, extracts the protected videos, then runs a separate diagnostic review. It stops and preserves evidence if a stage fails.

Root-only outputs: `/var/lib/aevn-simulation/extractions/EXTRACT_JOB/`:

- `workflow.json`, `workflow.md`: unreviewed map with observed/reported/inferred steps, handoffs, questions and limitations.
- `evidence-catalog.json`: neutral video filenames, duration and SHA-256 hashes for resolving the draft’s citations.
- `validation.json`: citation integrity and sampling coverage, not semantic proof.
- `frame-reads.jsonl`: exact frames shown to the extractor.
- `review.json`, `review.md`, `review-metrics.json`: separate diagnostic evaluation.
- `model-result.json`, `review-model-result.json`: fresh thread IDs, token usage and failures, retained for operator audit.

Only protected videos are staged in `/var/lib/aevn-codex/video-evidence/`. Raw screen pixels never enter this extractor. Existing privacy masking is heuristic and this is **not authorization to use real confidential customer data**. Original recordings are not deleted. Temporary evidence copies currently require operator retention cleanup; no scheduled deletion is implied.

## Limits and next tests

The initial UI contains documents, private notes and a team inbox. It cannot establish real ERP updates, payments, physical work or shipments. Employees run sequentially on this small VPS; this does not simulate concurrent eight-hour workdays. Sampled screenshots can miss transitions even with 1 FPS source videos. Source FPS does not prove a fresh capture every second. Extractor latency, token usage, unavailable-frame audits and ambiguity must be measured on each run.

The first smoke extraction used pilot schema v1. It exposed a misleading reply-to-earlier-step edge. Schema v2 separates the intended recipient from a confirmed receiving step and supports `sent_only`, `received`, and `acted_upon` handoffs. Preserve v1 evidence; do not silently rewrite it as a successful v2 run.

For useful regression testing, vary companies, roles, order facts, UI layout, negative/no-workflow sessions and missing evidence. Hold out packs and employee recordings. Agent-only comparisons from the same model family do not replace employee review or blind human adjudication. Open questions are output only in this pilot; an interactive employee-answer/revision loop is not implemented here.

## First substantive result

The [Northline initial pilot](../evidence/initial-company/README.md) completed with 23:52 of recordings, a blinded workflow map and a disputed automated-review judgment. Read the adjudication before quoting its score. The pipeline executing successfully does not imply that its semantic assessment passed.
