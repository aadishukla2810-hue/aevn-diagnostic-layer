# AEVN workflow map — interactive people preview

**Current visual direction:** a document workspace inspired by Notion, a compact local-search composer inspired by Grok, and an open connected canvas informed by Miro. Black AEVN branding remains. This is a structural redesign of the earlier dashboard, with a full sidebar, document heading, underline view tabs and contextual step details. The earlier gray dashboard was rejected as too generic.

Open **http://127.0.0.1:5184/prototypes/workflow-map/**. If needed, start the preview from the project root with `node_modules/.bin/vite --host 127.0.0.1 --port 5184`. This uses native JavaScript modules, so serve it over HTTP rather than opening the HTML directly.

## Implemented interactions

- **Join / sign in:** create a local demo profile with name, role and one of eight original illustrated avatars; select an existing demo profile; edit your own profile; sign out. Profiles and avatar choices persist in this browser. There is no password collection or real authentication.
- **Consistent identities:** participant IDs link people to every step. Changing an avatar updates the sidebar, profile, nodes and evidence peek across both views. Handoff cards show the other participants' avatars as well as the primary actor's.
- **Follow a person:** choose an employee or the client. The employee view shows their related activity; the connected map highlights their involvement and dims unrelated steps. New profiles start with an honest empty activity view.
- **Walk the flow:** a user-started, pausable guided sequence selects each step. Nodes, avatars, selection highlights and view transitions animate subtly; reduced-motion preferences are respected.
- **Evidence beyond screens:** the client return and Workshop inspection are represented as reported physical activities. Only Riley has a source recording. The inspector preserves the difference between a recorded action, an attributed report and an unconfirmed outcome.
- **Add evidence / ask a question:** save attributed context, an answer, a free-text source description and an optional reference. Each entry retains a timestamp. Unanswered questions stay local unsent drafts; an answer does not automatically verify a claim or complete an action.
- **Add activity:** describe digital, physical or other work; select the actor and other participants; optionally connect it to an existing step and add evidence. No evidence means unconfirmed. User-supplied evidence means reported, not independently verified. Added steps appear in both relevant views; grouped nodes preserve user-supplied connections.
- **Explore:** click nodes, drag, zoom, fit, use keyboard tab controls, open source video at the cited time, and use the people directory. Dialogs trap focus and Escape closes them.

## Scope and persistence

This is a browser-local UI concept, not deployed employee onboarding or a production workflow engine. It does not modify the recorder, extraction baseline, backend authentication, main application navigation or VPS. No questions or invitations are sent, and added context is not supplied to an AI agent. Local profiles are not private accounts or access controls; do not treat them as secure identity verification.

Demo profiles, session selection, added activities and attributed context use localStorage key `aevn.workflow-people.v1`. Stored actor IDs remain stable when display names or avatars change. The demonstration uses fictional seed identities; these initial avatars were not chosen by actual employees. Bricolage Grotesque is self-hosted from the same font files used in Command Center, with its OFL license retained. No Google Fonts request is needed. Avatars are original inline SVGs, with no external avatar service or photo upload.

The two views and example activities remain illustrative. They do not establish a fixed agent architecture, closed workflow taxonomy, complete real-company map or actual employee recordings beyond Riley’s source.

## Evidence and design

