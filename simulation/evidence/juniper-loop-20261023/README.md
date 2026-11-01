# Juniper Print Studio — new five-day product-loop simulation

Open `http://127.0.0.1:5195/prototypes/workflow-map/?map=juniper.five-day-loop-v2`.

Six fictional employees (client coordination, design, planning, production, dispatch and finance), two client identities, thirty employee/day source packets, fifty-one selected activity observations and five virtual business days. Names, `.example` work addresses, orders, metrics and feedback are invented. No actual videos or workdays elapsed. No automation was built, no external communications were sent and Command Center was not accessed.

The UI offers per-employee/connected maps, source JSON citations, a business-day selector, current understanding and question ledger, sixteen linked idea/trial/feedback/outcome reports, and a five-day results view. The final run has twenty-seven immutable service revisions. Complete replay creates zero new revisions, questions or records.

## What happened

1. Existing work: separate quote revisions, a proof handoff, an unreceived stock request, paper QC and invoice drafts.
2. More employee data links a previously outgoing-only handoff and explains the offline QC process. Analysis proposes two guarded automation candidates plus a simple ownership/board-marker change.
3. Roleplay assumes the candidates are active: the proof helper blocks old artwork and retains planner authority; finance reviews generated drafts; production uses the QC marker.
4. A retry creates duplicate invoice drafts. The simulated invoice pilot is paused and manual preparation restored. Booked versus delivered confusion is corrected, while a future approval rule is reported with its effective date.
5. A policy document supports the new rule for future work. Old decisions remain unchanged. Final delivery, proof approval on a new job, actual afternoon QC-marker use and repair of the failed pilot remain unknown.

Proof-helper adoption is 3 of 4 eligible handoffs (75%), not every order. Invoice drafting saves 16 gross active minutes in the tiny sample but incurs 20 rework minutes: **4 extra minutes overall**, with no causal benefit proven. QC-marker feedback is promising but its use is not measured sufficiently.

## What this does and does not verify

The generic `simulation/project-activity-map.mjs` projects supplied observations, explicit continuity and matched message identities. Separately stored analysis is authored by the primary assistant in this conversation. There was no isolated model invocation, blinded analysis or autonomous semantic analyst. This is a working local service/UI replay with authored reasoning inputs, not proof that a deployed brain can discover the same result unaided.

Sixteen predeclared source/fixture checks and two added question-continuity/reconciliation checks pass. Eleven service/projector unit tests and eighteen isolated browser checks pass. The build passes with existing lucide warnings. These counts are **not an AI accuracy score**. `evaluation/report.json` explicitly records `production_end_to_end_complete: false` and lists the missing automatic analyst, ingestion, real execution and measured production benefits.

The first attempt exposed question loss between day packets. The generic projection now retains the question ledger and updates explicit answers without converting reported work into independently verified truth. `attempt-01/` preserves the earlier map/analysis/receipt artifacts; the old service map ID remains separate. The corrected run uses `juniper.five-day-loop-v2`. Existing collection baselines and private evaluator answers were not used or changed.

## Artifacts and repeatability

- `input/`: authoritative fictional activity JSON, matching readable per-employee Markdown, source manifest and five day batches.
- `analysis/`: explicitly authored interpretation, questions, opportunity and pilot assumptions, separated from observations.
- `maps/`: each day's source-linked map JSON and Markdown rendered from that JSON; service snapshots at publication and day end.
- `metrics.json`: denominator-aware roleplay metrics derived from the supplied reports.
- `run-summary.json`: public UI timeline/outcomes; `final-state.json`: linked final map/reports; receipts preserve run/replay hashes.
- `evaluation/`: predeclared checks, source consistency assessment and browser verification.

Start `PORT=5195 npm run dev` if needed. A completed run can be replayed with `node simulation/scenarios/juniper-print-20261023/run.mjs --replay`; then `npm run simulation:loop:check`. Do not regenerate source/analysis files over an accepted run: archive the run and use a new map/request namespace for a changed candidate. Fresh scenario generators live under `simulation/scenarios/juniper-print-20261023/`; their case facts are test data, not production inference rules.

Run `node --test scripts/company-map.test.mjs simulation/test/project-activity-map.test.mjs` for generic code checks. Browser verification is `simulation/scenarios/juniper-print-20261023/verify.browser.js` through the isolated Playwright runner. Raw `.aevn-company-data` state, attempt archives, evaluator artifacts and hidden checks are excluded from public build packaging.
