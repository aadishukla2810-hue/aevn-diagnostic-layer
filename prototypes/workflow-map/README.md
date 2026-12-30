# AEVN workflow map

Run `npm run dev` from the repository root and open the [workflow map](http://127.0.0.1:5173/prototypes/workflow-map/). The local API opens the most recently updated shared map when one exists. With an empty store, the preview opens the equipment returns example.

| URL query | What opens |
| --- | --- |
| `?map=MAP_ID` | A published map on the local [company map service](../../docs/company-map-service.md) |
| `?map=MAP_ID&at=REVISION` | A historical revision from that service |
| `?example=returns` | The browser-only equipment returns example, usable without the service or saved snapshots |

The example shows timestamps without a video. Shared maps can link to playable recordings when their source files are available.

## Working with a map

- Switch between one person and the connected workflow. Select a step to inspect sources, participants and unanswered questions. **Walk the flow** advances through the steps.
- Search runs locally. Reported activity, recorded evidence and unconfirmed outcomes keep separate labels. Adding context does not confirm a step.
- Drag cards to reposition them. Option-drag or use **Rotate** to turn them. Arrow keys move a focused card, Shift increases the step and Option + Left/Right rotates it. Escape cancels a gesture. **Reset layout** affects only the current view.
- This preview stores demo profiles, activity drafts and card positions in the browser. Demo profiles provide no authentication. Shared maps can also publish revisions and share answers through the local service. Answers await reconciliation. **Ideas & results** exports reports for review without changing source evidence.

## Development

`app.js` assembles the workspace. `evidence-map.js` adapts saved data and `live-workspace.js` connects to the shared service. `card-motion.js` handles gestures, saved positions and connectors. Styles load from `base.css`, `people.css` and `workspace.css`. Local font files and their [license](fonts/OFL.txt) live in `fonts/`.

The browser checks are Playwright functions that accept a page. Run them from the repository root with the indicated server running.

| Check | Prerequisite |
| --- | --- |
| `verify.browser.js` and `verify.workspace.browser.js` | `PORT=5184 npm run dev` |
| `scripts/company-map-ui.browser.js` | Start a separate server with a fresh test store using `AEVN_COMPANY_DATA="$(mktemp -d)" PORT=5195 npm run dev`. This check publishes a fictional map. |
| `verify.card-motion.browser.js` | Run after the company map check on the same test server. |

Save screenshots and one-off reports under `test-artifacts/workflow-map/`. Keep the executable checks here.
