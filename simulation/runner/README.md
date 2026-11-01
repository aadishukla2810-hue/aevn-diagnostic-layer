# Standalone Codex simulation

This replaces the Command Center/Hermes integration. Codex CLI 0.162.1 is installed separately at `/opt/aevn-codex-cli`; it uses the dedicated `aevn-codex` Linux account and its own ChatGPT login. No credentials were copied from Hermes. The current runner model is GPT-6.1 Sol. GPT-6 Sol passed a tool health check but then returned model-at-capacity errors for the simulation. GPT-5.5 was used for the earlier pilot, but the account rejected that identifier on 2026-10-16; the runner now also retains JSON-stream startup errors. Model availability and account usage limits still apply.

## Roles and boundaries

1. **Creator:** a fresh Codex session with public web search. Produces an execution pack, cited sources and a separate private Markdown evaluation. The operator's brief is its only supplied context.
2. **Coordinator:** a fresh Codex session receiving only the execution pack. Its MCP tools create a run, delegate an employee, inspect status and finalize recordings.
3. **Employee:** `run_employee` launches a fresh Codex CLI process with only that employee's instructions and six computer tools. It cannot select another employee, read the private evaluator file or manage workspaces through its tool surface.
4. **Evaluator:** separate future analysis, receiving recorded work and the private key through an explicit evaluation path. Workflow extraction/evaluation is not implemented by this migration.

We use separate Codex sessions for employees rather than inherited native child threads: the coordinator's MCP privileges and scenario context must not be inherited. This is a small spawning adapter around the Codex harness, not a custom model loop. There is no trained model or durable employee profile per scenario.

Codex’s default Code Mode host remains enabled to carry MCP calls for the current model; the role-specific tool restrictions still apply. The account's ambient config, project instructions, plugins, shell tools, local image access, native browser tools, memory and nested delegation are disabled for these runs. Employee MCP credentials are fixed server-side to one active run/employee, expire on stop, and are not sent in prompts. All employee action receipts are created by the adapter. The workspace manager enforces one active desktop and retains its existing Docker/network/storage controls.

The coordinator's explicitly authorized simulation MCP tools are preapproved in this dedicated configuration. This does not change the operator's general Codex settings or any Command Center tool policy.

## Use

From the Diagnostic Layer directory:

```sh
python3 simulation/runner/remote.py create simulation/packs/creator-smoke-brief.txt
python3 simulation/runner/remote.py run-created CREATOR_JOB_ID
python3 simulation/runner/remote.py run simulation/packs/smoke.json
python3 simulation/runner/remote.py status JOB_ID
python3 simulation/runner/remote.py result JOB_ID
```

SSH details come from the existing ignored `.env.vps.local`. There is no public new API or desktop port. Submissions start independent systemd jobs. Closing SSH does not stop them. The returned job ID identifies status and evidence under `/var/lib/aevn-simulation/codex-jobs/`. Creator answer keys and raw creator output are root-only and are never supplied to runner/employee sessions. The runner only receives the explicit execution JSON, not the creator job folder.

Runs preserve their failed attempts, receipts and recording segments. The supervisor attempts finalization even if Codex returns an error or exits without finishing. A successful process exit or a convincing summary is insufficient: every requested fixture employee must produce actual observations, actions and a new server-confirmed saved note or inbox message. Read-only roles need a separate acceptance contract. This still does not prove the business outcome; compare recordings/app state with an independent answer key.

The computer tool rejects typing unless a visible editable field is focused. Observations include only currently visible page text/control labels, so offscreen form fields cannot be mistaken for visible targets. Employees must scroll to reach additional content and verify their submitted work. This is input/evidence validation, not sensitive-content masking.

## Limits

- Only fictional documents, inbox and notes are supported. No general business-app adapters yet.
- One desktop at a time, with per-employee time budgets up to three hours and an eight-GiB reserve. Multi-hour reliability remains unverified.
- New recording code targets 1080p, a 5 FPS output (older runs retain their persisted cadence), no audio, with retained segments and a final MP4. Protected capture latency is audited separately from encoded FPS.
- **New Linux recordings and agent observations now pass through [VPS protection](../workspace/privacy/README.md).** It reuses the shared detection library with a Linux pixel adapter. The synthetic browser fixtures are tested; this is not native Mac parity or proof of perfect detection. Keep inputs synthetic. Older videos were not retroactively protected.
- Model waiting time is not a business bottleneck. These acceptance scenarios are technical tests, not blinded workflow benchmarks.

## Verification

`node --test simulation/test/*.test.mjs` checks pack separation, role access, MCP tool lists, worker scope, viewer restrictions and credential-safe errors. The original migration had 14 passing checks; the current suite has 20 including VPS capture protection. Live acceptance results are recorded in `../evidence/codex-migration-20261014.json`.

Two standalone Codex scenarios passed on 2026-10-14: a sales/warehouse handoff and a newly generated purchasing/receiving scenario. In the latter, both employees saved notes and exchanged messages; receiving correctly reported two missing glove boxes and uncertain carton contents. The final videos fully decode at 1920×1080 and 1 FPS: purchasing 132 seconds, receiving 81 seconds. Representative frames were visually inspected. The creator's private answer key was inaccessible to the employee service account, and only its execution pack was forwarded.

An earlier run falsely claimed saved work. It remains marked `needs_review`; focused-field checks and server-confirmed save receipts now prevent that outcome from passing. Live checks confirmed unfocused typing is rejected, valid entry/save works, and coordinator/employee credentials cannot cross role boundaries. All failed attempts and recordings remain preserved. These short tests do not establish multi-hour reliability, extraction accuracy or privacy masking.

## Rollback

The pre-migration manager source is retained under `/opt/aevn-simulation-backups/pre-codex-20261014`. Do not reinstall the old Command Center runner as an automatic fallback. Stop only the exact `aevn-sim-JOB_ID` service to cancel a standalone job; original recordings and other VPS services are preserved.

The same remote operator also supports `extract`, `extract-status`, `review`, `review-status`, `fetch-extraction`, `continue-pilot`, and `pilot-status`; see [extractor usage](../extractor/README.md). These commands do not connect to Command Center or Hermes.

## Single-employee recording fixture

`packs/single-order-desk.execution.json` runs one employee continuously. Optional `contacts`, initial `inbox`, and conditional `replies` provide scripted correspondence without extra employee desktops. Replies fire once after matching posted messages; their fixture provenance and note revision history are retained server-side for later operator review. These are fictional received reports, not proof of physical work by another employee. The answer key is separate from the execution pack and must never enter the video extractor context.
