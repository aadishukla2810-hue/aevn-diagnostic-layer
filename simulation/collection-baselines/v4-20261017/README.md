# Accepted recording collection baseline

Saved on 2026-10-17 to preserve the process that scored above 9 on both original test outputs. This is the comparison baseline for future collection-method changes; it is not a deployed recorder or a guarantee of universal accuracy.

## What is preserved

- `collection-guide.md`: the exact guide supplied to both successful fresh extraction sessions, copied without edits.
- `rubric.json`: the scoring criteria frozen before their outputs were reviewed.
- `manifest.json`: SHA-256 fingerprints of the frozen instructions, recordings, original outputs, assessments, model provenance and results. Referenced files remain in the evidence directory to avoid duplicating recordings. Fingerprints detect changes; they do not grant permission to retain media beyond its retention policy.
- [Original results and reviewed copies](../../evidence/collection-rulebook-v4-sol6-20261017/README.md): Accounts **9.6302/10**, Dispatch **9.2514/10**, GPT-6 Sol, high reasoning, separate fresh contexts. Scores belong to the untouched outputs. Reviewer corrections remain separate.

The working skill has an additional checkpoint-identity clarification and may evolve. It must not be described as byte-identical to the tested guide. The frozen guide is the reproducible comparison version; current changes remain explicitly identified until independently tested.

## Repeat the collection process

Give a fresh extractor only the permitted recording, a copied collection guide, an output location, and the tools needed to inspect it. Keep expected answers, prior outputs, scores, simulation scripts and evaluator notes inaccessible where feasible. In the original tests access restrictions were instructions, not filesystem isolation. Use this procedure with the applicable authorization for agent use; it does not grant new delegation or deployment permissions.

The following is a reusable launch template, reconstructed from the tested setup rather than an archived verbatim prompt:

> Collect the visible activity from the supplied recording using the supplied collection guide. Save evidence-linked JSON and matching readable Markdown, inspection coverage, checkpoints and validation findings in the supplied output directory. Inspect the recording itself. Preserve meaningful details and uncertainty without inferring hidden actions or doing business gap analysis. Use only the permitted inputs; do not consult prior extractions, simulation instructions or assessment material. Record actual source/model metadata and available processing usage. Choose inspection granularity to suit the evidence; do not force a fixed event taxonomy or sampling schedule.

Use a coverage pass, then readable inspection of meaningful changes and ambiguous results. Track unfinished interactions through later evidence. Check each substantive claim against its cited frame, preserve material constraints and changes, reconcile checkpoint identities, and render Markdown from the structured records. The guide contains the full general rules. No test-company names, expected events or answer keys belong in the production instructions.

## Check future changes before accepting them

1. Freeze the candidate guide/model/tool settings and evaluation rubric before the run. Prepare reference checks from the permitted source before reading candidate outputs; keep these private to the evaluator. Domain-specific expected facts belong in test fixtures, not the collection method.
2. Run fresh-context extraction and preserve its first delivered output. Evaluate support/action state (4 points), activity coverage (2), material detail retention (2), and usable evidence handoff (2). Award checks full, partial (0.5), or missing credit with source-based reasons; use the saved rubric.
3. Require **each evaluated clip to exceed 9.0/10**, with no material invented completion. Report every result and material regression, not only the average or best attempt. A lower score is a failed candidate, not a reason to change the rubric, hide the result, or relabel a corrected copy as a blind pass.
4. Use these existing clips to detect regressions, and add an unseen permitted recording when available to test generalization. If only familiar clips are available, state that limitation. For method/model comparisons, keep sources and scoring comparable and report per-dimension changes; scores can vary across runs.
5. Fix general causes, preserve corrections separately, and retest within the available resources. Do not loop indefinitely or tune instructions to fixture answers. Archive a newly accepted version separately with its actual results; retain this baseline for comparison.

This gate is a documented evaluation procedure, not automated semantic scoring or CI enforcement. Structural checks alone cannot determine whether an observation is true. Keep runtime, frame inspection effort and token usage visible alongside quality; no dollar or eight-hour scalability claim follows from these short tests.

## Next validation

Use a longer, unfamiliar recording with interruptions and resumptions to test collection continuity, missed activity and processing cost. Continue collecting faithful recording observations before building business-wide workflow analysis. The two short clips do not establish full-day reliability, interruption recovery, or cross-industry accuracy.
