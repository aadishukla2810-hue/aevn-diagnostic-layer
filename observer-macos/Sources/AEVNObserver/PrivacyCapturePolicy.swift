import AppKit
import Foundation
import Vision

enum PrivacyCapturePolicy {
    static let stateChanged = Notification.Name("AEVNPrivacyStateChanged")
    // Exclude windows whose entire content is private and the transient system
    // screenshot overlay. Browsers, terminals, and Settings stay visible.
    static let excludedBundleIDs: Set<String> = [
        "com.apple.keychainaccess", "com.apple.Passwords",
        "com.1password.1password",
        "com.agilebits.onepassword7", "com.bitwarden.desktop",
        "com.lastpass.LastPass", "com.dashlane.Dashlane",
        "com.apple.screencaptureui"
    ]

    static func isExcluded(_ bundleID: String?) -> Bool {
        guard let bundleID, !bundleID.isEmpty else { return true }
        return excludedBundleIDs.contains(bundleID)
    }
}

enum PrivacyTextClassifier {
    static func isSensitive(_ lines: [String]) -> Bool {
        let text = lines.joined(separator: " ")
        return hasSensitiveLabel(text) || hasDirectSecret(text)
    }

    static func hasSensitiveLabel(_ text: String) -> Bool { PrivacyRuleLibrary.hasFieldLabel(text) }
    static func hasDirectSecret(_ text: String) -> Bool { PrivacyRuleLibrary.hasDirectSecret(text) }

    static func category(_ lines: [String]) -> String {
        let text = lines.joined(separator: " ").lowercased()
        for (term, category) in [
            ("invoice", "invoice_view"), ("purchase order", "purchase_order_view"),
            ("return", "return_view"), ("inventory", "inventory_view"),
            ("quote", "quote_view"), ("schedule", "schedule_view"),
            ("order", "order_view")
        ] where text.contains(term) { return category }
        return "general_work_view"
    }

}

