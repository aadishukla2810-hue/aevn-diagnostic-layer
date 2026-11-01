# VPS recording protection

This is the Linux simulation capture boundary, not the macOS screen recorder or a post-recording scrubber. Native Mac Vision/Accessibility code cannot execute on Linux. The shared field classifier, geometry tracker and version-2 rule manifest are reused; the pixel adapter uses local Tesseract and Pillow.

## Data path

1. Inspect the active Chromium page in a CDP isolated world. Sensitive fields retain protection through password reveal. Shared field rules cover credentials, OTPs, card/bank details and personal identifiers. Text ranges use the native recorder's value patterns and checksum validators. Generic text fields containing detected secrets are masked as a control.
2. Capture one full 1920×1080 desktop PNG into memory with a persistent Pillow/XCB pixel worker. Recheck sensitive geometry, viewport, scrolling, tab visibility/focus and navigation; validate the active foreground window. Sensitive title/URL metadata masks only its browser header row. Discard and retry mismatched captures; never apply yesterday's coordinates to a new frame.
3. Paint those masks into a copy in memory. Run local English OCR on overlapping horizontal regions of that exact frame, apply the shared value detector to recognized lines and paint any additional matching words. Whole-frame OCR coordinates may be reused only when the complete, already-DOM-masked pixel buffer has exactly the same SHA-256. Otherwise, reuse a region only when its pixels and screen bounds have exactly the same hash; changed regions are recognized again. Only mask geometry for the previous successful regions is cached, not OCR text. This never reuses an old screenshot. OCR text and unprotected pixels are never written to files or returned to employees.
4. Send only protected PNGs to the encoder. Agent observations and the live viewer use the same protected path; their text is separately filtered inside the page. The new-run target video rate is 5 FPS, with 60-second MKV segments and the existing final MP4 assembly. Capture processing time is recorded, because a 5-FPS encoded stream alone does not prove one fresh capture per second.
5. Append `privacy.jsonl` with timestamps, frame hashes, rule IDs, mask rectangles and processing duration. No matched values, page text, URL, OCR output or field values are logged.

The renderer is not modified: users/agents can still interact with original form controls. Browser world credentials now use an HttpOnly, SameSite cookie after the initial scoped login redirect rather than remaining in the address bar.

## Failure behavior and limits

- Startup waits for a verified frame before declaring the recorder ready. A geometry race gets up to three new capture attempts. A single pixel-capture failure is retried with fresh geometry, and the PNG capture encoder uses one thread. Inspection/viewport or pixel-worker failure still produces a fresh explicit unavailable marker with a bounded reason in the audit. An OCR timeout/invalid result masks only the affected overlapping region and records its bounds/reason in `degradedRegions`; its result is not cached, so the next capture retries immediately. Unverified pixels are never returned. A protected frame can therefore contain a deliberately broad degraded-region mask; `status: protected` alone is not evidence of useful visual coverage. Existing video segments are not deleted.
- Canvas, images, video, embedded documents and iframes are covered only within their element bounds because this path cannot reliably inspect their inner content. This can hide useful content on image-heavy pages. Do not describe it as general document understanding.
- Shared geometry handles nested scrolling, open shadow fields and opaque embedded controls. The viewport adapter currently requires desktop scale 1 and browser pinch scale 1. Unsupported scaling or non-Chromium foreground apps become an unavailable marker. Browser header geometry assumes the fixed Chromium container at scale 1.
- This is for the isolated synthetic Chromium workspace. Arbitrary native Linux apps, every language, every secret format, hostile pages, and every compositor animation are not supported/guaranteed. Geometry bracketing is not an atomic browser paint transaction; same-frame OCR is a second check, not proof of perfect detection. OCR uses 360-pixel core bands with 64-pixel overlap on either side; boundary overlap helps ordinary text lines but does not prove detection for arbitrary large/stylized text or cross-line secrets. Dense changed screens can still take longer than one second. Audit capture spacing and processing latency separately from the nominal output rate; the encoder can hold an earlier protected frame while processing runs. Keep external/real customer data out until broader validation.
- The on-screen runtime starts with an ephemeral memory buffer. Browser profiles, fictional fixture files, employee instructions, model input and saved work are separate data stores; this recording layer does not sanitize or delete those.
- Existing old recordings are untouched and are not retroactively protected.

