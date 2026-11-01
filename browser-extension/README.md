# AEVN Workflow Signals (Chromium browsers)

The helper includes supported HTTPS work sites while AEVN is recording. Users can exclude sites through **AEVN: Don't record this site** in the page context menu. No approval is required for each action. Chrome and Arc are the primary test browsers; the same Chromium package is intended for Comet and Brave. Firefox remains a development package.

For this local pilot, enable Developer mode on the browser's extensions page, choose **Load unpacked**, and select this folder. After updating an existing unpacked helper, click its **Reload** button and reload work tabs. A customer release needs normal signed browser-store distribution.

Version 0.5 targets sensitive fields instead of masking every editable control. It uses password types, autocomplete attributes, associated labels, and other field metadata. Revealing a password keeps its field masked. Same-origin embedded forms and open shadow roots are inspected; uninspectable embedded content is covered only within its own bounds. Ordinary text inputs and explanatory words such as “password” remain visible.

Each screenshot is bracketed by fresh geometry snapshots. Scrolling immediately invalidates cached geometry; capture resumes after the page settles and a fresh snapshot is checked. If zooming, navigation, or a layout change invalidates a snapshot, the screenshot is discarded and the next capture retries. The native recorder holds browser frames while no matching fresh snapshot exists, rather than encoding pixels with old mask positions. Geometry is recalculated after scrolling and masks disappear when their elements leave the viewport or are removed.

Raw browser screenshots supplied by the helper go only to the local native host. It derives DOM and OCR mask rectangles in memory, then discards the screenshot. Only short-lived mask geometry is cached locally; no helper image is saved or substituted into the video. The recorder applies those masks to the live desktop frame before encoding, so browser tabs stay visible. An unavailable helper causes browser frames to be held for safety; the helper must be enabled in each browser used for recording.

Workflow events contain fixed categories, not values, page text, titles, full URLs, or button labels. Websites can mark private regions with `data-aevn-private`, `data-private`, or `data-sensitive`. Pause and review remain available; plain-text secrets without recognizable patterns or context are not guaranteed to be detected.
