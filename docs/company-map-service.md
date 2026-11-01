# Shared company map and improvement handoff

The local product foundation joins the evidence-backed map to later improvement work without presenting proposals or employee reports as observed facts. Recorder/security changes are deferred by the user's 23 October instruction.

## Run and inspect

`PORT=5195 npm run dev`, then open `http://127.0.0.1:5195/prototypes/workflow-map/`.

Publish an already prepared public map with:

```sh
node scripts/import-company-map.mjs simulation/evidence/multi-employee-map-20261022/maps/workflow.v1.json /simulation/evidence/multi-employee-map-20261022
node scripts/import-company-map.mjs simulation/evidence/multi-employee-map-20261022/maps/workflow.v2.json /simulation/evidence/multi-employee-map-20261022
```

Import is an explicit map-producer handoff, not a video extractor. The supplied paths select the existing synthetic pilot; the service has no business-specific policy or opportunity rules. Private answers and evaluator files are not imported. Standalone Vite/static preview retains saved-map behavior; the API-backed server enables shared state. A `?version=v1` or `?version=v2` URL remains a pinned historical example. `?map=MAP_ID` selects a live shared map.

## Implemented

- `lib/company-map-store.mjs`: serialized writes in one server process, immutable snapshots, atomic head replacement, predecessor checks (409), retry IDs, history, source-link validation. Restart reads the persisted head. New maps cannot remove steps referenced by retained annotations/records; keep a superseded step instead.
- `lib/company-map-api.mjs`: list/current/history, publication, annotations, improvement records and server-sent events. Default storage `.aevn-company-data/` is ignored by packaging/git. The service binds to loopback through `server.mjs`. It is a local single-user pilot; use one writer process per data directory.
- UI: live revision indicator, update/reconnect handling, selection/pan preservation for map publication, attributed employee answers shared between browser contexts, history, and **Ideas & results**. Existing profile selection and custom activity drafts remain browser-local, visibly separate from published map facts.
- Improvement records have open text kinds, source, author, linked map steps, optional links to earlier records and the map revision on which they were based. They support manual hypotheses, trial plans, feedback and outcome reports. This does not implement causal attribution or automatic opportunity analysis.
- Review-only JSON export includes the pinned map, source root, reports and records with `execution_authorized: false`. Exporting or adding a trial record performs no deployment.

API writes require `request_id` and `expected_revision`. Publication also requires `map`, `source_root`, `author`, `reason`. An annotation `value` contains `node`, `author` and `question` and/or `answer`; its state is always an attributed report pending reconciliation. A record `value` contains `kind`, `title`, `detail`, `author`, `source`, `node_ids`, `links`. History is never rewritten by these operations. Map producer publication can deliberately change the current interpretation while preserving the older version and reports.

## Next actual product work

1. Connect the accepted recording collection handoff to a map synthesis worker with evidence-linked outputs, questions and contradictions; evaluate against unfamiliar multi-person evidence.
2. Feed tool events and attributed answers into a reconciliation queue. Publish reviewed revisions rather than treating every answer as an automatic fact. Observation time and effective business time can differ.
3. Add an analyst that proposes varied improvements with source evidence, uncertainty and success criteria. Keep the flexible opportunity space; do not encode only the sample case's answer.
4. Add reviewed execution handoffs, deployment identity, approvals, scoped credentials and rollback; only then connect an execution platform.
5. Collect time-bounded usage and failure telemetry plus voluntary employee feedback. Compare actual outcomes with a defined baseline, accounting for coverage/confounders; feed findings back into the map.

Production multi-tenant authorization, invitations, database migration, background jobs, retention for this new data store, external connectors, AI workers and execution telemetry are not implemented by this change. Existing recorder/event retention policies do not automatically apply to this service. No unbounded production retention claim is made.

## Verification

`npm run company:check` exercises restart persistence, immutable history, retry safety, stale-write conflicts, rejected evidence references, map updates, preserved answers, linked improvement reports and HTTP live delivery. Browser verification covers live propagation across isolated contexts, publication, reports, export and the static fallback. It is a service/UI integration test, not a new recording extraction score.
