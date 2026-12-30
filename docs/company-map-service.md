# Shared company map and improvement handoff

The local service keeps attributed answers, evidence and revision history together. See the [SaaS brief](AEVN_SaaS.md) for the planned approval and access controls.

## Run and inspect

Start `PORT=5195 npm run dev` and open the [workflow map](http://127.0.0.1:5195/prototypes/workflow-map/). Select a live map with `?map=MAP_ID` or a historical revision with `?map=MAP_ID&at=REVISION`. The equipment returns example also works with an empty store.

To publish a prepared fictional map, supply its JSON path and the URL path to its public sources.

```sh
node scripts/import-company-map.mjs /path/to/map.json /public/source-root
```

## Implemented

- `lib/company-map-store.mjs`: serialized writes in one server process, immutable snapshots, atomic head replacement, predecessor checks (409), retry IDs, history, source-link validation. Restart reads the persisted head. New maps cannot remove steps referenced by retained annotations/records; keep a superseded step instead.
- `lib/company-map-api.mjs`: list/current/history, publication, annotations, improvement records and server-sent events. Default storage `.aevn-company-data/` is ignored by packaging/git. The service binds to loopback through `server.mjs`. It is a local single-user pilot; use one writer process per data directory.
- UI: live revision indicator, update/reconnect handling, selection/pan preservation for map publication, attributed employee answers shared between browser contexts, history, and **Ideas & results**. Existing profile selection and custom activity drafts remain browser-local, visibly separate from published map facts.
- Improvement records have open text kinds, source, author, linked map steps, optional links to earlier records and the map revision on which they were based. They support manual hypotheses, trial plans, feedback and outcome reports. This does not implement causal attribution or automatic opportunity analysis.
- Review-only JSON export includes the pinned map, source root, reports and records with `execution_authorized: false`. Exporting or adding a trial record performs no deployment.

API writes require `request_id` and `expected_revision`. Publication also requires `map`, `source_root`, `author`, `reason`. An annotation `value` contains `node`, `author` and `question` and/or `answer`; its state is always an attributed report pending reconciliation. A record `value` contains `kind`, `title`, `detail`, `author`, `source`, `node_ids`, `links`. History is never rewritten by these operations. Map producer publication can deliberately change the current interpretation while preserving the older version and reports.

## Limits

The local service lacks tenant isolation, production authentication and a retention policy for shared map data. Recorder retention settings only cover recording sessions.

## Verification

`npm run company:check` exercises restart persistence, immutable history, retry safety, stale-write conflicts, rejected evidence references, map updates, preserved answers, linked improvement reports and HTTP live delivery. Browser verification covers live propagation across isolated contexts, publication, reports, export and the static fallback. It is a service/UI integration test, not a new recording extraction score.
