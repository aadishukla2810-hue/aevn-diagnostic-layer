# Activity data → AI map → updated map

The local preview now has a real model-backed producer. It is separate from recording extraction, the accepted collection baseline, opportunity analysis and automation execution. The earlier Juniper replay remains an authored-analysis demo; it has not been relabeled as an AI benchmark.

`POST /api/company-maps/:mapId/ingest` accepts a `request_id`, `expected_revision`, local simulation `source_root`, optional company participant metadata and an array of activity packets. First ingestion requires the company. Later batches can contain only new packets: the private input ledger merges immutable source IDs with prior evidence and supplies the current map to a fresh model call.

The development transport uses the existing local Codex login, with `gpt-6.1-sol` as its default. `AEVN_MAP_MODEL` can explicitly select another supported model; the runner does not silently substitute a model. There is no API-key fallback, authored semantic fallback, Command Center connection, employee messaging or automation deployment.

Each model call uses a temporary working directory, no prior conversation, ignored user configuration, no project documents, disabled skills/tool features/connectors, a strict JSON output schema and a runtime check rejecting unexpected tool events. Only the supplied company, current activity packets, prior map and generic mapping instructions enter the prompt. This is an input-isolation mechanism, not a claim that the CLI's read-only sandbox by itself hides the rest of the filesystem. The evaluator answer key is stored outside the public project root and is never passed to the mapper.

The generic evidence schema constrains source references, identities and evidence levels. It does not enumerate business sectors, task names, departments, types of physical work or opportunity categories. Model-generated activity kinds, relations, summaries and statuses remain open-ended. Source objects, employees, registry URLs and local ordering are materialized from authoritative inputs, rather than invented by the model.

Before publishing, checks reject unknown references and actors, false matched-message handoffs, report-only claims promoted to observed execution, dropped prior steps/sources/questions and silently missing observations. These are structural/evidence checks; they cannot guarantee the semantic truth of arbitrary natural-language claims. Revisions retain history and use compare-and-swap, so a model that finishes after a human edit cannot overwrite the newer revision. Input packets and failed model candidates are preserved privately when a mapping fails. Duplicate batches skip the model and create no extra revision.

The model maps are published through the existing company-map store and SSE stream. An open UI refreshes when the revision is committed; it does not need another screen recording. The model call itself takes processing time, so this is event-driven revision publication, not instantaneous screen monitoring. The UI exposes evidence, employee/connected views, historical maps, current understanding, questions, partial answers and the model receipt. Questions are generated, not sent. Human annotations remain explicitly attributed and pending reconciliation; automatically turning those annotations into a new source batch is not wired yet.

The local public-preview ingestion route intentionally accepts only explicitly fictional company datasets. Real-company authentication, private source serving, privacy authorization, recording-completion ingestion, long-session batching/context budgeting and production model credentials remain separate requirements. The development ChatGPT login is not a production SaaS billing or customer-authentication architecture.

## Use the reusable mapper

Start the local app with `PORT=5195 npm run dev`.

```sh
npm run map:activity -- --input /path/to/activity-batch.json --map your.map.id --source-root /simulation/evidence/your-public-fictional-case --output /path/to/receipts
```

A source packet contains `source_id`, `synthetic: true`, and `observations` with stable `id`, `source_id`, `actor_id`, `activity` and `description`. Additional source context is preserved. Company metadata supplies `name`, `synthetic`, `people` and optional `other_participants` and limitations. Test fixtures are examples of this envelope, not mandatory business templates.

`npm run map:check` exercises the generic structural and lifecycle guards with mock transport. Those unit tests are not model accuracy measurements.

## Fresh Oriole test, 28 October 2026

Open [the actual AI-produced map](http://127.0.0.1:5195/prototypes/workflow-map/?map=oriole.ai-map-20261028). The five fictional employees supplied twelve first-day observations and eleven new second-day observations. Two real model calls produced revisions 1 and 2, with twelve then twenty-three steps. The page updated without navigation; replaying the second batch called no model and kept revision 2.

`test-artifacts/ai-map-20261028/evaluation.json` records eighteen predeclared checks, exact stage-prompt hashes, frozen pipeline hashes, token counts and limits. Semantic adjudication is by the primary assistant against the sealed synthetic answer key, not an external independent evaluator. This small explicit-status dataset is not a production-wide accuracy or long-session benchmark. Some retained compound questions could be shortened to their remaining unanswered parts.

Public JSON/Markdown map exports and exact fictional source packets are in `simulation/evidence/oriole-ai-map-20261028/`. The generated public build includes only published model-map revisions and their explicitly cited fictional packets; private input ledgers, evaluator answers and attempt logs are excluded.

Official runner references: [Codex non-interactive execution](https://learn.chatgpt.com/docs/developer-commands#codex-exec) and [capability-reduction settings](https://learn.chatgpt.com/docs/agent-configuration/subagents#custom-agent-file-schema). Local executable flags and successful tool-free model receipts were also checked for this implementation.
