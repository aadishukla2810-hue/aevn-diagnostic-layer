# AEVN

AEVN gives AI assistants company context. It captures how people make decisions, lets the company verify that knowledge and aims to share only the relevant approved excerpt with each assistant.

**[Complete plan and phase status](docs/AEVN_Roadmap.md)** · [SaaS brief](docs/AEVN_SaaS.md) · [Product overview PDF](docs/AEVN_Product_Brief.pdf)

Phases 1 and 2 work locally. Start with `npm ci` and `npm run dev`, then open [the company workspace](http://127.0.0.1:5173/workspace). The next phase connects reviewed interviews to the [workflow map](prototypes/workflow-map/README.md) and GBrain. The discovery chat, recorder, [activity mapper](docs/activity-map-pipeline.md) and memory pilot currently run separately.

Before shipping, verify the nine items in the [AEVN release checklist](docs/AEVN_Release_Checklist.md).

## Phase 1 · Company workspace

Run `npm run dev` on Node 24 and open [Company workspace](http://127.0.0.1:5173/workspace). If another local server uses that port, run `PORT=5198 npm run dev` and open [port 5198](http://127.0.0.1:5198/workspace). Use the same hostname and port for invitations.

1. Create a local account, then name the company. Supply a list of departments or start empty. Use the company switcher to create another workspace.
2. Choose **Describe my work**. Write a short description that may be shared with everyone in this workspace. Owners can go straight to **Suggest roles locally**. For a colleague, open **People**, then **Roles**. With Ollama running, review the quoted evidence, add or edit suggestions and save the assignments. Manual entry always works.
3. Choose **Invite someone**. Assign any number of roles across departments, or let the employee describe their work first. Copy the link before closing the dialog. Test it in a separate browser profile on this Mac. Refresh the workspace after they join.
4. Select a department and add a child team, or edit its name, parent or lead. Leads must hold a role in their department. Assignments describe work. Only owners can grant administrative permissions. Admins can manage departments, invitations and ordinary members. Removing a member clears their work description, roles, lead assignments and interviews, including any approvals attached to them.
5. Select the key icon (**Account recovery**), confirm your password and save the code in a password manager. A new code replaces the old one. If you forget your password, choose **Already registered? Sign in** and **Use recovery code**. A reset consumes the code and signs you out everywhere. Sign in and generate a fresh code.

**Local boundaries.** Accounts, password hashes, sessions and company structure persist in `~/Library/Application Support/AEVN Workspace/workspace.sqlite`. Override the folder with `AEVN_WORKSPACE_DATA` outside the repository. Invitations use a single-use link bound to the supplied email and expire after seven days. Anyone holding the link can register an unclaimed address. There is no email delivery, mailbox verification or public hosting. Password resets require a previously saved code. Keep the service on loopback. The older map, recorder and discovery demos remain separate and do not inherit workspace access controls.

The local role assistant calls Ollama on port 11434 only when a manager requests suggestions. It receives one saved work description and up to 60 department names. The default is `qwen3:14b-q4_K_M`. Use a locally installed model for `AEVN_ORG_MODEL`. No external provider fallback, tools or automatic writes are configured for this task. Workspace accounts and descriptions do not feed the temporary GBrain pilot.

Run `npm run workspace:check` for the isolated API, migration, recovery, invitation, team and model access tests.

For browser tests, run `npx playwright install chromium` once or point `AEVN_TEST_CHROMIUM` at a Chromium executable. Run `npm run workspace:e2e` to build the app and exercise onboarding, access changes, recovery and server restarts with a simulated model outage. Run `AEVN_TEST_OLLAMA=1 npm run workspace:e2e` to use the local model. Both runs use a disposable database, an ephemeral local port and separate Chromium profiles at desktop and mobile widths.

## Phase 2 · Decision interviews

Open **Interviews** in the company workspace. Use fictional examples for local testing.

1. Choose **New interview** to describe a decision yourself. The owner can also select the employee who handled it. For example, enter an annual deal where Sales offered 25% off and a monthly deal where Sales held the quote. The request appears in that employee’s Interviews tab.
2. The employee can decline or consent to saving a private draft. Answer one question at a time. **Save answer** persists that reply. Reopen the interview to resume. **Skip as unknown** records a gap. No recording is required.
3. After explaining the decision, optionally choose **Ask a local follow-up**. Only that saved explanation goes to the installed Ollama model. It selects one follow-up from a fixed set and quotes the explanation. Changing the explanation discards the linked follow-up and reply. The guided questions work without Ollama.
4. Check the answers, classify the account and explicitly share it with the company owner. The owner can request corrections or approve a complete proposed rule. Personal practices and uncertain accounts cannot be approved. Approval records who reviewed the account and when. It does not verify that a reported action happened.
5. Withdraw to edit or delete the interview. Removing the respondent also deletes their interviews and associated approvals. This version keeps the current answers in local SQLite without version history. Anyone with direct access to that file can read them.

Interview sharing is limited to the respondent and the workspace owner. The app does not deliver email, sync recordings, send answers for training or publish them to the map, GBrain or external agents. Use the workspace checks above to test both phases, including a two-person interview with corrections and withdrawal of access.

## Try the local memory pilot

After installing dependencies, run `npm run pilot` and open [ABC Corporation](http://127.0.0.1:5196/?map=pilot.discount). The pilot uses the standalone GBrain binary installed with Commandr on this Mac. On other machines set `AEVN_GBRAIN_BIN` to the absolute path of a standalone GBrain executable. Tested with 0.60.889.0.

Choose **Test agent access**. Try a lookup before approval, approve sharing the rule, repeat the lookup and then revoke access. The pilot writes only the prewritten excerpt to a fresh local GBrain database and checks retrieval through a read-only MCP session. The browser acts as a reviewer and can see the fictional interview. The lookup should return only the rule and citation, never the margin figure. The [browser check](scripts/memory-pilot.browser.js) exercises this sequence on a fresh pilot.

Use fictional data only. This single-operator demo has no identity verification, automatic extraction or external agent connection. Revocation blocks future pilot queries. Stop with Ctrl+C to discard the temporary map and database. Restarting creates a clean case. Browser profile and layout settings can persist.

## Run locally

Use Node.js 24 or newer.

```bash
npm ci
npm run dev
```

Open [AEVN](http://127.0.0.1:5173) or the [workflow map](http://127.0.0.1:5173/prototypes/workflow-map/). A fresh install uses the equipment returns example. The build runs without the retired simulation runner or its datasets.

Personal recordings, local company state, private evaluations and signed releases stay outside Git. Historical test results depend on local evidence.

### Customer recorder flow

Open the product and choose **Open recorder**. In the local prototype, **Download for macOS** installs the packaged app into Applications and opens it. The standalone DMG also supports dragging AEVN Recorder into Applications. Enable Screen Recording and Accessibility once; approval and reopening never start a session. The setup screen includes a browser-helper guide and a button to reveal its folder. Later sessions begin only with **Start recording**.

The website, discovery chat, setup dialog, browser-helper popup, and native controls use a shared charcoal visual direction inspired by [Aura](https://www.aura.build/): neutral surfaces, subtle borders, compact buttons and Inter on the web. The native strip uses one opaque dark surface with its existing horizontal reveal and rotating arrow.

After Stop, new protected videos expose **Recording**, **Activity**, and **Privacy details**. Legacy sessions retain their earlier screen/context tabs. Sessions remain local in `~/AEVN-Sessions`; the new-session retention rule is 30 days. This is a pilot: discovery-source selection is a demo and the recorder does not automatically upload recordings for AI analysis.

Release artifacts are in [`releases`](releases). Customer releases still need Developer ID signing and Apple notarization. The local test app retains its existing signing identity so upgrades can preserve permissions.

## Reasoning modes

- Without credentials, the server uses a local domain-aware workflow idea generator so the complete prototype can be tested.
- With an OpenAI API key, the server uses the Responses API and a reasoning model to return structured workflow ideas and one targeted evidence-gap question.

To enable the live model:

```bash
cp .env.example .env.local
```

Add `OPENAI_API_KEY` to `.env.local`, then restart `npm run dev`. `OPENAI_MODEL` can override the default model.

The API key stays on the Node server and is never exposed to browser code.

## Current product boundary

The model produces workflow ideas, evidence requests, and clarification questions. It does not create or deploy real workflows, connect external accounts, claim verified savings, or take actions in company systems.

## Commands

- `npm run build` — create the production client bundle.
- `npm start` — serve the production bundle and API after a build.

## First-visit tour

The website offers three short concept slides: work context, recording, and understanding the business. It uses the existing charcoal styling, animated spotlights, and sliding transitions. Every slide has **Skip the tour**; the footer can resume or replay it. `?tour=1` opens it explicitly.

Progress is stored only in this browser under `aevn-walkthrough-v1`, not against an account. The tour never starts capture, changes permissions, or installs anything, and automatic display is suppressed during an active recording. Keyboard focus, Escape, reduced motion, and small viewports are supported. `scripts/ux-walkthrough.browser.js` verifies these behaviors with isolated storage and mocked recorder APIs.

## Build the macOS recorder

The native diagnostic layer lives in [`observer-macos`](observer-macos). It saves a protected local video and restricted activity events; it does not upload anything.

```bash
npm run observer:build
npm run observer:doctor
npm run observer:test
```

The three-minute test writes a session to `~/AEVN-Sessions`. See [`observer-macos/README.md`](observer-macos/README.md) for the evidence format and additional options.

After the test, turn the session into local agent-readable evidence:

```bash
npm run observer:extract -- ~/AEVN-Sessions/<session-directory>
```

## Recording-to-workflow files

After local evidence extraction, create a reviewable JSON and Markdown draft:

```bash
npm run workflow:create -- <session-directory-name>
```

The files are saved in `~/AEVN-Workflows/<session-directory-name>/`. Review and edit `workflow.json`, then run `npm run workflow:render -- <session-directory-name>` to validate its evidence references and update `workflow.md`. This stage creates an evidence-linked **session draft**, which may explicitly say no workflow was established. It does not automatically infer or verify a company workflow. New drafts keep gap and automation analysis out of the workflow file. Raw media remains in `~/AEVN-Sessions` until a separate reviewed deletion flow exists. See [the workflow accuracy contract](docs/recording-to-workflow.md).

To evaluate a draft against a separately reviewed reference, run `npm run workflow:evaluate -- <session-directory-name> <adjudication.json>`. The command writes a readable `evaluation-report.md` and fails when evidence checks, claim accuracy, required-fact coverage, or negative-case abstention fail.
