# Recording evidence to workflow files: accuracy contract

A recording is evidence, not automatically a workflow. A 3-, 5-, or 7-day observation period may contain fragments of several workflows, repeated instances of one workflow, side work, and intervals that establish nothing. The first goal is a coherent map of how the business currently operates. Workflow Markdown and JSON files should describe the actual steps, owners, inputs, decisions, handoffs, exceptions, and outputs that evidence and employee answers support. **Gap detection and proposed automations are a separate later analysis.**

## Protected video pilot (14 October 2026)

The standalone VPS simulation now has a [protected video extractor and independent diagnostic reviewer](../simulation/extractor/README.md). A fresh model sees only protected recording frames, reconstructs a multi-session draft, and writes matching Markdown/JSON with timestamp evidence and employee questions. A separate reviewer sees the private simulation reference only after extraction. This pilot is synthetic-only and does not implement the production after-recording privacy layer, employee-answer loop, or media retirement.

The older CLI described below still creates structural drafts rather than understanding video. References below to event-only sessions describe that historical recording mode, not every current AEVN recording.

## Evidence and output

New event-only recorder sessions produce `manifest.json`, `events.jsonl`, and `safe-observations.jsonl`. They contain restricted activity categories rather than video, previews, or OCR text. **The existing workflow converter below is for older video sessions; it does not yet turn new event-only sessions into a workflow.** Connecting these safe events to the brain and employee review is the later after-recording stage.

For older video sessions, `node scripts/workflow-files.mjs create <session-name>` creates a **session-level draft**:

- `~/AEVN-Workflows/<session-name>/workflow.json`: the editable, machine-readable draft;
- `~/AEVN-Workflows/<session-name>/workflow.md`: the readable version of that same draft;
- an evidence index with stable observation IDs, timestamps, apps, windows, and source file pointers.

This conversion runs locally. It **does not infer business steps from app switches or analyze the video semantically**. An analyst or future model worker fills in supported steps and questions, then runs `node scripts/workflow-files.mjs render <session-name>`. New schema 1.1 files have an explicit `workflow.establishment` state (`unassessed`, `candidate`, `not_established`, or `confirmed`) and no `opportunities` field. The validator rejects claims without a real observation reference or an attributed human answer. Older 1.0 files remain readable for audit.

The model worker for new sessions should receive only safe events and later connected-tool signals. It should record each claim as observed, reported, or inferred; cite the source; and ask a short question when the trigger, outcome, physical work, decision rule, or reason for a delay is unknown. Employee and founder answers are separate sources and can correct the interpretation. Final company workflows may need to combine evidence from many session drafts; the current CLI does **not** yet perform that merge.

Do not force a workflow out of a research recording or a single app switch. A session draft can explicitly say `not_established`. Ask about unseen physical work, policy, or external dependencies when they are necessary to understand the process, without turning those answers into an improvement proposal yet.

## Review and media retirement

The JSON and Markdown files are drafts until the person who performed the work confirms the important steps and answers or declines open questions. New event-only sessions have no raw recording to revisit, so an unresolved step must remain uncertain until an employee or independent connected-system record clarifies it.

Older video sessions still need a separate **Delete raw recording** action. It should first verify that all relevant claims in the company map have durable source excerpts or confirmed answers, then delete video chunks, the combined review, and preview images. Keep the structured file and a record of the deletion. The current CLI intentionally does not delete any older media.

## Evaluation

Use both positive and negative cases. Hold back the independently established reference map from the model and answer only the questions it asks. The reference should come from the person who did the work and a reviewer who can inspect the recording.

For repeatable testing without asking someone to record another session, use the [public-video benchmark](public-recording-benchmark.md). Its creator-published screen videos test visible action reconstruction and abstention. Keep those tests separate from employee-confirmed business workflows because a tutorial or simulated client cannot establish a real company's off-screen process.

For tests that need company workflow files rather than video, use the [synthetic company fixtures](../test-artifacts/synthetic-companies/README.md). Those JSON and Markdown maps exercise downstream map handling and review; they deliberately carry `recordingExists: false` and cannot measure recording-to-workflow extraction accuracy.

1. A complete visible task with a clear trigger, decision, handoff, and output.
2. A workflow with an unseen physical step revealed by an employee answer.
3. A workflow whose policy or external-party decision cannot be inferred from screens alone.
4. Multiple recordings of the same workflow across roles and days, plus unrelated side tasks.
5. A research or development recording with no proven customer workflow. The 12-minute session from 30 September is this negative case.

Score whether the output reconstructs the right steps and order, cites them correctly, flags unsupported inferences, asks useful questions, incorporates corrections, separates different tasks, and abstains when no workflow is established. Do **not** score the quality of gap or automation ideas in this phase. A test passes when the resulting files are consistent, useful to the people who did the work, and understandable without replaying the whole video. Question count is a cost to minimize, not a fixed limit.

`npm run workflow:evaluate -- <session-name> <adjudication.json>` verifies Markdown/JSON parity, source-file presence, manifest identity, and evidence IDs. It then scores independently reviewed step claims and required facts: at least **95% fully supported steps**, **90% required-fact coverage**, **zero severe unsupported claims**, and correct abstention on negative cases. These are initial gates, not a claim that exact-string matching proves meaning. An agent-only audit is diagnostic and cannot certify semantic accuracy. The supplied `test-artifacts/workflow-evals/12-minute-negative.json` is such a provisional baseline; the command writes `evaluation-report.md` beside the workflow files.

The VPS pilot tests model compilation across protected synthetic videos. Production extraction, an employee review UI and independent accuracy validation remain separate milestones. The older event converter below is unchanged.
