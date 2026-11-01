# AEVN Diagnostic Layer

Interactive V1 product website and workflow-discovery onboarding.

## Source checkout

This repository includes the web UI, native macOS recorder source, browser
helper, simulation runner, collection guide, mapper, tests, and selected
fictional demo datasets. Credentials, personal recordings, local company state,
private evaluation archives, dependency caches and signed app builds remain
outside Git. Historical recording tests refer to local evidence that is not
distributed in the repository; a source checkout does not reproduce their
previous scores by itself.

Use Node.js 24 or newer, then run `npm ci`, `npm run build`, and `npm run dev`.
Legacy example videos are optional local assets. Read
[the activity map pipeline](docs/activity-map-pipeline.md) for the current
model-backed JSON-to-map path; the older discovery chat is a separate feature.

## Run locally

### Customer recorder flow

Open the product and choose **Open recorder**. In the local prototype, **Download for macOS** installs the packaged app into Applications and opens it. The standalone DMG also supports dragging AEVN Recorder into Applications. Enable Screen Recording and Accessibility once; approval and reopening never start a session. The setup screen includes a browser-helper guide and a button to reveal its folder. Later sessions begin only with **Start recording**.

The website, discovery chat, setup dialog, browser-helper popup, and native controls use a shared charcoal visual direction inspired by [Aura](https://www.aura.build/): neutral surfaces, subtle borders, compact buttons and Inter on the web. The native strip uses one opaque dark surface with its existing horizontal reveal and rotating arrow.

After Stop, new protected videos expose **Recording**, **Activity**, and **Privacy details**. Legacy sessions retain their earlier screen/context tabs. Sessions remain local in `~/AEVN-Sessions`; the new-session retention rule is 30 days. This is a pilot: discovery-source selection is a demo and the recorder does not automatically upload recordings for AI analysis.

Release artifacts are in [`releases`](releases). Customer releases still need Developer ID signing and Apple notarization. The local test app retains its existing signing identity so upgrades can preserve permissions.

### Developer command

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Reasoning modes

The message flow always works:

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

- `npm run dev` — start the Vite development server and workflow-idea API.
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
