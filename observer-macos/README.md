# AEVN Recorder for macOS

AEVN Recorder is the single customer-facing desktop component for Layer 1. Employees sign in to the main AEVN product, download the recorder there, install it once, and explicitly start and stop workflow sessions.

## Customer flow

1. Click **Download for macOS** in the AEVN product. The local installer places AEVN Recorder in Applications and opens it.
2. Click **Allow Screen Recording**. This invokes Apple's permission request and registers the app in **Screen & System Audio Recording**; AEVN V1 does not capture audio.
3. In Apple's prompt, open System Settings and enable AEVN Recorder. macOS may require the employee's Mac password. If the app is absent, use **+** under the list to add `/Applications/AEVN Recorder.app`.
4. Return to AEVN and click **I allowed it · check again**. The recorder may relaunch to read the updated permission. It remains idle until **Start** is clicked.
5. Enable AEVN Recorder once in **Accessibility** when prompted. This lets the recorder find editable fields without reading their values. Return to AEVN and press **Start**. No session begins when a permission is approved.
6. Capture follows the display containing the pointer and records each display switch as a restricted event.
7. Use the always-on-top control at the middle of the left edge of the active display to pause, resume, stop, or check active recording time.
8. Click **Stop and save** when the workflow is complete. The app finishes a reviewable protected video and checks the video and activity events locally before making the session available.

After Stop, the floating timer resets to `00:00:00` and Start reappears. Start is briefly disabled while the video and events pass privacy review. Another session can then begin.

Pause and Resume keep the same session ID. No screen frames are processed during the pause, and the active timer excludes that interval. Stop ends the session; the next Start creates a new session.

Screen Recording and Accessibility are the two one-time macOS permissions for protected video. AEVN does not request microphone, keyboard, or clipboard access. If a person previously declined either prompt, macOS requires them to re-enable it in Privacy & Security; applications cannot switch those controls on themselves. Without Accessibility, Start stays blocked instead of saving unmasked native-app pixels.

The floating strip, setup window, tutorial, and review window share an opaque charcoal appearance. The strip has a flat left edge and a semicircular right edge; it expands horizontally and uses the same rotating arrow in both states. Buttons have a fine border and a shadow below. The strip no longer creates a separate screen-capture stream for its material. Paused and idle controls retain the same appearance without sampling the background. The native recorder publishes its active elapsed time so the website timer stays aligned after pause/resume or a page reload.

## Release build

```bash
./build-release.sh
```

The release script creates a universal Apple Silicon and Intel application and packages it in:

```text
releases/AEVN Recorder.app
releases/AEVN-Recorder-macOS.dmg
```

Set `AEVN_CODESIGN_IDENTITY` to the same Developer ID Application identity for every customer release. Set `AEVN_NOTARY_PROFILE` to an `xcrun notarytool` keychain profile to submit the DMG, wait for Apple notarization, and staple the ticket during the build. Keeping the Developer ID, Team ID, bundle identifier (`io.aevn.recorder`), and install location stable lets macOS recognize upgrades as the same application.

For repeatable local tests, set `AEVN_CODESIGN_IDENTITY` to the same local signing certificate on every build. The fallback ad-hoc signature changes code identity whenever the executable changes, so macOS can ask for Screen Recording again after a rebuild. Customer builds still require a stable Developer ID and notarization.

## Local evidence

New sessions are stored in `~/AEVN-Sessions/<timestamp>-<session-id>/` and include:

```text
manifest.json
events.jsonl
safe-observations.jsonl
browser-events.jsonl
protected-recording.mov
```

ScreenCaptureKit sends frames to a local in-memory check. Ordinary browser, terminal, Settings, and desktop windows remain visible. Accessibility supplies the bounds of sensitive controls, and Apple Vision OCR covers recognizable secret values before encoding. Apps whose entire content is private, such as password managers, are excluded from capture. The system screenshot overlay is also excluded. Native field inspection ignores these already excluded windows so their old full-screen bounds cannot black out normal work behind them. Uninspectable regions can still be covered. The active app is checked again before a frame is written. A second on-device pass checks the encoded video and removes invalid or sensitive event lines before the session is marked complete. A failed review keeps the local video for recovery and blocks it from normal review or AI until repair succeeds. Fixed categories such as `invoice_view` and generic `privacy_suppressed` markers are written without raw OCR text or window titles. No audio is captured. The session folder is restricted to the current user. Nothing is uploaded by this build.

Completed protected-video and earlier event-only sessions are deleted 30 days after they end. The app checks at launch, when it becomes active, and daily while it runs. The deletion rule requires a completed matching manifest and exactly the expected files; it skips active sessions, legacy video sessions, symlinks, and folders with additional files. Existing video-era sessions are not deleted automatically.

The optional [Comet, Chrome, Arc, Brave, and Firefox workflow helper](../browser-extension/README.md) includes HTTPS work sites by default while recording and lets the worker exclude individual sites. It reduces control labels to fixed action, object, and verb enums in the tab. While recording, an active site that has not been excluded can send a local screenshot through native messaging. The native host derives DOM and OCR mask rectangles in memory, stores only their short-lived geometry, and discards the screenshot. The recorder maps those rectangles to the visible part of the browser web area in the current ScreenCaptureKit desktop frame and masks that frame before encoding; tabs and covering windows remain part of the video. If the helper is unavailable or its geometry does not fit the current browser web area, native accessibility and OCR remain the fallback. Tab, app, monitor, pause, and session changes invalidate cached helper geometry. Browser events are stored separately in `browser-events.jsonl`.