- [Source recording](../../simulation/evidence/collection-5fps-20261019/input/5fps/recording.mp4)
- [Activity collection](../../simulation/evidence/collection-5fps-20261019/output/5fps/collection.json)
- [Evaluation corrections and limits](../../simulation/evidence/collection-5fps-20261019/assessment/review.md)
- [Saved product requirements](../../product-context/AEVN_PRODUCT_MEMORY.md)
- [Aura](https://www.aura.build/): reference inspected on 19 October 2026; minimal typography, compact controls and fine borders, adapted to the requested dark AEVN styling. No copied assets.

## Verification

[Browser verification receipt](people-verification.json): 25 interaction checks plus five focused edge checks passed in isolated browser contexts. Includes avatar consistency and persistence, demo signup/signin, physical evidence attribution, no automatic verification, unsent questions, new employee empty state, activity creation and participants, connections across grouped views, playback controls, source video seeking, keyboard behavior, mobile overflow, escaped user text, malformed people-storage recovery, reduced motion and no page errors. No test profiles or fake answers were left in the user's preview browser.

The initial join test exposed a new profile remaining in the connected view. Joining now opens that person's individual view, and reload restores the selected demo identity. Additional connection checks verified that user-added links retain their source when the connected view groups multiple steps.

Saved previews: `employee-people.png`, `company-people.png`, `avatar-selection.png`, `avatar-mobile.png`, `people-mobile.png`. The earlier PNGs are historical previews.

## Visual revision — 19 October 2026

Reference pages inspected: [Notion](https://www.notion.com/) and [Grok](https://grok.com/). The user explicitly chose these over the previous purple dashboard treatment. [Lindy](https://www.lindy.ai/) was inspected before that final steering. Black AEVN branding remains, with flat neutral surfaces, familiar controls and personality coming from avatars. No reference assets were copied.

`familiar.css` defined the superseded gray dashboard and is no longer loaded. Earlier component styles were also neutralized and flattened so their unused states do not retain the prior purple palette. Profile illustrations retain small, warm color accents; source states retain subtle semantic indicators.

Verification: the existing 25 browser interaction checks passed after restyling; desktop map and signup dialog had no computed gradient backgrounds or purple-tinted backgrounds, and mobile had no horizontal overflow. No page errors. Screenshots: `familiar-company.png`, `familiar-avatar.png`, `familiar-avatar-mobile.png`, `familiar-mobile.png`. Older screenshots document superseded designs.


## Document workspace revision — 19 October 2026

The user asked for heavier Notion + Grok inspiration and subsequently added [Miro’s diagramming interface](https://miro.com/diagramming/) as a map reference. The reference informed an open canvas, lightweight controls and contextual detail, not a dependency on Miro or a claim to implement its full editor.

- `workspace.css` is the active workspace presentation. Existing base/form styles remain supporting styles; `familiar.css` is historical.
- Real navigation sidebar: people, the source recording, and saved questions/context. It collapses on desktop and becomes a drawer on mobile.
- Document title and a small original line illustration replace the marketing-style hero. Compact underlined tabs replace the boxed mode switch.
- The graph has room across the page. Reported physical steps use warm paper cards; recorded activity stays charcoal; pending requests retain dashed outlines and explicit labels. Color is not the sole status indicator.
- Details open only on selecting a step or starting the walkthrough. The side peek slides in; closing it returns focus, and hidden controls are inert. Desktop canvas space responds smoothly; smaller displays use an overlay.
- The composer performs **local text search**, not AI reasoning. It matches activities and participants in the current view. Physical-work and unconfirmed-work shortcuts switch to the connected map and highlight matching steps. No data is sent to a model.
- Notes navigation opens the exact source activity even when the other map view groups it, retaining the note and attribution.
- Mobile starts at a readable 85% zoom around the selected step. Dragging and zooming explore the board; explicit Fit shows the full overview.

[Workspace verification receipt](workspace-verification.json): the existing 25-check regression passed, followed by 18 checks of search, peek navigation, context preservation, source playback and sidebar accessibility. Separate mobile inspection checked readable starting zoom and complete Fit overview. All tests ran in isolated contexts; test notes and accounts were not written into the user's preview. This is functional verification, not user approval of the new visual direction.

Current screenshots: `document-board.png`, `document-peek.png`, `document-mobile.png`, `document-mobile-peek.png`. The screenshots named `familiar-*` and `*-people` are superseded designs.


## Card-color refinement — 19 October 2026

User requested more yellow, blue and other colors on the cards. The dark workspace stays intact, while muted fills communicate a consistent visual cue: yellow for physical work, blue for messages, sage for review/notes, peach for unconfirmed work. Unconfirmed takes precedence over activity type. Activities without a matching presentation cue retain neutral styling; these colors are not a closed business taxonomy. Recorded/reported/unconfirmed text and dashed pending outlines remain, so colors never imply a completed outcome.

Checked both views, selected/hover appearance, pending evidence labels, text contrast and mobile overflow. Latest previews: `color-board.png` and `color-mobile.png`.


## Bricolage / card hierarchy revision — 19 October 2026

The user rejected full pastel cards and requested stronger design guidance plus the Command Center font. The earlier colors remain historical explorations, not the current card treatment.

Applied [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) for design direction and [Vercel web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) for a focused interface review. Both skills were installed under the user's Codex skills directory. No reference-site assets were copied.

Design contract: graphite workspace, subtly tinted dark cards, a single primary owner, prominent action titles, secondary participant avatars, and compact evidence stamps. Bricolage Grotesque uses regular body text, medium controls, semibold activity titles and bold page headings, matching Command Center's type hierarchy. Its local variable font files and OFL license are in `fonts/`; `fonts.css` declares all three language subsets. Small yellow/blue/sage/clay icon accents retain consistent meaning without flooding the canvas with pastel fills. Unconfirmed work stays explicitly labeled and dashed. Supporting descriptions remain in the evidence peek.

The connected-map topology is unchanged. Paths have more vertical clearance, fewer repeated labels and rounded elbows; reported edges use solid lines, while unconfirmed requests use dashed lines. Status remains explicit on the cards. The mobile starting zoom remains readable, with Fit for the complete overview.

Review fixes include a skip-to-map link, labeled search field with a name, local font preloading, tabular timestamps, modal/drawer scroll containment, safe-area padding and truncation for long owner names and titles. Existing focus and reduced-motion behavior remains. This was a scoped review, not a claim of full accessibility certification.

[Verification](bricolage-verification.json): 25 existing behavior checks and 18 workspace checks passed in isolated contexts after the card and typography revision. The mobile navigation test now uses Fit before selecting a distant node, matching the existing readable-zoom behavior. Confirmed the actual local font loaded, all eight cards have no gradient background, and pending outcomes remain unconfirmed. Latest desktop preview: `bricolage-board.png`. Earlier `color-*` images are historical.


## Six-color / hairline refinement — 19 October 2026

Latest user direction: increase color variety and make decorative borders very thin throughout. Six accents now span both views: yellow physical work, blue messages, sage review/notes, rose client updates, teal handoffs, and peach unconfirmed work. Card surfaces carry a stronger dark tint, while buttons reuse blue, teal and yellow accents. The demo's client/handoff visual metadata is optional presentation information, not a closed activity schema. Status precedence and the explicit unconfirmed labels remain intact.

Cards, outlined buttons, search, form controls and dialog frames use 0.5 CSS px borders. Selection no longer adds a second outline-like shadow. Keyboard focus indicators remain distinct for accessibility. Verified actual 0.5px computed borders at device scale 2, all six palette values across the two views, unchanged pending status, and no mobile horizontal overflow. Preview: `six-color-board.png`, `six-color-mobile.png`. This visual pass did not rerun or inherit the prior 43-check regression score.

## Recorded three-employee map integration — 23 October 2026

The default view now loads the tested Cedar CO-218 map directly from its saved JSON. `?example=returns` preserves the earlier equipment-return example. The app's main navigation includes Workflow map.

- 21 source nodes, 27 source edges, three employee recording sequences and separately qualified physical/pending activity.
- Source library includes all three videos. Step citations seek the appropriate recording; source changes reload the video correctly. Draft/save states remain separate in the inspector.
- History selects the original v1 or updated v2. What changed shows the attributed employee report, effective/report dates and missing independent confirmation. The affected finance steps link to that report.
- Map-specific browser storage keeps local notes/profile edits separate from the older demo. These additions do not rewrite source files or constitute confirmed policy updates.
- Build packaging selects only UI assets, two public map revisions and cited videos. Private fixtures, evaluator answers and receipts are excluded.

The adapter reads nodes, edges, employee sequences and evidence references from JSON; case-specific business rules remain source data. The default dataset location and available revisions are configured for this local test. Automatic ingestion and live connector updates are not implemented.

Browser verification passed 12 integration checks plus three follow-up checks: correct graph counts, employee sequences, attributed policy history, source seeking/switching, source library, mobile overflow, affected-step history link, old example accessibility, main navigation and no page errors. Production build passed, with existing lucide module-directive warnings. See `evidence-ui-verification.json`.


## Shared map and improvement-loop foundation — 23 October 2026

The API-backed preview now loads shared map state from the local company-map service. Start `PORT=5195 npm run dev`; open `http://127.0.0.1:5195/prototypes/workflow-map/?map=cedar.co218`. The original static preview remains available, and explicit `?version=v1` / `?version=v2` URLs retain pinned-source behavior.

- New published maps and attributed employee answers propagate between browser windows, with revision history. Answers remain pending reconciliation; adding an answer does not silently rewrite the recorded facts.
- **Ideas & results** links open-ended improvement ideas, trial reports, employee feedback and outcome reports to source steps and map revisions. It exports a review-only JSON handoff. Adding a record does not perform analysis or deploy anything.
- Profiles and user-added activity drafts remain browser-local; the service is shared on this Mac, without production employee authentication.
- Seven service checks and eleven isolated browser checks pass. Mobile form has no horizontal page overflow; build passes with existing lucide warnings. See `company-loop-verification.json`.

Automatic evidence ingestion, AI synthesis/reconciliation, opportunity analysis, connected tools, deployment and actual outcome telemetry remain future connections. This is the shared foundation for the user's main product loop, not a claim that all six product stages are complete. See `../../docs/company-map-service.md`.


## Free card movement and rotation — 23 October 2026

Cards keep their existing 225 × 146 CSS px size and can be dragged freely at the current map zoom. A small spring/tilt responds during dragging and settles on release; Alt/Option-drag rotates deliberately around the card centre, and the Rotate toggle provides the same interaction without a modifier key. Connection endpoints follow the actual moved and rotated card bounds. Selected cards stay above overlapping cards.

Positions and deliberate angles are saved in this browser, separately for the connected view and each employee view, and survive map redraws, updates and reloads. These are presentation preferences; no source facts or graph relationships are changed. Reset layout restores only the current view. Fit includes moved and rotated cards. Arrow keys move a focused card, Alt + Left/Right rotates it, Shift makes larger steps, and Escape cancels a gesture. Reduced-motion settings remove incidental tilt and spring animation. Clicking still opens source details; dragging does not.

`card-motion.js` owns pointer/keyboard gestures, local layout storage, spring motion and rotation-aware connector geometry. Eighteen isolated card-interaction browser checks and the eighteen existing simulation UI checks pass; the production build passes with existing lucide warnings. See `verify.card-motion.browser.js` and `card-motion-verification.json`.
