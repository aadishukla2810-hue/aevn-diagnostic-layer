#!/bin/zsh
set -euo pipefail

SCRIPT_DIR=${0:A:h}
PROJECT_DIR=${SCRIPT_DIR:h}
RELEASE_DIR="$PROJECT_DIR/releases"
FINAL_APP="$RELEASE_DIR/AEVN Recorder.app"
FINAL_DMG="$RELEASE_DIR/AEVN-Recorder-macOS.dmg"
APP="$RELEASE_DIR/.AEVN Recorder.build.app"
DMG="$RELEASE_DIR/.AEVN-Recorder-macOS.build.dmg"
STAGING="$RELEASE_DIR/.dmg-staging"
EXTENSION="$RELEASE_DIR/AEVN Workflow Signals"
FIREFOX_EXTENSION="$RELEASE_DIR/AEVN Workflow Signals Firefox"
if [[ -n "${AEVN_CODESIGN_IDENTITY:-}" ]]; then
  SIGNING_IDENTITY="$AEVN_CODESIGN_IDENTITY"
else
  SIGNING_IDENTITY="-"
fi

cd "$SCRIPT_DIR"
node "$PROJECT_DIR/scripts/generate-privacy-rules.mjs" --check
swift build -c release
swift build -c release --triple x86_64-apple-macosx13.0 --build-path .build-x86_64

python3 - "$APP" "$DMG" "$STAGING" <<'PY'
import pathlib, shutil, sys
for value in sys.argv[1:]:
    path = pathlib.Path(value)
    if path.is_dir() and not path.is_symlink():
        shutil.rmtree(path)
    elif path.exists() or path.is_symlink():
        path.unlink()
PY

mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$RELEASE_DIR"
lipo -create \
  "$SCRIPT_DIR/.build/release/aevn-observer" \
  "$SCRIPT_DIR/.build-x86_64/x86_64-apple-macosx/release/aevn-observer" \
  -output "$APP/Contents/MacOS/AEVN Recorder"
chmod 755 "$APP/Contents/MacOS/AEVN Recorder"
ditto "$SCRIPT_DIR/Resources/water-drop.wav" "$APP/Contents/Resources/water-drop.wav"

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDisplayName</key>
  <string>AEVN Recorder</string>
  <key>CFBundleExecutable</key>
  <string>AEVN Recorder</string>
  <key>CFBundleIdentifier</key>
  <string>io.aevn.recorder</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>AEVN Recorder</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>0.10.42</string>
  <key>CFBundleVersion</key>
  <string>57</string>
  <key>CFBundleURLTypes</key>
  <array>
    <dict>
      <key>CFBundleURLName</key>
      <string>io.aevn.recorder.setup</string>
      <key>CFBundleURLSchemes</key>
      <array><string>aevn-recorder</string></array>
    </dict>
  </array>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSScreenCaptureUsageDescription</key>
  <string>AEVN records only after you press Start, hides known sensitive content locally, and saves a protected review video and privacy-filtered activity events on this Mac.</string>
  <key>NSAccessibilityUsageDescription</key>
  <string>AEVN uses the position of text fields to hide them before screen video is saved. It does not read field values.</string>
</dict>
</plist>
PLIST

if [[ "$SIGNING_IDENTITY" == "-" ]]; then
  codesign --force --deep --sign - \
    --requirements '=designated => identifier "io.aevn.recorder"' \
    "$APP"
  print "Built for local testing. macOS permissions can reset after an ad-hoc rebuild; use AEVN_CODESIGN_IDENTITY for customer releases."
else
  if [[ "$SIGNING_IDENTITY" == Developer\ ID\ Application* ]]; then
    codesign --force --deep --options runtime --timestamp --sign "$SIGNING_IDENTITY" "$APP"
  else
    codesign --force --deep --options runtime --sign "$SIGNING_IDENTITY" "$APP"
    print "Built with a stable local development identity."
  fi
fi

mkdir -p "$STAGING"
ditto "$APP" "$STAGING/AEVN Recorder.app"
ditto "$PROJECT_DIR/browser-extension" "$STAGING/AEVN Workflow Signals"
mkdir -p "$STAGING/AEVN Workflow Signals Firefox"
for FILE in README.md background.js content.js popup.html popup.js signals.js generated-privacy-rules.js site-policy.js masking.js; do
  ditto "$PROJECT_DIR/browser-extension/$FILE" "$STAGING/AEVN Workflow Signals Firefox/$FILE"
done
ditto "$PROJECT_DIR/firefox-extension/manifest.json" "$STAGING/AEVN Workflow Signals Firefox/manifest.json"
ln -s /Applications "$STAGING/Applications"
hdiutil create -quiet -volname "AEVN Recorder" -srcfolder "$STAGING" -ov -format UDZO "$DMG"

if [[ -n "${AEVN_NOTARY_PROFILE:-}" ]]; then
  if [[ "$SIGNING_IDENTITY" != Developer\ ID\ Application* ]]; then
    print -u2 "AEVN_NOTARY_PROFILE requires a Developer ID Application signing identity."
    exit 1
  fi
  xcrun notarytool submit "$DMG" --keychain-profile "$AEVN_NOTARY_PROFILE" --wait
  xcrun stapler staple "$DMG"
  xcrun stapler validate "$DMG"
fi

codesign --verify --deep --strict --verbose=2 "$APP"

# Signing can wait on Keychain. Do not replace a usable release or the live
# unpacked browser helper until the new app and installer are complete.
python3 - "$APP" "$DMG" "$FINAL_APP" "$FINAL_DMG" <<'PY'
import os, pathlib, shutil, sys
app, dmg, final_app, final_dmg = map(pathlib.Path, sys.argv[1:])
previous = final_app.with_name('.AEVN Recorder.previous.app')
if previous.exists(): shutil.rmtree(previous)
if final_app.exists(): final_app.rename(previous)
try:
    app.rename(final_app)
except Exception:
    if previous.exists(): previous.rename(final_app)
    raise
os.replace(dmg, final_dmg)
if previous.exists(): shutil.rmtree(previous)
PY

# Arc and Chrome load the pilot helper from this unpacked path. Updating files
# in place preserves the extension directory across releases.
mkdir -p "$EXTENSION" "$FIREFOX_EXTENSION"
rsync -a "$STAGING/AEVN Workflow Signals/" "$EXTENSION/"
rsync -a "$STAGING/AEVN Workflow Signals Firefox/" "$FIREFOX_EXTENSION/"
python3 - "$STAGING" <<'PY'
import pathlib, shutil, sys
shutil.rmtree(pathlib.Path(sys.argv[1]))
PY
print "$FINAL_APP"
print "$FINAL_DMG"
