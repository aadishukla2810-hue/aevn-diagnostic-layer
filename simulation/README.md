# AEVN simulation workspace pilot

The standalone **Codex creator and runner** replace the original Hermes/Command Center pilot. The original Marketplace runner is uninstalled, its gateway disabled and its tool grants revoked. Its historical sessions and recordings are preserved. New work has no Command Center, Paperclip or Hermes dependency.

Each employee receives a fresh Codex CLI session and its own disposable Linux desktop container. A small MCP adapter connects Codex to the existing workspace manager. Codex owns model reasoning and tool execution; the adapter only starts bounded employee sessions and transports computer actions. See [the standalone runner](runner/README.md).

## Current scope

- VPS service: `aevn-simulation.service`, loopback `127.0.0.1:8795`.
- Source: `/opt/aevn-simulation`; private run data: `/var/lib/aevn-simulation`.
- One active desktop at a time, 1536 MiB RAM and 0.85 CPU ceiling. Each company world uses 128 MiB and 0.15 CPU.
- Docker internal network with **isolated gateway mode**, no exposed desktop ports, no host directories except that employee's home/recordings, no Docker socket, no provider credentials inside employee containers.
- Existing production services/networks are not joined. Internal-network behavior follows [Docker's gateway-mode documentation](https://docs.docker.com/engine/network/port-publishing/#gateway-modes).
- Actual Xvfb desktop, Chromium, Openbox, mouse/keyboard input and browser accessibility inspection. Chromium's own sandbox is disabled inside the restricted container; this pilot is for trusted fictional fixtures, not hostile web browsing. External networking remains blocked.
- Capture: new-run target is full desktop, 1920×1080, 5 FPS, H.264, no audio. Each run persists its target rate; older runs without that field retain 1 FPS. Protected capture cadence can be slower than encoded FPS and is audited separately. Sixty-second MKV segments survive partial runs; clean finish also creates a playable `review.mp4` without re-encoding. Original segments remain intact. The Linux capture boundary now reuses the shared privacy rules and browser geometry tracker, then masks captured pixels in memory before encoding. Agent screenshots/text and the viewer use the protected path. See [VPS protection](workspace/privacy/README.md); this is not proof of Mac/Linux parity.
- Eight GiB disk reserve. Admission and computer actions check reserve; a five-second janitor stops recording at the reserve or configured time limit. No automatic video deletion.
- Initial company app: employee assignments, role-scoped documents, shared team inbox, private work notes. Gmail, Sheets, CRM and arbitrary desktop application adapters are not yet implemented.

## Reuse

Give the standalone runner a new execution pack matching `packs/smoke.json`. The schema rejects unknown fields, private gold fields, path/command fields, duplicate employees and unknown document readers. Employees get only their assigned instructions and computer tools bound to exactly one run and employee. They receive no creator/coordinator conversation. Reported fixture completion requires observation/action receipts and a new server-confirmed saved note or inbox message; business correctness still needs an independent evaluator.

The pack creator and private evaluator remain separate. Do not upload answer keys, gap labels or evaluation notes into the execution pack. The extractor should receive recordings, not internal action logs or role scripts, unless a benchmark explicitly permits those inputs. Structural rejection cannot detect an answer key hidden inside ordinary prose; the independent pack review remains important.

## Operator control

`control.mjs` is an administrator transport on the VPS, not an employee tool. It reads the manager credential server-side. Its stdin accepts typed JSON actions: `health`, `create`, `start`, `stop`, `status`, `finish`, `computer`. Never put `manager.key`, world keys or employee leases in a scenario pack or model prompt.

The standalone coordinator credential fixes owner identity to `codex-simulation` and cannot use computer actions. Employee credentials expire with the assigned workspace and permit only observe/click/type/key/scroll/navigate. Credentials stay inside adapter processes and never enter model prompts. The older administrator transport remains operator-only.

For an operator live view, forward the VPS loopback port through SSH (`-L 8795:127.0.0.1:8795`) using the configured SSH identity. The administrator start receipt provides a scoped `/viewer#run/employee/lease` link. The viewer is read-only, polls live screenshots and stops when the lease expires or employee stops. No public remote-desktop listener is created. Treat its lease link as temporary access to fictional test data.

## Standalone Codex acceptance on 2026-10-14

The creator, coordinator and isolated employee sessions completed two scenarios. Four employee recordings fully decode at 1080p/1 FPS. The generated purchasing/receiving scenario produced verified saved notes and a two-way handoff; its final recordings are `evidence/codex-mira.mp4` (2:12) and `evidence/codex-leo.mp4` (1:21). Fourteen automated tests and live access/input checks pass. See [the acceptance report](evidence/codex-migration-20261014.json) and [runner verification](runner/README.md#verification) for evidence and retained failed attempts. The Linux protection adapter was added subsequently; its verification and limitations are documented below. Multi-hour reliability remains unverified.

## Historical workspace verification on 2026-10-14

- Seven validation/access tests pass (`node --test simulation/test/*.test.mjs`), including view-only leases and credential-safe errors.
- Desktop screenshot inspected: actual 1920×1080 Chromium workspace.
- Computer tools clicked and typed a fictional sales-to-warehouse handoff; warehouse could read it and its own stock sheet but not the sales-only document.
- A second simultaneous desktop, foreign owner and outside-site navigation were denied.
- Smoke run `handoff-smoke-7cdd6a32` finalized two recordings: sales 202 seconds, warehouse 245 seconds. Sales decode proved 202 frames over 202 seconds at 1920×1080 and average 1 FPS. Playable local evidence: `evidence/sales-smoke-1080p-1fps.mp4`.
- These were direct computer-tool tests, **not autonomous employee-model runs** and not a workflow-extraction score.

## Historical Hermes pilot acceptance (superseded)

The original Simulation Runner was installed and tested through Hermes. It has now been uninstalled at the user's request. The evidence below describes that historical implementation, not standalone Codex acceptance.

Final run **`handoff-acceptance-e22ef5b3` passed**. The coordinator dynamically spawned sales and warehouse employees, who worked through their separate computers. Both child tasks reached Done with 12 and 19 authoritative scoped computer receipts; the parent reached Review. No director memory was supplied to the employees. Sales calculated $126 and sent a handoff; warehouse independently replied with the shortage and saved a dispatch plan.

Both recordings fully decode at 1920×1080 and 1 FPS: sales 136 seconds / 136 frames; warehouse 164 seconds / 164 frames. Multiple distinct frames and inspected screenshots confirm visible work. Files: `evidence/acceptance-sales.mp4`, `evidence/acceptance-warehouse.mp4`, `evidence/acceptance-videos.json`. The live viewer was verified to allow observation and reject input.

Two earlier runs exposed a description-only skill projection and a structured-output mismatch. Both were fixed and regression-tested; failed attempts and recordings were retained. This short test proves the current fixture's complete agent/desktop/recording path, not eight-hour reliability, workflow-extraction accuracy or AEVN's Mac privacy layer. See Command Center `docs/simulation-runner-install-20261014.md` for full evidence and rollback details.

## Start another run

From this repository, use `python3 simulation/runner/remote.py run simulation/packs/smoke.json`. It returns a job ID; use `python3 simulation/runner/remote.py status JOB_ID` for progress. Jobs keep running on the VPS if this SSH connection closes. Create a new scenario with `python3 simulation/runner/remote.py create BRIEF.txt`. Creator output separates the execution pack from the private evaluation. The current app supports documents, inbox handoffs and notes; arbitrary business websites require additional adapters.

Do not interpret model startup/thinking delays as business bottlenecks. These initial recordings prove computer/agent integration. A realistic benchmark still needs an independently authored scenario, its private answer key and an evaluator that distinguishes orchestration delay from intended business events.

## VPS protection added on 2026-10-14

New workspaces encode protected frames only. The shared field/value library covers credentials, OTPs, payment details and labelled identifiers; values are masked in place, with local OCR as a secondary check. Browser title/address metadata adds protection for secrets outside the page. Masks are recomputed for scrolling and movement, and observations never return the raw screenshot/text path. Old recordings remain unchanged.

The live fixture verified fields, inline values, password reveal/movement, nested/page scrolling, normal-content recovery and a deliberate detector outage. The first attempt exposed a tab-title leak missed by its original assertions; it is retained as `needs_review`. The final corrected test is `privacy-check-39e36aeb`; evidence is in [the report](evidence/vps-privacy-20261014/report.json) and [review video](evidence/vps-privacy-20261014/review.mp4). Protection failures preserve the timeline with an explicit unavailable marker and reason-only audit. All 20 local automated checks pass (19 on the VPS, with canonical-source parity checked locally). Both autonomous employees completed their handoff; the warehouse recording crossed a segment boundary and finalized correctly. One geometry-race marker occurred in that workflow run. After adding exact-pixel OCR reuse, median capture processing in the final synthetic test was 525 ms; changing complex screens may still exceed one second. Native Linux apps, arbitrary real websites, pixel-only documents and perfect detection remain outside the validated scope.

## Recording-to-workflow pilot

See [the isolated extractor and reviewer](extractor/README.md) for the initial company simulation, timestamp-backed Markdown/JSON outputs and durable pipeline commands. The creator reference is withheld until the independent review. The browser world now displays persisted note-save confirmation and returns to the relevant section after Send/Save; assignments remain in employee prompts rather than being rendered as a test script on screen. Existing active runs keep their original world version.

## 5 FPS revision — 2026-10-19

The VPS now schedules capture every 200 ms, encodes at 5 FPS, and validates segments against the run’s persisted rate. Deployment, 27 live privacy checks and the 8:15.6 blind collection comparison completed: 9.58/10 for the 5 FPS input and 9.92/10 for its 1 FPS downsample. Fresh protected acquisition averaged only 0.881 FPS, with 14.2 seconds unavailable; the fresh 5 FPS target is not met. See [the assessment and limitations](evidence/collection-5fps-20261019/assessment/review.md). The accepted collection baseline is unchanged. Historical results above retain their original 1 FPS settings.