This deterministic layer cannot recognize every secret in every arbitrary app. Custom-drawn controls, secrets displayed as ordinary text, and rapid changes between inspection and capture can evade field geometry or OCR. This remains a pilot, not a guarantee that arbitrary screen content is secret-free. An unexpected process crash can still leave an unfinished local session on disk; the app and local review endpoint do not expose it, but crash recovery cleanup must be added before a broad release. Pseudonymous cross-employee IDs and the workflow brain are separate work. Earlier sessions may still contain video and previews; this change does not delete them. `extract` remains limited to older video sessions because it can write raw text and previews. `export` returns the reviewed protected movie for new sessions.

## Development commands

The native app is the default when the executable is opened without arguments. The CLI remains available for automated tests:

```bash
.build/release/aevn-observer doctor
.build/release/aevn-observer privacy-selftest
.build/release/aevn-observer record --minutes 3
.build/release/aevn-observer extract ~/AEVN-Sessions/<older-video-session>
```

## Capture default — build 49

New UI and CLI sessions target 1920×1080 at 5 FPS with the existing 5 Mbps bitrate. `--fps` remains an explicit CLI override. Build 49 (0.10.34) was installed locally on 2026-10-19 using the existing Sol Local Code Signing identity. Privacy/recovery self-tests passed; sustained fresh-frame rate and workflow extraction at this setting still require live recording evaluation. No existing video is resampled or deleted.

## Regional privacy repair — build 50

Build 50 (0.10.35) repairs newly detected values regionally before using the emergency full-frame fallback. The reproduced failure was OCR segmentation changing after a neighboring mask or H.264 re-encoding: one precise pass did not reliably expose every detection seen in the next encoded check.

A repair now re-reads the actual masked raster, accumulates local masks over at most four in-memory passes, and independently audits every encoded output frame. Remaining detections receive up to two further encoded repair passes with margins limited to their owning OCR text lines. Only if those still fail can the existing conservative full-frame fallback run. No unsafe output is approved merely to avoid a black frame, and the source remains in place until a replacement passes review.

## Field positioning and browser accessibility — build 51

Build 51 (0.10.36) removes the speculative rectangle to the right of a standalone password label. That rectangle could clip the label while leaving a stacked input's value below it visible, which also removed context needed by the encoded-video review. Raster value association now supports padded stacked inputs, inline inputs, short codes and narrowly clipped credential labels. Ordinary explanatory sentences and help controls remain excluded from that association.

The recorder explicitly requests Chromium/Electron's accessibility tree once per process. Chromium can otherwise expose its window without exposing its page controls. See [Chromium's accessibility activation documentation](https://www.chromium.org/developers/design-documents/accessibility/) and [Electron's native activation API](https://github.com/electron/electron/blob/main/docs/tutorial/accessibility.md). Unsupported apps retain the existing native/OCR fallback.

Accessibility geometry can describe a different scroll/transform state from the queued ScreenCaptureKit raster. Sensitive controls now carry their label geometry. Static labels are matched locally to labels in that raster, and their displacement aligns the control mask to the captured frame. A field whose label is clipped may inherit a translation only when at least two anchors in the same window agree; incompatible or other-window anchors cannot supply it. Raster-aligned controls do not need a swept mask across the previous position. Editable accessibility values are not read, and static label text is not persisted.

Regression coverage compares original synthetic glyph pixels with protected pixels across font sizes, padding and positions, tests clipped labels and window isolation, and checks the saved encoded movie. Live test fixtures also carry a frame identifier and a separate DOM-geometry oracle: the evaluator checks the saved pixels at the field position, rather than accepting the recorder's own OCR verdict as proof. Results and limits are recorded in `test-artifacts/macos-build51-fix-20261023`; intermediate candidates must not inherit the final candidate's score.

## Short tracking gaps at 5 FPS — build 52

Build 52 (0.10.37) keeps an in-memory structural identity for each sensitive native field. A newer accessibility snapshot may omit a control that is still visible in the queued raster. Its last raster-aligned geometry can now follow matching labels in the same window for at most two frames. It is dropped immediately when no matching anchors remain, and cannot cross app/display/pause context generations. Field values and raw image patches are not cached by this tracker.

Two agreeing anchors must form a strict majority before they can supply motion for a field whose own label is clipped. A single clipped/outlier label no longer disables the other agreeing anchors. Tests cover translation, expiry and immediate removal after the form clears. Capture remains at 5 FPS: reducing the frame rate could skip a transient exposure without fixing its cause.

Regression evidence: the same 140-frame controlled pre-review input produced seven black frames with build 49, two with in-memory retries alone, and zero with the final regional strategy. All 140 frames remain, with timestamp differences no larger than the writer’s 1/600-second timebase. Privacy/recovery self-tests include two multi-field font scales, ordinary-work preservation and the emergency fallback. See `test-artifacts/macos-privacy-fix-20261023/` for installation and fresh-test receipts. These results are scoped to the evaluated fixtures, not universal privacy or full-day reliability guarantees.