## Build and checks

Run `node simulation/workspace/privacy/prepare.mjs` before building the workspace Docker image. This copies the canonical library into the Docker build context. `node --test simulation/test/*.test.mjs` checks all native value fixtures, exact spans, negative examples, synchronization and source parity.

`simulation/test/live_privacy.py` runs only on the VPS with an idle workspace slot. It uses fictional values, checks protected pixels/text during reveal/scroll/move, injects a detector outage, confirms recovery and preserves the resulting video for decode/visual audit. All test jobs and failed attempts remain available.

Technical references: [Tesseract command-line output](https://tesseract-ocr.github.io/tessdoc/Command-Line-Usage.html), [CDP isolated execution worlds](https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-createIsolatedWorld).

## Capture-region revision, 2026-10-17

The longer facilities recording exposed repeated full-screen OCR failures lasting roughly 9–15 seconds per attempt. The regional adapter confines OCR failures to their region and retries rather than reusing a failed result. `node --test simulation/test/*.test.mjs` includes cache/failure/recovery checks; `simulation/test/frame_test.py` verifies exact-pixel cache invalidation and regional timeout recovery with synthetic pixels. Live synthetic reveal/scroll/movement, browser-header protection and deliberate detector outage/recovery passed in `privacy-check-395d54ed`. The longer new scenario is being evaluated separately; these checks do not establish full-day reliability or 1-FPS fresh capture.

## 5 FPS scheduling and audit — 2026-10-19

New code targets 200 ms acquisition cycles and 5 FPS output. Each audit includes target FPS, interval between successful acquisition timestamps, age when the protected frame reaches the encoder, and processing time beyond the target interval. Slow OCR remains serial: this change does not claim sustained fresh 5 FPS and does not bypass privacy to meet timing. Existing run cadences and old recordings are preserved. Deployment/live validation status is tracked in [the test folder](../../evidence/collection-5fps-20261019/README.md).

## Capture reliability revision — 23 October 2026

The three-employee recording showed 0.97–1.25 fresh FPS and a 3.6-second capture gap despite a 5-FPS encoded stream. Its successful captures averaged about 868 ms in Maya’s session, and 113 of 132 reused OCR results. Repeated per-frame FFmpeg capture startup and Python startup were therefore substantial costs independent of OCR recognition.

The pixel worker now stays running, reads the desktop synchronously through Pillow/XCB and returns memory-only pixels. Raw screenshots still pass through fresh geometry/foreground checks, DOM masks and same-frame OCR before encoding. Zero DOM masks avoids an unnecessary PNG decode/re-encode; it does not bypass OCR. Mask geometry caching still requires exact protected pixels and exact region bounds. Worker timeout or malformed output kills that worker, so later requests cannot consume a late result.

The local English Tesseract sparse-text engine also remains warm in a child process, using the [official C API](https://github.com/tesseract-ocr/tesseract/blob/main/include/tesseract/capi.h). A per-region timeout kills/replaces the engine and retains regional failure masking; classifier/image state is cleared between reads. The OCR child receives a Linux parent-death signal so a dead pixel worker does not leave a reader behind. OpenMP limits are set before Python startup: setting them after the runtime initializes regressed performance under the existing 0.85-CPU desktop limit. The model and detection rules are unchanged.

Protected frames report `captureBackend: persistent-xcb-memory`. Failure in the second page probe is now attributed to `page_reinspection`, rather than incorrectly appearing to be an X11 capture failure. Startup failure and normal shutdown close the worker. These changes apply to new Linux simulation workspaces, not the macOS recorder.

Live results, preserved failed candidates and actual fresh-frame metrics are in `simulation/evidence/capture-reliability-20261023/`. The original full-screen unavailable marker remains for deliberately disabled or unavailable privacy inspection; speed improvements never authorize output of unverified frames.