enum PrivacySelfTest {
    static func run() throws {
        try PrivacyRuleLibrary.selfTest()
        let checks: [(String, Bool)] = [
            ("Safari visible for field masking", !PrivacyCapturePolicy.isExcluded("com.apple.Safari")),
            ("Arc visible for field masking", !PrivacyCapturePolicy.isExcluded("company.thebrowser.Browser")),
            ("Comet visible for field masking", !PrivacyCapturePolicy.isExcluded("ai.perplexity.comet")),
            ("Brave visible for field masking", !PrivacyCapturePolicy.isExcluded("com.brave.Browser")),
            ("Firefox visible for field masking", !PrivacyCapturePolicy.isExcluded("org.mozilla.firefox")),
            ("Terminal visible for field masking", !PrivacyCapturePolicy.isExcluded("com.apple.Terminal")),
            ("Screenshot overlay excluded", PrivacyCapturePolicy.isExcluded("com.apple.screencaptureui")),
            ("Chrome native host authorized", BrowserActivityBridge.authorizedCaller(
                ["chrome-extension://\(BrowserActivityBridge.extensionID)/"])),
            ("Other Chrome native host denied", !BrowserActivityBridge.authorizedCaller(
                ["chrome-extension://not-aevn/"])),
            ("Firefox native host authorized", BrowserActivityBridge.authorizedCaller([
                FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(
                    "Library/Application Support/Mozilla/NativeMessagingHosts/io.aevn.recorder.json").path,
                BrowserActivityBridge.firefoxExtensionID
            ])),
            ("Other Firefox add-on denied", !BrowserActivityBridge.authorizedCaller([
                FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(
                    "Library/Application Support/Mozilla/NativeMessagingHosts/io.aevn.recorder.json").path,
                "other@example.com"
            ])),
            ("Keychain excluded", PrivacyCapturePolicy.isExcluded("com.apple.keychainaccess")),
            ("Focused password control masked", NativeFieldRedaction.isSensitiveField(
                role: "AXTextField", subrole: "AXSecureTextField", labels: "")),
            ("Focused token control masked", NativeFieldRedaction.isSensitiveField(
                role: "AXTextField", subrole: "", labels: "API key")),
            ("Focused email control masked", NativeFieldRedaction.isSensitiveField(
                role: "AXTextField", subrole: "", labels: "Email or phone")),
            ("Background browser structure visible", !NativeFieldRedaction.shouldApplyMask(
                reason: "empty_accessibility_tree", isBrowser: true)),
            ("Browser popup without semantics visible", !NativeFieldRedaction.shouldApplyMask(
                reason: "unmatched_window", isBrowser: true)),
            ("Desktop unmatched window cannot blank screen", !NativeFieldRedaction.shouldApplyMask(
                reason: "unmatched_window", isBrowser: false)),
            ("Browser precise field masked", NativeFieldRedaction.shouldApplyMask(
                reason: "sensitive_field", isBrowser: true)),
            ("Excluded app still masked", NativeFieldRedaction.shouldApplyMask(
                reason: "excluded_app_window", isBrowser: true)),
            ("Desktop fallback unchanged", NativeFieldRedaction.shouldApplyMask(
                reason: "empty_accessibility_tree", isBrowser: false)),
            ("Ordinary search control visible", !NativeFieldRedaction.isSensitiveField(
                role: "AXSearchField", subrole: "", labels: "Search orders")),
            ("Unknown app excluded", PrivacyCapturePolicy.isExcluded(nil)),
            ("Work app permitted", !PrivacyCapturePolicy.isExcluded("com.example.work")),
            ("API key blocked", PrivacyTextClassifier.isSensitive(["API key: sk-abcdefghijklmnopqrstuv"])),
            ("Card blocked", PrivacyTextClassifier.isSensitive(["Card 4111 1111 1111 1111"])),
            ("Password blocked", PrivacyTextClassifier.isSensitive(["Enter your password"])),
            ("Standalone token blocked", PrivacyTextClassifier.hasDirectSecret("sk-abcdefghijklmnopqrstuv")),
            ("Prompt needs full hiding", PrivacyTextClassifier.hasSensitiveLabel("Enter password")),
            ("One-time code prompt hidden", PrivacyTextClassifier.hasSensitiveLabel("Verification code")),
            ("Bank account prompt hidden", PrivacyTextClassifier.hasSensitiveLabel("Bank account")),
            ("Ordinary invoice allowed", !PrivacyTextClassifier.isSensitive(["Invoice #4821 approved"])),
            ("Fixed category", PrivacyTextClassifier.category(["Invoice for Ada Smith"]) == "invoice_view")
        ]
        for (name, passed) in checks where !passed {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 1, userInfo: [NSLocalizedDescriptionKey: name])
        }
        let observation = SafeScreenObservation(
            schemaVersion: "1.0", observationID: "test", sessionID: "session",
            timestamp: Date(timeIntervalSince1970: 0), sessionOffsetSeconds: 1,
            type: "screen_category", category: "invoice_view", displayID: 1
        )
        let data = try JSONCoding.lineEncoder.encode(observation)
        let json = String(data: data, encoding: .utf8) ?? ""
        guard !json.contains("visibleText"), !json.contains("windowTitle"), !json.contains("previewFile") else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 2, userInfo: [NSLocalizedDescriptionKey: "Unsafe event field"])
        }
        try testInMemoryOCR()
        try testNativeGeometry()
        let credentialLines: [(text: String, box: CGRect)] = [
            ("Sign in", CGRect(x: 0.3, y: 0.6, width: 0.06, height: 0.02)),
            ("person@example.com", CGRect(x: 0.64, y: 0.51, width: 0.1, height: 0.02)),
            ("Passkey • Apple Passwords", CGRect(x: 0.64, y: 0.46, width: 0.12, height: 0.02))
        ]
        guard let credentialMenu = PrivacyOCRValueDetector.credentialPickerBox(credentialLines),
              credentialMenu.contains(CGPoint(x: 0.7, y: 0.2)),
              credentialMenu.width * credentialMenu.height < 0.13,
              PrivacyOCRValueDetector.credentialPickerBox(Array(credentialLines.prefix(2))) == nil else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 11,
                          userInfo: [NSLocalizedDescriptionKey: "Credential chooser was not masked locally"])
        }
        let passwordLabel = (text: "Password", box: CGRect(x: 0.15, y: 0.14, width: 0.065, height: 0.025))
        let unrelatedNote = (text: "Safe workflow note: finish review.",
                             box: CGRect(x: 0.15, y: 0.073, width: 0.22, height: 0.026))
        let nearbyValue = (text: "syntheticPassphrase73",
                           box: CGRect(x: 0.15, y: 0.09, width: 0.15, height: 0.027))
        guard PrivacyOCRValueDetector.labelledFieldValues([passwordLabel, unrelatedNote]).isEmpty,
              PrivacyOCRValueDetector.labelledFieldValues([passwordLabel, nearbyValue])
                .contains(where: { $0.ruleID == "P04.labelled-field-value" }) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 16,
                          userInfo: [NSLocalizedDescriptionKey: "Password label masked an unrelated nearby note"])
        }
        let paddedValue = (text: "an arbitrary secret", box: CGRect(x: 0.16, y: 0.067, width: 0.18, height: 0.028))
        let clippedLabel = (text: "Passwor", box: passwordLabel.box)
        let inlineValue = (text: "arbitrary-secret", box: CGRect(x: 0.23, y: 0.14, width: 0.16, height: 0.025))
        let shortValue = (text: "741", box: CGRect(x: 0.16, y: 0.09, width: 0.014, height: 0.027))
        guard PrivacyOCRValueDetector.labelledFieldValues([passwordLabel, paddedValue]).map(\.box) == [paddedValue.box],
              PrivacyOCRValueDetector.labelledFieldValues([clippedLabel, paddedValue]).map(\.box) == [paddedValue.box],
              PrivacyOCRValueDetector.labelledFieldValues([passwordLabel, inlineValue]).map(\.box) == [inlineValue.box],
              PrivacyOCRValueDetector.labelledFieldValues([passwordLabel, shortValue]).map(\.box) == [shortValue.box],
              PrivacyOCRValueDetector.labelledFieldValues([unrelatedNote]).isEmpty else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 17,
                          userInfo: [NSLocalizedDescriptionKey: "Field association missed padded, inline or clipped-label values"])
        }
        guard PrivacyGeometry.selfTest() else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 7,
                          userInfo: [NSLocalizedDescriptionKey: "Overlapping masks counted as whole-screen coverage"])
        }
        try BrowserFrameBridge.selfTest()
        let rasterMasks: [NativeFieldRedaction.Mask] = [
            .init(rectangle: CGRect(x: 200, y: 250, width: 400, height: 60), reason: "sensitive_field",
                  ownerProcessID: 101, fieldLabel: "Password",
                  labelRectangle: CGRect(x: 200, y: 220, width: 100, height: 20), coordinateSpaceID: 1),
            .init(rectangle: CGRect(x: 200, y: 400, width: 400, height: 60), reason: "sensitive_field",
                  ownerProcessID: 101, fieldLabel: "API key",
                  labelRectangle: CGRect(x: 200, y: 370, width: 80, height: 20), coordinateSpaceID: 1),
            .init(rectangle: CGRect(x: 200, y: 100, width: 400, height: 60), reason: "sensitive_field",
                  ownerProcessID: 101, coordinateSpaceID: 1),
            .init(rectangle: CGRect(x: 200, y: 100, width: 400, height: 60), reason: "sensitive_field",
                  ownerProcessID: 101, coordinateSpaceID: 2),
            .init(rectangle: CGRect(x: 200, y: 700, width: 400, height: 20), reason: "sensitive_field",
                  ownerProcessID: 101, fieldLabel: "Verification code",
                  labelRectangle: CGRect(x: 200, y: 670, width: 180, height: 20), coordinateSpaceID: 3,
                  unclippedRectangle: CGRect(x: 200, y: 700, width: 400, height: 70))
        ]
        let rasterLines: [(text: String, box: CGRect)] = [
            ("Password", CGRect(x: 150.0 / 1280, y: 1 - 90.0 / 720, width: 100.0 / 1280, height: 20.0 / 720)),
            ("API key", CGRect(x: 150.0 / 1280, y: 1 - 240.0 / 720, width: 80.0 / 1280, height: 20.0 / 720)),
            ("Verification code", CGRect(x: 200.0 / 1280, y: 1 - 670.0 / 720,
                                         width: 180.0 / 1280, height: 20.0 / 720))
        ]
        let aligned = NativeFieldRedaction.rasterAlignedMasks(rasterMasks, lines: rasterLines,
                                                             videoSize: CGSize(width: 1280, height: 720))
        guard aligned.prefix(3).allSatisfy(\.rasterAnchored), !aligned[3].rasterAnchored,
              abs(aligned[0].rectangle.minX - 150) < 1,
              abs(aligned[0].rectangle.minY - 100) < 1,
              abs(aligned[2].rectangle.minY) < 1,
              abs(aligned[4].rectangle.minY - 680) < 1,
              abs(aligned[4].rectangle.maxY - 720) < 1 else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 18,
                          userInfo: [NSLocalizedDescriptionKey: "Raster field alignment failed or crossed window boundaries"])
        }
        let browserPID: pid_t = 100
        let providerClipped = NativeFieldRedaction.Mask(
            rectangle: CGRect(x: 200, y: 690, width: 400, height: 30), reason: "sensitive_field",
            ownerProcessID: 101, fieldLabel: "Verification code",
            labelRectangle: CGRect(x: 200, y: 660, width: 180, height: 20), coordinateSpaceID: 91,
            unclippedRectangle: CGRect(x: 200, y: 690, width: 400, height: 36),
            visibleRegion: CGRect(x: 0, y: 0, width: 1280, height: 720), fieldIdentity: 15)
        let partialRaster = [(text: "Verification code", box: CGRect(x: 200.0/1280,
            y: 1-660.0/720, width: 180.0/1280, height: 20.0/720))]
        let edgePreserved = NativeFieldRedaction.rasterAlignedMasks([providerClipped],
            lines: partialRaster, videoSize: CGSize(width: 1280, height: 720))
        guard edgePreserved.count == 1, abs(edgePreserved[0].rectangle.maxY - 720) < 0.01,
              abs(edgePreserved[0].rectangle.minY - 670) < 0.01 else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 22,
                          userInfo: [NSLocalizedDescriptionKey: "AX-clipped edge moved inside the captured viewport"])
        }
        let completeRaster = [(text: "Verification code", box: CGRect(x: 200.0/1280,
            y: 1-640.0/720, width: 180.0/1280, height: 20.0/720))]
        let completeControl = NativeFieldRedaction.rasterAlignedMasks([providerClipped],
            lines: completeRaster, videoSize: CGSize(width: 1280, height: 720),
            controlRectangles: [CGRect(x: 200, y: 650, width: 400, height: 50)])
        guard completeControl.count == 1, completeControl[0].controlRasterAnchored,
              abs(completeControl[0].rectangle.maxY - 705) < 0.01 else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 23,
                          userInfo: [NSLocalizedDescriptionKey: "Stale AX clipping overrode the complete raster control"])
        }
        // AX/contour clipping must not leave the top or leading part of an
        // arbitrary value visible. The separate ordinary row stays outside.
        let clippedControls: [NativeFieldRedaction.Mask] = [
            .init(rectangle: CGRect(x: 100, y: 200, width: 400, height: 50),
                  reason: "sensitive_field", coordinateSpaceID: 91),
            .init(rectangle: CGRect(x: 130, y: 400, width: 370, height: 50),
                  reason: "sensitive_field", coordinateSpaceID: 91)
        ]
        let edgeRows: [(text: String, box: CGRect)] = [
            ("arbitrary value", CGRect(x: 110.0/1280, y: 1-204.0/720,
                                         width: 200.0/1280, height: 24.0/720)),
            ("another arbitrary value", CGRect(x: 100.0/1280, y: 1-435.0/720,
                                                 width: 240.0/1280, height: 24.0/720)),
            ("Ordinary work stays visible", CGRect(x: 100.0/1280, y: 1-320.0/720,
                                                     width: 300.0/1280, height: 24.0/720))
        ]
        let glyphAligned = NativeFieldRedaction.rasterAlignedMasks(clippedControls,
            lines: edgeRows, videoSize: CGSize(width: 1280, height: 720))
        guard glyphAligned[0].rectangle.contains(CGRect(x: 110, y: 180, width: 200, height: 24)),
              glyphAligned[1].rectangle.contains(CGRect(x: 100, y: 411, width: 240, height: 24)),
              !glyphAligned.contains(where: { $0.rectangle.intersects(
                  CGRect(x: 100, y: 296, width: 300, height: 24)) }) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 21,
                          userInfo: [NSLocalizedDescriptionKey: "Partial field edge left glyphs exposed or covered unrelated work"])
        }
        // The next AX snapshot can already be inline while this raster is
        // stacked. A label translation alone retains the wrong field offset.
        let nextLayout = NativeFieldRedaction.Mask(
            rectangle: CGRect(x: 450, y: 200, width: 400, height: 60), reason: "sensitive_field",
            ownerProcessID: 101, isPassword: true, fieldLabel: "Password",
            labelRectangle: CGRect(x: 200, y: 220, width: 100, height: 20),
            coordinateSpaceID: 91, unclippedRectangle: CGRect(x: 450, y: 200, width: 400, height: 60),
            visibleRegion: CGRect(x: 0, y: 0, width: 1280, height: 720), fieldIdentity: 11)
        let stackedRaster = [(text: "Password", box: CGRect(x: 200.0/1280, y: 1-240.0/720,
                                                            width: 100.0/1280, height: 20.0/720))]
        let actualControl = CGRect(x: 200, y: 270, width: 400, height: 60)
        let stableControl = NativeFieldRedaction.Mask(
            rectangle: actualControl, reason: "sensitive_field", ownerProcessID: 101,
            isPassword: true, fieldLabel: "Password",
            labelRectangle: CGRect(x: 200, y: 220, width: 100, height: 20),
            coordinateSpaceID: 91, rasterAnchored: true,
            unclippedRectangle: actualControl, fieldIdentity: 11)
        let innerOutline = CGRect(x: 200, y: 270, width: 280, height: 60)
        let rejectedInner = NativeFieldRedaction.rasterAlignedMasks([stableControl],
            lines: stackedRaster, videoSize: CGSize(width: 1280, height: 720),
            controlRectangles: [innerOutline])
        let retainedFull = NativeFieldRedaction.rasterAlignedMasks([], lines: stackedRaster,
            videoSize: CGSize(width: 1280, height: 720), previous: [stableControl],
            controlRectangles: [innerOutline])
        guard rejectedInner.count == 1, !rejectedInner[0].controlRasterAnchored,
              rejectedInner[0].rectangle.contains(actualControl.insetBy(dx: 0.01, dy: 0.01)),
              retainedFull.count == 1, !retainedFull[0].controlRasterAnchored,
              retainedFull[0].rectangle.contains(actualControl.insetBy(dx: 0.01, dy: 0.01)) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 24,
                          userInfo: [NSLocalizedDescriptionKey: "Partial contour shrank the live or inherited field mask"])
        }
        let corrected = NativeFieldRedaction.rasterAlignedMasks([nextLayout], lines: stackedRaster,
            videoSize: CGSize(width: 1280, height: 720), controlRectangles: [actualControl])
        guard corrected.count == 1, corrected[0].controlRasterAnchored,
              corrected[0].rectangle.contains(actualControl),
              abs(corrected[0].rectangle.minX - 195) < 1,
              abs(corrected[0].rectangle.minY - 265) < 1 else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 20,
                          userInfo: [NSLocalizedDescriptionKey: "Current-raster field outline did not override stale layout geometry"])
        }
        let cached: [NativeFieldRedaction.Mask] = [
            .init(rectangle: CGRect(x: 200, y: 100, width: 300, height: 50), reason: "sensitive_field",
                  ownerProcessID: 101, isPassword: true, fieldLabel: "Password",
                  labelRectangle: CGRect(x: 200, y: 70, width: 100, height: 20),
                  coordinateSpaceID: 91, rasterAnchored: true, fieldIdentity: 11),
            .init(rectangle: CGRect(x: 200, y: 300, width: 300, height: 50), reason: "sensitive_field",
                  ownerProcessID: 101, fieldLabel: "API key",
                  labelRectangle: CGRect(x: 200, y: 270, width: 80, height: 20),
                  coordinateSpaceID: 91, rasterAnchored: true, fieldIdentity: 12),
            .init(rectangle: CGRect(x: 200, y: 450, width: 300, height: 50), reason: "sensitive_field",
                  ownerProcessID: 101, fieldLabel: "Card number",
                  labelRectangle: CGRect(x: 200, y: 420, width: 120, height: 20),
                  coordinateSpaceID: 91, rasterAnchored: true, fieldIdentity: 13)
        ]
        let shifted: [(text: String, box: CGRect)] = [
            ("API key", CGRect(x: 240.0 / 1280, y: 1 - 340.0 / 720, width: 80.0 / 1280, height: 20.0 / 720)),
            ("Card number", CGRect(x: 240.0 / 1280, y: 1 - 490.0 / 720, width: 120.0 / 1280, height: 20.0 / 720))
        ]
        let inherited = NativeFieldRedaction.rasterAlignedMasks([], lines: shifted,
            videoSize: CGSize(width: 1280, height: 720), previous: cached)
        let twice = NativeFieldRedaction.rasterAlignedMasks([], lines: shifted,
            videoSize: CGSize(width: 1280, height: 720), previous: inherited)
        let expired = NativeFieldRedaction.rasterAlignedMasks([], lines: shifted,
            videoSize: CGSize(width: 1280, height: 720), previous: twice)
        guard let password = inherited.first(where: { $0.fieldIdentity == 11 }),
              abs(password.rectangle.minX - 240) < 1, abs(password.rectangle.minY - 150) < 1,
              password.inheritedFrames == 1, expired.isEmpty,
              NativeFieldRedaction.rasterAlignedMasks([], lines: [],
                  videoSize: CGSize(width: 1280, height: 720), previous: cached).isEmpty else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 19,
                          userInfo: [NSLocalizedDescriptionKey: "Clipped field tracking leaked, outlived its bound or persisted after clearing"])
        }
        let browserMasks = ScreenRecorder.localizedBrowserMasks([
            .init(rectangle: CGRect(x: 0, y: 0, width: 800, height: 600),
                  reason: "empty_accessibility_tree", ownerProcessID: browserPID),
            .init(rectangle: CGRect(x: 20, y: 20, width: 220, height: 40),
                  reason: "sensitive_field", ownerProcessID: browserPID),
            .init(rectangle: CGRect(x: 300, y: 100, width: 80, height: 60),
                  reason: "unavailable_accessibility_tree", ownerProcessID: browserPID),
            .init(rectangle: CGRect(x: 0, y: 200, width: 600, height: 70),
                  reason: "unmatched_window", ownerProcessID: browserPID),
            .init(rectangle: CGRect(x: 0, y: 0, width: 800, height: 600),
                  reason: "excluded_app_window", ownerProcessID: 200)
        ], processID: browserPID)
        guard browserMasks.count == 2,
              !browserMasks.contains(where: { $0.reason == "empty_accessibility_tree" }),
              browserMasks.contains(where: { $0.reason == "sensitive_field" }),
              !browserMasks.contains(where: { $0.reason == "unavailable_accessibility_tree" }),
              !browserMasks.contains(where: { $0.reason == "unmatched_window" }),
              browserMasks.contains(where: { $0.reason == "excluded_app_window" }) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 10,
                          userInfo: [NSLocalizedDescriptionKey: "Browser fallback covered the page or dropped a precise mask"])
        }
        try SessionRetention.selfTest()
        try SessionPrivacyAudit.selfTest()
    }

    private static func testInMemoryOCR() throws {
        let image = NSImage(size: NSSize(width: 900, height: 180))
        image.lockFocus()
        NSColor.white.setFill()
        NSRect(x: 0, y: 0, width: 900, height: 180).fill()
        ("PASSWORD" as NSString).draw(
            at: NSPoint(x: 50, y: 55),
            withAttributes: [.font: NSFont.monospacedSystemFont(ofSize: 68, weight: .bold),
                             .foregroundColor: NSColor.black]
        )
        image.unlockFocus()
        guard let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 3, userInfo: [NSLocalizedDescriptionKey: "Could not create in-memory canary"])
        }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .fast
        request.usesLanguageCorrection = false
        try VNImageRequestHandler(cgImage: cgImage, options: [:]).perform([request])
        let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
        guard PrivacyTextClassifier.isSensitive(lines) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 4, userInfo: [NSLocalizedDescriptionKey: "In-memory canary was not blocked"])
        }
    }

    private static func testNativeGeometry() throws {
        let browserWindow = CGRect(x: 180, y: 150, width: 1400, height: 800)
        guard NativeFieldRedaction.isBrowserToolbar(
                  CGRect(x: 180, y: 150, width: 1400, height: 95), within: browserWindow),
              !NativeFieldRedaction.isBrowserToolbar(
                  CGRect(x: 240, y: 200, width: 500, height: 100), within: browserWindow),
              !NativeFieldRedaction.isBrowserToolbar(
                  CGRect(x: 180, y: 330, width: 1400, height: 95), within: browserWindow) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 9,
                          userInfo: [NSLocalizedDescriptionKey: "Browser toolbar exemption includes page or popup"])
        }
        let visible = NativeFieldRedaction.subtract(CGRect(x: 0, y: 0, width: 100, height: 100),
            coveredBy: [CGRect(x: 25, y: 25, width: 50, height: 50)])
        guard visible.reduce(0, { $0 + $1.width * $1.height }) == 7500,
              !visible.contains(where: { $0.contains(CGPoint(x: 50, y: 50)) }) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 6, userInfo: [NSLocalizedDescriptionKey: "Background masks overlap the foreground window"])
        }
        let firstField = CGRect(x: 20, y: 100, width: 200, height: 30)
        let secondField = CGRect(x: 950, y: 520, width: 200, height: 30)
        let moving = NativeFieldRedaction.sweptMasks([firstField],
            [CGRect(x: 20, y: 115, width: 200, height: 30)])
        let dragged = NativeFieldRedaction.sweptMasks([firstField],
            [CGRect(x: 380, y: 130, width: 200, height: 30)])
        let jumping = NativeFieldRedaction.sweptMasks([firstField], [secondField])
        let reordered = NativeFieldRedaction.sweptMasks([firstField, secondField],
            [secondField, firstField])
        guard moving.count == 1, moving[0].contains(CGPoint(x: 50, y: 110)),
              dragged.count > 1, dragged.contains(where: { $0.contains(CGPoint(x: 270, y: 125)) }),
              PrivacyGeometry.coveredFraction(dragged,
                  in: CGSize(width: 1280, height: 720)) < 0.03,
              jumping.count == 2,
              !jumping.contains(where: { $0.contains(CGPoint(x: 600, y: 330)) }),
              reordered.count == 2,
              PrivacyGeometry.coveredFraction(reordered,
                  in: CGSize(width: 1280, height: 720)) < 0.02,
              NativeFieldRedaction.sweptMasks([firstField], []).count == 1,
              NativeFieldRedaction.sweptMasks([], []).isEmpty else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 7, userInfo: [NSLocalizedDescriptionKey: "Moving masks blank unrelated space or fail to clear"])
        }
        let passwordMotion = ScreenRecorder.motionMasks(
            previousPassword: [firstField], currentPassword: [secondField],
            previousOther: [], currentOther: [], rasterPasswordAnchored: true)
        let unanchoredMotion = ScreenRecorder.motionMasks(
            previousPassword: [firstField], currentPassword: [secondField],
            previousOther: [], currentOther: [], rasterPasswordAnchored: false)
        let vanishedMotion = ScreenRecorder.motionMasks(
            previousPassword: [firstField], currentPassword: [],
            previousOther: [], currentOther: [], rasterPasswordAnchored: false)
        guard passwordMotion.isEmpty, unanchoredMotion.count == 2,
              vanishedMotion.isEmpty,
              NativeFieldRedaction.isPasswordField(subrole: "AXSecureTextField", labels: ""),
              NativeFieldRedaction.isPasswordField(subrole: "", labels: "Enter your password"),
              NativeFieldRedaction.isPasswordField(subrole: "", labels: "Passwd"),
              NativeFieldRedaction.isPasswordField(subrole: "", labels: "current_password"),
              !NativeFieldRedaction.isPasswordField(subrole: "", labels: "Shipping address") else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 13,
                          userInfo: [NSLocalizedDescriptionKey: "Raster-anchored password did not replace stale AX geometry"])
        }
        guard !NativeFieldRedaction.needsMaskInsteadOfExclusion(
                  bundleID: "com.apple.Passwords", processID: 42, excludedProcessIDs: [42]),
              NativeFieldRedaction.needsMaskInsteadOfExclusion(
                  bundleID: "com.apple.Passwords", processID: 43, excludedProcessIDs: [42]),
              !NativeFieldRedaction.needsMaskInsteadOfExclusion(
                  bundleID: "com.example.work", processID: 43, excludedProcessIDs: [42]) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 8,
                          userInfo: [NSLocalizedDescriptionKey: "Late sensitive app was not masked safely"])
        }
        let masks = NativeFieldRedaction.outside(
            CGRect(x: 100, y: 50, width: 900, height: 600),
            videoSize: CGSize(width: 1280, height: 720)
        )
        guard masks.count == 4,
              masks.allSatisfy({ !$0.contains(CGPoint(x: 400, y: 300)) }),
              masks.contains(where: { $0.contains(CGPoint(x: 20, y: 300)) }),
              masks.contains(where: { $0.contains(CGPoint(x: 1100, y: 300)) }) else {
            throw NSError(domain: "AEVNPrivacySelfTest", code: 5,
                          userInfo: [NSLocalizedDescriptionKey: "Native window masking geometry is incorrect"])
        }
    }
}
