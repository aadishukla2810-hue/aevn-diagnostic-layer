# Recorder privacy layer: local rollout

The 0.6.1 recorder stored event-only sessions. The 0.7.0 protected-video pilot added a locally reviewed video to each new session. Version 0.7.1 masks OCR-recognized standalone tokens and valid payment-card numbers in a copied frame before encoding; sensitive field prompts still hide the entire frame. OCR text is examined in memory and is not written to new session folders; frames that pass the local gate are encoded into the protected review video. The Chrome/Arc helper sends fixed workflow categories from individually approved sites; no form values or raw labels are sent. The recorder accepts helper messages only during an active recording.

Completed event-only and protected-video sessions expire 30 days after `endedAt`. The app checks on launch, when brought forward, and once per day while open. It deletes a folder only when the completed manifest and exact file set match the event-only or protected-video schema; protected-video sessions also require a successful privacy-review timestamp. Folders with other files, symlinks, active sessions, and older video sessions are left alone.

## Legacy inventory, 4 October 2026

Metadata-only inventory of `~/AEVN-Sessions` found 13 older sessions (28 `.mov` files and 63 `.jpg` files, about 119 MB total) and one event-only session. No older media was opened, moved, or deleted for this inventory. Review those sessions and any derived exports before deciding on deletion; the new retention rule does not touch them.

## Verification and remaining work

The in-memory OCR canary, encoded-video canary, restricted-output checks, sensitive-field classifier checks, and retention deletion-selection test run through `privacy-selftest`. The browser helper's fixed-vocabulary tests and workflow-file tests run through `npm run browser:check` and `npm run workflow:check`. A native-message connection from an isolated Chrome profile reached the installed app and rejected an unauthorized extension origin.

Build 20 prevents broad masks caused by Accessibility fields returning in a different order: nearby boxes may be joined during motion, while unrelated boxes remain separate. It computes the true coverage of all 400 browser masks allowed by the helper instead of treating masks 257–400 as a full screen. Sensitive apps launched after capture begins are masked until the next session; apps already excluded from the ScreenCaptureKit source are not masked a second time.

Build 21 switches monitors with a single ScreenCaptureKit content-filter update. The output remains 1280×720, and an unspecified source rectangle captures the full selected display. Foreground app state is refreshed on each video frame so a click into a different monitor does not wait for the one-second activity heartbeat before the first frame can pass privacy inspection.

Build 22 records new protected videos at 1920×1080 with a 5 Mbps H.264 bitrate target. The browser helper captures its JPEG at quality 85 and prepares its privacy-masked frame at the same 1080p output size. The one-frame-per-second inspection cadence is unchanged; this update improves spatial clarity, not motion smoothness. Older saved videos remain at their original resolution.

The helper must be loaded in the worker's browser. The current site policy includes supported work sites by default and lets the user exclude sites. This deterministic layer cannot guarantee that every secret in an arbitrary native app is detected, and it does not provide cross-employee pseudonyms, backend access controls, or a complete security audit. Those require separate implementation and adversarial testing before making a broad security claim.


## Targeted masking update, 7 October 2026

Recorder 0.10.0 / helper 0.5.0 replaces blanket editable-field masking and label-triggered frame rejection with sensitive-control and detected-value masks. Native accessibility traversal handles inspectable web areas, scopes unavailable controls to their region/window, respects foreground occlusion, and maps geometry using ScreenCaptureKit's aspect-preserving layout. Browser capture validates fresh geometry on both sides of capture; changing layouts are retried rather than encoded with stale rectangles. Closed/unsupported embedded regions remain locally masked.

New manifests include reviewed/black frame counts. A mostly black recording is surfaced as a capture-coverage problem instead of an unconditional success message. Existing privacy checks distinguish actual detectable secrets from explanatory labels. This does not implement a new post-recording cleanup pipeline or an AI sentinel.

Real-world limitations remain: an unavailable browser helper cannot supply protected tab frames; uninspectable windows may still be hidden; rapid motion may cause dropped browser samples. Existing saved videos cannot be unredacted. The test evidence for this rollout lives under `test-artifacts/privacy-targeted-2026-10-07`.

## Duplicate full-screen masking removed, 7 October 2026

Recorder 0.10.1 / build 16 removes the older whole-app exclusion for browsers, terminals, and Settings. ScreenCaptureKit still excludes password managers and the transient system screenshot overlay. Native masking now ignores the windows already excluded from the captured image. The previous code applied their full window bounds to the resulting image a second time, which turned ordinary work underneath into black frames. The latest user recording (`2026-10-07T13-58-18Z-47bd6b82`) had 82 of 82 black frames; its pixels cannot be recovered. A new controlled 18-second recording on the same display (`desktop-capture/2026-10-07T14-09-28Z-5a8cc33e`) had 17 visible frames and one initial black placeholder. Native privacy tests and browser tests passed after the change.

Recorder 0.10.2 / build 17 also removes the large mask produced when macOS lists a sensitive field outside the browser viewport without any position. This had used the parent browser window as the field mask. In a live Arc page, the old geometry returned one 1097×692 pixel mask plus the actual fields. With the correction it returned only the 421×46 pixel visible fields; after scrolling, the newly visible card field was masked, and removing the controls cleared all masks. A 16-second saved Arc test (`desktop-capture/2026-10-07T14-22-42Z-822cff7a`) contained 16 visible frames and one initial black placeholder. Pixel probes confirmed sensitive fields covered and ordinary page pixels restored after their removal.

## Per-frame reason logging, 7 October 2026

Recorder 0.10.3 / build 18 adds `frame_privacy` records to each new session's `safe-observations.jsonl`. Each encoded frame records its capture source, a fixed reason code, approximate masked-area fraction, and region count. Native accessibility masks retain their own reasons: sensitive field, opaque canvas, unmatched window, empty/unavailable accessibility tree, or inspection limit. Browser-helper frames explicitly record that only the web page was captured, plus whether the helper masked any regions. Full-frame app-switch and failed-inspection decisions are recorded separately. No field value, page title, URL, or screenshot is added to the reason log. The post-recording schema audit validates these codes and bounds before completion, and the native review player explains the nearest frame's reason during playback. Older recordings remain unchanged and cannot gain exact per-frame reasons retroactively.

The encoded-video coverage count now treats a frame with less than 1% visible pixels as effectively blank. This catches near-black frames that H.264 left with a few bright compression pixels; the earlier strict-black count missed a ten-second blank stretch in the latest user recording.

## Broad blackout reduction, 7 October 2026

Recorder 0.10.4 / build 19 keeps the last approved video image when a new frame fails the privacy check, or when combined masks would cover at least 45% of the display. Small inspectable sensitive fields still receive local rectangular masks. The mask-area threshold uses the union of rectangles, so overlapping detectors cannot accidentally trigger a whole-screen hold. The first approved frame starts the video at time zero; the manifest stores its offset from session start so the review timeline stays aligned. The writer extends the last safe image at the end instead of inserting a black frame. If no safe frame is captured, the session fails and the unchecked movie is removed. Held frames and capture gaps retain fixed reason codes in the local observation log, and the completion UI reports when many frames were held.
