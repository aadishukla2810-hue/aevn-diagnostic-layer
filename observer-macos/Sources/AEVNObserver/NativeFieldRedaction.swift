import AppKit
import ApplicationServices
import CoreGraphics
import Foundation

// Accessibility exposes field geometry without reading editable AXValue.
// Static label text is matched locally and never saved. Missing
// container children are diagnostic uncertainty, not a reason to cover an
// unrelated browser region; exact fields and live OCR decide what is masked.
enum NativeFieldRedaction {
    private static let activationLock = NSLock()
    private static var accessibilityActivation: [pid_t: TimeInterval] = [:]

    // Chromium/Electron may expose the window but omit its page controls
    // until an accessibility client explicitly activates the web tree. A
    // trusted recorder must request that tree, not silently assume OCR alone
    // will recognize clipped or partly off-screen input values.
    private static func activateWebAccessibility(_ application: AXUIElement,
                                                   processID: pid_t, bundleID: String?) {
        let app = NSRunningApplication(processIdentifier: processID)
        let chromium = bundleID.map {
            BrowserFrameBridge.browserBundleIDs.contains($0) && $0 != "org.mozilla.firefox"
        } ?? false
        let electron = app?.bundleURL.map {
            FileManager.default.fileExists(atPath: $0.appendingPathComponent(
                "Contents/Frameworks/Electron Framework.framework").path)
        } ?? false
        guard chromium || electron else { return }
        let now = ProcessInfo.processInfo.systemUptime
        activationLock.lock()
        if let previous = accessibilityActivation[processID], now - previous < 30 {
            activationLock.unlock()
            return
        }
        accessibilityActivation[processID] = now
        activationLock.unlock()
        let manual = AXUIElementSetAttributeValue(application, "AXManualAccessibility" as CFString,
                                                  kCFBooleanTrue)
        let result = manual == .success ? manual : AXUIElementSetAttributeValue(
            application, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue)
        if result == .success {
            // Do not repeatedly reset Chromium's asynchronous activation
            // timer. Remember success for this process's entire lifetime.
            activationLock.lock()
            accessibilityActivation[processID] = .infinity
            activationLock.unlock()
        }
        if ProcessInfo.processInfo.environment["AEVN_DEBUG_MASKS"] == "1" {
            fputs("AEVN web accessibility activation: \(result.rawValue)\n", stderr)
        }
    }
    struct BrowserWebArea {
        let bounds: CGRect
        let visibleRegions: [CGRect]
    }
    struct Mask {
        let rectangle: CGRect
        let reason: String
        let ownerProcessID: pid_t?
        let isPassword: Bool
        let fieldLabel: String?
        let labelRectangle: CGRect?
        let coordinateSpaceID: UInt32?
        let rasterAnchored: Bool
        let unclippedRectangle: CGRect?
        let visibleRegion: CGRect?
        let fieldIdentity: UInt?
        let inheritedFrames: Int
        let controlRasterAnchored: Bool

        init(rectangle: CGRect, reason: String, ownerProcessID: pid_t? = nil,
             isPassword: Bool = false, fieldLabel: String? = nil,
             labelRectangle: CGRect? = nil, coordinateSpaceID: UInt32? = nil,
             rasterAnchored: Bool = false, unclippedRectangle: CGRect? = nil,
             visibleRegion: CGRect? = nil, fieldIdentity: UInt? = nil,
             inheritedFrames: Int = 0, controlRasterAnchored: Bool = false) {
            self.rectangle = rectangle
            self.reason = reason
            self.ownerProcessID = ownerProcessID
            self.isPassword = isPassword
            self.fieldLabel = fieldLabel
            self.labelRectangle = labelRectangle
            self.coordinateSpaceID = coordinateSpaceID
            self.rasterAnchored = rasterAnchored
            self.unclippedRectangle = unclippedRectangle
            self.visibleRegion = visibleRegion
            self.fieldIdentity = fieldIdentity
            self.inheritedFrames = inheritedFrames
            self.controlRasterAnchored = controlRasterAnchored
        }
    }
    enum Decision {
        case hide
        case mask([Mask])
    }

    static func inspect(processID: pid_t, displayID: CGDirectDisplayID,
                        videoSize: CGSize, excludedProcessIDs: Set<pid_t> = []) -> Decision {
        guard AXIsProcessTrusted() else { return .hide }
        // Inspect visible windows individually. A missing focused window (for
        // example while clicking the recorder strip) must not hide the desktop.
        guard let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else { return .hide }
        var masks = [Mask]()
        var occluders = [CGRect]()
        for info in windows {
            guard let pid = info[kCGWindowOwnerPID as String] as? Int32,
                  let layer = info[kCGWindowLayer as String] as? Int, layer >= 0, layer < 25,
                  (info[kCGWindowAlpha as String] as? Double ?? 1) > 0,
                  let bounds = info[kCGWindowBounds as String] as? [String: Any],
                  let global = CGRect(dictionaryRepresentation: bounds as CFDictionary),
                  global.width > 2, global.height > 2,
                  let mapped = map(global, displayID: displayID, videoSize: videoSize) else { continue }
            let visible = subtract(mapped, coveredBy: occluders)
            guard !visible.isEmpty else { continue }
            let bundle = NSRunningApplication(processIdentifier: pid)?.bundleIdentifier
            let isBrowser = bundle.map { BrowserFrameBridge.browserBundleIDs.contains($0) } ?? false
            let application = AXUIElementCreateApplication(pid)
            AXUIElementSetMessagingTimeout(application, 0.05)
            if !PrivacyCapturePolicy.isExcluded(bundle) {
                activateWebAccessibility(application, processID: pid, bundleID: bundle)
            }
            let browserWindow = isBrowser ? focusedBrowserWindow(
                processID: pid, displayID: displayID, videoSize: videoSize) : nil
            if pid == getpid() || bundle == "io.aevn.recorder" { continue }
            // Only processes present in the ScreenCaptureKit filter were
            // removed from the source. A password manager launched later is
            // still in the raster and must be covered until the next session.
            if PrivacyCapturePolicy.isExcluded(bundle) {
                if needsMaskInsteadOfExclusion(bundleID: bundle, processID: pid,
                                               excludedProcessIDs: excludedProcessIDs) {
                    masks.append(contentsOf: visible.map {
                        Mask(rectangle: $0, reason: "excluded_app_window", ownerProcessID: pid)
                    })
                }
                continue
            }
            defer { if (info[kCGWindowAlpha as String] as? Double ?? 1) >= 0.99 { occluders.append(mapped) } }
            let candidates = elements(application, kAXWindowsAttribute as String) ?? []
            guard let window = candidates.first(where: { candidate in
                guard let rect = frame(candidate) else { return false }
                return abs(rect.minX - global.minX) < 8 && abs(rect.minY - global.minY) < 8 &&
                    abs(rect.width - global.width) < 12 && abs(rect.height - global.height) < 12
            }) else {
                if ProcessInfo.processInfo.environment["AEVN_DEBUG_MASKS"] == "1" {
                    fputs("AEVN mask diagnostic: unmatched window for \(bundle ?? "unknown")\n", stderr)
                }
                // WindowServer can report transparent, display-sized Dock or
                // browser surfaces with no matching accessibility window.
                // Their bounds are not evidence that any pixels are private.
                // Exact fields, excluded apps and captured-frame OCR still
                // provide masks when there is evidence of sensitive content.
                continue
            }
            let found = inspectWindow(window, fallback: mapped, displayID: displayID,
                                      videoSize: videoSize, browserWindow: browserWindow)
            for mask in found where shouldApplyMask(reason: mask.reason, isBrowser: isBrowser) {
                masks.append(contentsOf: visible.compactMap { region -> Mask? in
                    let clipped = mask.rectangle.intersection(region)
                    guard !clipped.isNull && !clipped.isEmpty else { return nil }
                    return Mask(rectangle: clipped, reason: mask.reason, ownerProcessID: pid,
                                isPassword: mask.isPassword, fieldLabel: mask.fieldLabel,
                                labelRectangle: mask.labelRectangle,
                                coordinateSpaceID: (info[kCGWindowNumber as String] as? NSNumber)?.uint32Value,
                                unclippedRectangle: mask.unclippedRectangle, visibleRegion: region,
                                fieldIdentity: mask.fieldIdentity)
                })
            }
        }
        return .mask(masks)
    }

    static func needsMaskInsteadOfExclusion(bundleID: String?, processID: pid_t,
                                             excludedProcessIDs: Set<pid_t>) -> Bool {
        PrivacyCapturePolicy.isExcluded(bundleID) && !excludedProcessIDs.contains(processID)
    }

    static func shouldApplyMask(reason: String, isBrowser: Bool) -> Bool {
        // This decision is made for each window's owner, not the frontmost
        // app. A browser left visible on another monitor must not contribute
        // empty-tree or unmatched-window rectangles to that display's video.
        reason != "unmatched_window" && (!isBrowser || ![
            "empty_accessibility_tree", "unavailable_accessibility_tree",
            "inspection_limit"
        ].contains(reason))
    }

    // The focused control can remain available even while a browser page's
    // full accessibility tree is rebuilding after navigation or sign-in.
    // Read only its role and field labels, never the value being typed.
    static func focusedSensitiveField(processID: pid_t, displayID: CGDirectDisplayID,
                                      videoSize: CGSize) -> Mask? {
        guard AXIsProcessTrusted() else { return nil }
        let application = AXUIElementCreateApplication(processID)
        AXUIElementSetMessagingTimeout(application, 0.05)
        guard let focused = element(application, kAXFocusedUIElementAttribute as String) else { return nil }
        let role = string(focused, kAXRoleAttribute as String) ?? ""
        let subrole = string(focused, kAXSubroleAttribute as String) ?? ""
        let labels = [kAXTitleAttribute, kAXDescriptionAttribute, kAXPlaceholderValueAttribute, "AXIdentifier"]
            .compactMap { string(focused, $0 as String) }.joined(separator: " ")
        guard isSensitiveField(role: role, subrole: subrole, labels: labels),
              let global = frame(focused),
              let mapped = map(global, displayID: displayID, videoSize: videoSize) else { return nil }
        return Mask(rectangle: mapped.insetBy(dx: -8, dy: -6),
                    reason: "sensitive_field", ownerProcessID: processID,
                    isPassword: isPasswordField(subrole: subrole, labels: labels))
    }

    static func isSensitiveField(role: String, subrole: String, labels: String) -> Bool {
        let editable = ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"].contains(role)
        return subrole == "AXSecureTextField" ||
            (editable && (PrivacyTextClassifier.hasSensitiveLabel(labels) ||
                labels.range(of: #"\b(?:e[ -]?mail|user[ -]?name|account[ -]?email)\b"#,
                             options: [.regularExpression, .caseInsensitive]) != nil))
    }

    static func isPasswordField(subrole: String, labels: String) -> Bool {
        subrole == "AXSecureTextField" ||
            labels.range(of: #"(?:password|passwd|passphrase|passcode|pwd|\bpin\b)"#,
                         options: [.regularExpression, .caseInsensitive]) != nil
    }

    private static func inspectWindow(_ window: AXUIElement, fallback: CGRect,
                                      displayID: CGDirectDisplayID, videoSize: CGSize,
                                      browserWindow: CGRect?) -> [Mask] {
        var pending: [(AXUIElement, CGRect)] = [(window, fallback)]
        var visited = Set<CFHashCode>()
        var masks = [Mask]()
        var staticLabels = [(text: String, bounds: CGRect)]()
        let deadline = ProcessInfo.processInfo.systemUptime + 0.45
        while let (node, parentBounds) = pending.popLast() {
            let identity = CFHash(node)
            guard visited.insert(identity).inserted else { continue }
            if visited.count > 5000 || ProcessInfo.processInfo.systemUptime > deadline {
                if ProcessInfo.processInfo.environment["AEVN_DEBUG_MASKS"] == "1" {
                    fputs("AEVN mask diagnostic: inspection limit at \(visited.count) controls\n", stderr)
                }
                // Only this window falls back, never the complete display.
                return [Mask(rectangle: fallback, reason: "inspection_limit")]
            }
            let globalBounds = frame(node)
            let mappedBounds = globalBounds.flatMap { map($0, displayID: displayID, videoSize: videoSize) }
            let clippedBounds = mappedBounds.map { $0.intersection(parentBounds) }
            let bounds = clippedBounds.flatMap { $0.isNull || $0.isEmpty ? nil : $0 }
            // Offscreen fields have valid geometry; they are not inspection
            // failures. Never replace their missing visible box with the window.
            if globalBounds != nil && bounds == nil { continue }
            let role = string(node, kAXRoleAttribute as String) ?? ""
            if role == "AXStaticText", let text = string(node, kAXValueAttribute as String),
               PrivacyRuleLibrary.isStandaloneFieldLabel(text), let bounds {
                staticLabels.append((text, bounds))
            }
            let subrole = string(node, kAXSubroleAttribute as String) ?? ""
            let editable = ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"].contains(role)
            if editable || subrole == "AXSecureTextField" {
                let title = element(node, kAXTitleUIElementAttribute as String)
                let titleText = title.flatMap { label -> String? in
                    guard string(label, kAXRoleAttribute as String) == "AXStaticText",
                          let text = string(label, kAXValueAttribute as String),
                          PrivacyRuleLibrary.isStandaloneFieldLabel(text) else { return nil }
                    return text
                }
                let labelParts = [kAXTitleAttribute, kAXDescriptionAttribute, kAXPlaceholderValueAttribute, "AXIdentifier"]
                    .compactMap { string(node, $0 as String) }
                    + [titleText].compactMap { $0 }
                let labels = labelParts.joined(separator: " ")
                if isSensitiveField(role: role, subrole: subrole, labels: labels) {
                    // Accessibility often lists fields outside a scroll view
                    // without a position. Using the parent's bounds here
                    // turns one unseen field into a whole-window blackout.
                    if let bounds {
                        let titleBounds = title.flatMap(frame).flatMap {
                            map($0, displayID: displayID, videoSize: videoSize)
                        }
                        masks.append(Mask(rectangle: bounds.insetBy(dx: -8, dy: -6),
                                          reason: "sensitive_field",
                                          isPassword: isPasswordField(subrole: subrole, labels: labels),
                                          fieldLabel: labelParts.first(where: PrivacyRuleLibrary.isStandaloneFieldLabel),
                                          labelRectangle: titleBounds,
                                          unclippedRectangle: globalBounds.flatMap {
                                              map($0, displayID: displayID, videoSize: videoSize, clipToVideo: false)
                                          }?.insetBy(dx: -8, dy: -6), fieldIdentity: identity))
                    }
                }
            }
            // A web area is a container, not automatically a private screen.
            // Traverse exposed controls; opaque canvases get a local fallback.
            if role == "AXCanvas" {
                if ProcessInfo.processInfo.environment["AEVN_DEBUG_MASKS"] == "1" {
                    fputs("AEVN mask diagnostic: opaque canvas\n", stderr)
                }
                masks.append(Mask(rectangle: bounds ?? parentBounds, reason: "opaque_canvas")); continue
            }
            if let children = elements(node, kAXChildrenAttribute as String) {
                if children.isEmpty && ["AXWindow", "AXWebArea", "AXUnknown"].contains(role) {
                    if ProcessInfo.processInfo.environment["AEVN_DEBUG_MASKS"] == "1" {
                        fputs("AEVN mask diagnostic: empty \(role)\n", stderr)
                    }
                    let region = bounds ?? parentBounds
                    if !isBrowserToolbar(region, within: browserWindow) {
                        masks.append(Mask(rectangle: region, reason: "empty_accessibility_tree"))
                    }
                }
                pending.append(contentsOf: children.map { ($0, bounds ?? parentBounds) })
            } else if ["AXWindow", "AXGroup", "AXScrollArea", "AXWebArea", "AXUnknown"].contains(role) {
                if ProcessInfo.processInfo.environment["AEVN_DEBUG_MASKS"] == "1" {
                    fputs("AEVN mask diagnostic: unavailable \(role)\n", stderr)
                }
                let region = bounds ?? parentBounds
                if !isBrowserToolbar(region, within: browserWindow) {
                    masks.append(Mask(rectangle: region, reason: "unavailable_accessibility_tree"))
                }
            }
        }
        return masks.map { mask in
            guard mask.labelRectangle == nil, let name = mask.fieldLabel else { return mask }
            let labels = staticLabels.filter {
                $0.text.caseInsensitiveCompare(name) == .orderedSame &&
                    abs($0.bounds.midY - mask.rectangle.minY) < max(100, mask.rectangle.height * 2) &&
                    $0.bounds.minX <= mask.rectangle.maxX
            }
            guard let label = labels.min(by: {
                distance($0.bounds, mask.rectangle) < distance($1.bounds, mask.rectangle)
            }) else { return mask }
            return Mask(rectangle: mask.rectangle, reason: mask.reason,
                        ownerProcessID: mask.ownerProcessID, isPassword: mask.isPassword,
                        fieldLabel: mask.fieldLabel, labelRectangle: label.bounds,
                        unclippedRectangle: mask.unclippedRectangle, fieldIdentity: mask.fieldIdentity)
        }
    }

    // AX describes the UI when queried, not necessarily when the queued
    // ScreenCaptureKit raster was captured. Pair its label geometry with the
    // label in that raster and translate the control back to the frame's
    // position. Other labels in the same window can anchor a clipped field.
    static func rasterAlignedMasks(_ masks: [Mask], lines: [(text: String, box: CGRect)],
                                    videoSize: CGSize, previous: [Mask] = [],
                                    controlRectangles: [CGRect] = []) -> [Mask] {
        func canonical(_ value: String) -> String {
            value.lowercased().filter { $0.isLetter || $0.isNumber }
        }
        struct Anchor { let index: Int; let dx: CGFloat; let dy: CGFloat }
        func consensus(_ candidates: [Anchor]) -> (CGFloat, CGFloat)? {
            let cluster = candidates.map { seed in
                candidates.filter { abs($0.dx - seed.dx) < 12 && abs($0.dy - seed.dy) < 12 }
            }.max(by: { $0.count < $1.count }) ?? []
            guard cluster.count >= 2, cluster.count * 2 > candidates.count else { return nil }
            let xs = cluster.map(\.dx).sorted(), ys = cluster.map(\.dy).sorted()
            return (xs[xs.count / 2], ys[ys.count / 2])
        }
        func labelBoxes(_ name: String) -> [CGRect] {
            lines.filter { canonical($0.text) == canonical(name) }.map { line in
                CGRect(x: line.box.minX * videoSize.width,
                       y: (1 - line.box.maxY) * videoSize.height,
                       width: line.box.width * videoSize.width, height: line.box.height * videoSize.height)
            }
        }
        func compatible(_ rectangle: CGRect, with control: CGRect) -> Bool {
            // AX masks include horizontal padding. Permit that small
            // difference, but never treat an inner text fragment or a
            // partially detected outline as the complete control. A broad
            // proportional tolerance let tracking progressively shrink a
            // known field and expose its leading characters.
            rectangle.width >= control.width - max(20, control.width * 0.03) &&
                rectangle.width <= control.width * 1.15 &&
                rectangle.height >= control.height * 0.45 && rectangle.height <= control.height * 1.6
        }
        func currentControl(for mask: Mask) -> (CGRect, CGRect)? {
            guard let name = mask.fieldLabel else { return nil }
            let full = mask.unclippedRectangle ?? mask.rectangle
            var candidates = [(CGRect, CGRect, CGFloat)]()
            for label in labelBoxes(name) {
                if let visible = mask.visibleRegion,
                   !visible.contains(CGPoint(x: label.midX, y: label.midY)) { continue }
                for rectangle in controlRectangles where compatible(rectangle, with: full) {
                    let below = rectangle.minY >= label.maxY - 3 &&
                        rectangle.minY - label.maxY <= max(label.height * 3, 45) &&
                        abs(rectangle.minX - label.minX) <= max(label.height * 2, 36)
                    let beside = rectangle.minX >= label.maxX - 3 &&
                        rectangle.minX - label.maxX <= max(full.width * 0.35, 90) &&
                        abs(rectangle.midY - label.midY) <= max(rectangle.height, label.height) * 0.55
                    guard below || beside else { continue }
                    let gap = below ? abs(rectangle.minY - label.maxY) : abs(rectangle.minX - label.maxX)
                    let proximity = mask.labelRectangle.map { distance(label, $0) * 0.15 } ?? 0
                    candidates.append((rectangle, label, gap + proximity))
                }
            }
            guard let best = candidates.min(by: { $0.2 < $1.2 }) else { return nil }
            return (best.0, best.1)
        }
        func revalidatedControl(near full: CGRect) -> CGRect? {
            controlRectangles.filter { rectangle in
                guard compatible(rectangle, with: full) else { return false }
                let overlap = rectangle.intersection(full)
                return !overlap.isNull && overlap.width * overlap.height >=
                    min(rectangle.width * rectangle.height, full.width * full.height) * 0.65
            }.max(by: { a, b in
                let x = a.intersection(full), y = b.intersection(full)
                return x.width * x.height < y.width * y.height
            })
        }
        var anchors = [Anchor]()
        for (index, mask) in masks.enumerated() {
            guard mask.reason == "sensitive_field", let name = mask.fieldLabel,
                  let label = mask.labelRectangle else { continue }
            let candidates = labelBoxes(name)
            if let raster = candidates.min(by: { distance($0, label) < distance($1, label) }) {
                anchors.append(Anchor(index: index, dx: raster.minX - label.minX,
                                      dy: raster.midY - label.midY))
            }
        }
        if ProcessInfo.processInfo.environment["AEVN_DEBUG_MASKS"] == "1", !masks.isEmpty {
            fputs("AEVN raster alignment: anchors=\(anchors.count) fields=\(masks.map { ($0.rectangle, $0.labelRectangle, $0.unclippedRectangle, $0.visibleRegion) })\n", stderr)
        }
        var result = masks.enumerated().map { index, mask in
            guard mask.reason == "sensitive_field" else { return mask }
            // A label translation alone cannot correct a queued stacked form
            // when AX already describes its next inline layout. Bind the
            // sensitive field to an actual control in this exact raster.
            if let (rectangle, label) = currentControl(for: mask) {
                let full = rectangle.insetBy(dx: -5, dy: -5)
                let clipped = full.intersection(mask.visibleRegion ?? CGRect(origin: .zero, size: videoSize))
                if !clipped.isNull && !clipped.isEmpty {
                    return Mask(rectangle: clipped, reason: mask.reason,
                        ownerProcessID: mask.ownerProcessID, isPassword: mask.isPassword,
                        fieldLabel: mask.fieldLabel, labelRectangle: label,
                        coordinateSpaceID: mask.coordinateSpaceID, rasterAnchored: true,
                        unclippedRectangle: full, visibleRegion: mask.visibleRegion,
                        fieldIdentity: mask.fieldIdentity, controlRasterAnchored: true)
                }
            }
            let own = anchors.first { $0.index == index }
            let nearby = anchors.filter { anchor in
                let other = masks[anchor.index]
                return other.ownerProcessID == mask.ownerProcessID &&
                    other.coordinateSpaceID == mask.coordinateSpaceID &&
                    mask.coordinateSpaceID != nil
            }
            let shift: (CGFloat, CGFloat)
            if let own { shift = (own.dx, own.dy) }
            else if let agreed = consensus(nearby) { shift = agreed }
            else { return mask }
            // Translate the full control first, then clip. Translating a
            // rectangle already cut at the video edge exposed a thin row of
            // glyphs when label alignment moved it back into the frame.
            let translated = (mask.unclippedRectangle ?? mask.rectangle)
                .offsetBy(dx: shift.0, dy: shift.1)
                .intersection(mask.visibleRegion ?? CGRect(origin: .zero, size: videoSize))
            guard !translated.isNull && !translated.isEmpty else { return mask }
            return Mask(rectangle: translated,
                        reason: mask.reason, ownerProcessID: mask.ownerProcessID,
                        isPassword: mask.isPassword, fieldLabel: mask.fieldLabel,
                        labelRectangle: mask.labelRectangle?.offsetBy(dx: shift.0, dy: shift.1),
                        coordinateSpaceID: mask.coordinateSpaceID, rasterAnchored: true,
                        unclippedRectangle: (mask.unclippedRectangle ?? mask.rectangle)
                            .offsetBy(dx: shift.0, dy: shift.1),
                        visibleRegion: mask.visibleRegion, fieldIdentity: mask.fieldIdentity)
        }
        // AX can already have dropped a control that is offscreen in its
        // newer UI state while it remains visible in this queued raster.
        // Retain its structural identity for at most two frames, and only
        // project it when current-raster labels in the same window agree on
        // motion. Clearing/navigating away with no anchors drops it at once.
        let oldAnchors = previous.enumerated().compactMap { index, mask -> Anchor? in
            guard mask.rasterAnchored, let name = mask.fieldLabel,
                  let label = mask.labelRectangle,
                  let raster = labelBoxes(name).min(by: { distance($0, label) < distance($1, label) }) else { return nil }
            return Anchor(index: index, dx: raster.minX - label.minX, dy: raster.midY - label.midY)
        }
        for mask in previous where mask.rasterAnchored && mask.inheritedFrames < 2 {
            guard let identity = mask.fieldIdentity, let window = mask.coordinateSpaceID,
                  !result.contains(where: { $0.controlRasterAnchored && $0.fieldIdentity == identity &&
                      $0.ownerProcessID == mask.ownerProcessID && $0.coordinateSpaceID == window }) else { continue }
            let own = oldAnchors.first { previous[$0.index].fieldIdentity == identity }
            let peers = oldAnchors.filter {
                previous[$0.index].ownerProcessID == mask.ownerProcessID &&
                    previous[$0.index].coordinateSpaceID == window
            }
            guard let shift = own.map({ ($0.dx, $0.dy) }) ?? consensus(peers) else { continue }
            let projected = (mask.unclippedRectangle ?? mask.rectangle).offsetBy(dx: shift.0, dy: shift.1)
            let control = revalidatedControl(near: projected)
            let full = control?.insetBy(dx: -5, dy: -5) ?? projected
            let clipped = full.intersection(mask.visibleRegion ?? CGRect(origin: .zero, size: videoSize))
            guard !clipped.isNull && !clipped.isEmpty else { continue }
            result.removeAll { (!$0.rasterAnchored || control != nil) && $0.fieldIdentity == identity &&
                $0.ownerProcessID == mask.ownerProcessID && $0.coordinateSpaceID == window }
            if result.contains(where: { $0.fieldIdentity == identity && $0.coordinateSpaceID == window &&
                abs($0.rectangle.minX - clipped.minX) < 2 && abs($0.rectangle.minY - clipped.minY) < 2 &&
                abs($0.rectangle.width - clipped.width) < 2 && abs($0.rectangle.height - clipped.height) < 2 }) { continue }
            let stillNative = masks.contains { $0.fieldIdentity == identity &&
                $0.ownerProcessID == mask.ownerProcessID && $0.coordinateSpaceID == window }
            result.append(Mask(rectangle: clipped, reason: mask.reason,
                ownerProcessID: mask.ownerProcessID, isPassword: mask.isPassword,
                fieldLabel: mask.fieldLabel,
                labelRectangle: mask.labelRectangle?.offsetBy(dx: shift.0, dy: shift.1),
                coordinateSpaceID: window, rasterAnchored: true, unclippedRectangle: full,
                visibleRegion: mask.visibleRegion, fieldIdentity: identity,
                inheritedFrames: control != nil && (stillNative || consensus(peers) != nil)
                    ? 0 : mask.inheritedFrames + 1,
                controlRasterAnchored: control != nil))
        }
        // A partially clipped AX control or imperfect raster outline can cut
        // through a glyph row. Reconcile the final field with text in this
        // exact source frame; cover the complete intersecting row rather than
        // leaving its leading characters or top pixels visible. This uses
        // geometry only, never a remembered secret or a whole-screen mask.
        return result.map { mask in
            guard mask.reason == "sensitive_field" else { return mask }
            var covered = mask.rectangle
            let viewport = mask.visibleRegion ?? CGRect(origin: .zero, size: videoSize)
            if !mask.controlRasterAnchored, let identity = mask.fieldIdentity,
               let native = masks.first(where: {
                   $0.fieldIdentity == identity && $0.ownerProcessID == mask.ownerProcessID &&
                       $0.coordinateSpaceID == mask.coordinateSpaceID
               }) {
                // Some AX providers themselves truncate a control at the
                // viewport edge. Its "unclipped" source box is then already
                // incomplete before our coordinate mapping. A complete
                // control detected in this raster takes precedence over that
                // stale clipping evidence. Translating an unconfirmed box
                // box must not move the clipped edge inside the saved frame.
                // Preserve just that edge, only while the raster field is
                // still close to that edge. Cap this guard to prevent a wide
                // input from covering a large unrelated region after motion.
                let original = native.unclippedRectangle ?? native.rectangle
                let verticalReach = min(original.height, 64)
                let horizontalReach = min(original.width, max(32, verticalReach))
                if original.maxY >= viewport.maxY && covered.maxY >= viewport.maxY - verticalReach {
                    covered = covered.union(CGRect(x: covered.minX, y: covered.minY,
                        width: covered.width, height: viewport.maxY - covered.minY))
                }
                if original.minY <= viewport.minY && covered.minY <= viewport.minY + verticalReach {
                    covered = covered.union(CGRect(x: covered.minX, y: viewport.minY,
                        width: covered.width, height: covered.maxY - viewport.minY))
                }
                if original.maxX >= viewport.maxX && covered.maxX >= viewport.maxX - horizontalReach {
                    covered = covered.union(CGRect(x: covered.minX, y: covered.minY,
                        width: viewport.maxX - covered.minX, height: covered.height))
                }
                if original.minX <= viewport.minX && covered.minX <= viewport.minX + horizontalReach {
                    covered = covered.union(CGRect(x: viewport.minX, y: covered.minY,
                        width: covered.maxX - viewport.minX, height: covered.height))
                }
            }
            for line in lines {
                guard !PrivacyRuleLibrary.isStandaloneFieldLabel(line.text) else { continue }
                let row = CGRect(x: line.box.minX * videoSize.width,
                    y: (1 - line.box.maxY) * videoSize.height,
                    width: line.box.width * videoSize.width, height: line.box.height * videoSize.height)
                let overlap = covered.intersection(row)
                guard row.width > 0, row.height > 0, !overlap.isNull,
                      row.width <= mask.rectangle.width * 1.25,
                      overlap.width >= row.width * 0.8,
                      overlap.width * overlap.height >= row.width * row.height * 0.1,
                      row.minY >= mask.rectangle.minY - row.height,
                      row.maxY <= mask.rectangle.maxY + row.height else { continue }
                covered = covered.union(row.insetBy(dx: -5, dy: -5))
            }
            covered = covered.intersection(viewport)
            return Mask(rectangle: covered, reason: mask.reason,
                ownerProcessID: mask.ownerProcessID, isPassword: mask.isPassword,
                fieldLabel: mask.fieldLabel, labelRectangle: mask.labelRectangle,
                coordinateSpaceID: mask.coordinateSpaceID, rasterAnchored: mask.rasterAnchored,
                unclippedRectangle: mask.unclippedRectangle, visibleRegion: mask.visibleRegion,
                fieldIdentity: mask.fieldIdentity, inheritedFrames: mask.inheritedFrames,
                controlRasterAnchored: mask.controlRasterAnchored)
        }
    }

    static func focusedWindowIntersectsDisplay(processID: pid_t, displayID: CGDirectDisplayID) -> Bool {
        let application = AXUIElementCreateApplication(processID)
        AXUIElementSetMessagingTimeout(application, 0.05)
        guard let window = element(application, kAXFocusedWindowAttribute as String), let bounds = frame(window) else { return false }
        let intersection = bounds.intersection(CGDisplayBounds(displayID))
        return !intersection.isNull && !intersection.isEmpty
    }

    // Only a wide, shallow region at the top of a browser can use this
    // exception. Page areas and small autofill popovers still receive their
    // normal privacy fallback when their AX tree is unavailable.
    static func isBrowserToolbar(_ rectangle: CGRect, within window: CGRect?) -> Bool {
        guard let window, window.width > 0, window.height > 0 else { return false }
        let overlap = rectangle.intersection(window)
        return !overlap.isNull &&
               rectangle.width >= window.width * 0.75 &&
               rectangle.height <= window.height * 0.18 &&
               abs(rectangle.minY - window.minY) <= window.height * 0.06 &&
               rectangle.maxY <= window.minY + window.height * 0.24
    }

    private static func focusedBrowserWindow(processID: pid_t, displayID: CGDirectDisplayID,
                                             videoSize: CGSize) -> CGRect? {
        let application = AXUIElementCreateApplication(processID)
        AXUIElementSetMessagingTimeout(application, 0.05)
        guard let window = element(application, kAXFocusedWindowAttribute as String),
              let bounds = frame(window) else { return nil }
        return map(bounds, displayID: displayID, videoSize: videoSize)
    }

    static func focusedBrowserWebArea(processID: pid_t, displayID: CGDirectDisplayID,
                                      videoSize: CGSize,
                                      excludedProcessIDs: Set<pid_t>) -> BrowserWebArea? {
        guard AXIsProcessTrusted() else { return nil }
        let application = AXUIElementCreateApplication(processID)
        AXUIElementSetMessagingTimeout(application, 0.05)
        guard let window = element(application, kAXFocusedWindowAttribute as String),
              let windowFrame = frame(window),
              !windowFrame.intersection(CGDisplayBounds(displayID)).isEmpty else { return nil }
        var pending = [window]
        var visited = Set<CFHashCode>()
        var best: CGRect?
        let deadline = ProcessInfo.processInfo.systemUptime + 0.2
        while let node = pending.popLast(), visited.count < 2000,
              ProcessInfo.processInfo.systemUptime < deadline {
            guard visited.insert(CFHash(node)).inserted else { continue }
            if string(node, kAXRoleAttribute as String) == "AXWebArea",
               let global = frame(node),
               let mapped = map(global, displayID: displayID, videoSize: videoSize),
               mapped.width >= videoSize.width * 0.25,
               mapped.height >= videoSize.height * 0.2,
               best == nil || mapped.width * mapped.height > best!.width * best!.height {
                best = mapped
            }
            if let children = elements(node, kAXChildrenAttribute as String) {
                pending.append(contentsOf: children)
            }
        }
        guard let webArea = best,
              let windows = CGWindowListCopyWindowInfo(
                [.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else { return nil }
        var occluders = [CGRect]()
        var foundFocusedWindow = false
        // CGWindowList is front-to-back. Only geometry above the focused
        // browser can cover its web area in the desktop frame.
        for info in windows {
            guard let pid = info[kCGWindowOwnerPID as String] as? Int32,
                  let layer = info[kCGWindowLayer as String] as? Int,
                  layer >= 0, layer < 25,
                  let bounds = info[kCGWindowBounds as String] as? [String: Any],
                  let global = CGRect(dictionaryRepresentation: bounds as CFDictionary),
                  let mapped = map(global, displayID: displayID, videoSize: videoSize) else { continue }
            if pid == processID &&
                abs(global.minX - windowFrame.minX) < 8 &&
                abs(global.minY - windowFrame.minY) < 8 &&
                abs(global.width - windowFrame.width) < 12 &&
                abs(global.height - windowFrame.height) < 12 {
                foundFocusedWindow = true
                break
            }
            if pid != getpid(), !excludedProcessIDs.contains(pid),
               (info[kCGWindowAlpha as String] as? Double ?? 1) >= 0.99 {
                occluders.append(mapped)
            }
        }
        guard foundFocusedWindow else { return nil }
        let visible = subtract(webArea, coveredBy: occluders)
        guard !visible.isEmpty else { return nil }
        return BrowserWebArea(bounds: webArea, visibleRegions: visible)
    }

    private static func string(_ element: AXUIElement, _ name: String) -> String? {
        var value: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success else { return nil }
        return value as? String
    }

    private static func element(_ parent: AXUIElement, _ name: String) -> AXUIElement? {
        var value: CFTypeRef?
        guard AXUIElementCopyAttributeValue(parent, name as CFString, &value) == .success,
              let value, CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
        return (value as! AXUIElement)
    }

    private static func elements(_ parent: AXUIElement, _ name: String) -> [AXUIElement]? {
        var value: CFTypeRef?
        let result = AXUIElementCopyAttributeValue(parent, name as CFString, &value)
        if result == .noValue { return [] }
        guard result == .success, let value, let array = value as? [AXUIElement] else { return nil }
        return array
    }

    private static func frame(_ element: AXUIElement) -> CGRect? {
        var position: CFTypeRef?
        var size: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, kAXPositionAttribute as CFString, &position) == .success,
              AXUIElementCopyAttributeValue(element, kAXSizeAttribute as CFString, &size) == .success,
              let position, let size,
              CFGetTypeID(position) == AXValueGetTypeID(),
              CFGetTypeID(size) == AXValueGetTypeID() else { return nil }
        var point = CGPoint.zero
        var dimensions = CGSize.zero
        guard AXValueGetValue(position as! AXValue, .cgPoint, &point),
              AXValueGetValue(size as! AXValue, .cgSize, &dimensions),
              dimensions.width > 0, dimensions.height > 0 else { return nil }
        return CGRect(origin: point, size: dimensions)
    }

    static func map(_ global: CGRect, displayID: CGDirectDisplayID,
                    videoSize: CGSize, clipToVideo: Bool = true) -> CGRect? {
        let display = CGDisplayBounds(displayID)
        guard display.width > 0, display.height > 0,
              videoSize.width > 0, videoSize.height > 0 else { return nil }
        // ScreenCaptureKit preserves aspect ratio, including letterboxing.
        // The old stretch mapping put masks beside fields on laptop displays.
        let scale = min(videoSize.width / display.width, videoSize.height / display.height)
        let offset = CGPoint(x: (videoSize.width - display.width * scale) / 2,
                             y: (videoSize.height - display.height * scale) / 2)
        let result = CGRect(x: offset.x + (global.minX - display.minX) * scale,
                            y: offset.y + (global.minY - display.minY) * scale,
                            width: global.width * scale, height: global.height * scale)
        let clipped = clipToVideo ? result.intersection(CGRect(origin: .zero, size: videoSize)) : result
        return clipped.isNull || clipped.isEmpty ? nil : clipped
    }

    static func subtract(_ rectangle: CGRect, coveredBy occluders: [CGRect]) -> [CGRect] {
        var pieces = [rectangle]
        for other in occluders {
            pieces = pieces.flatMap { piece -> [CGRect] in
                let cut = piece.intersection(other)
                if cut.isNull || cut.isEmpty { return [piece] }
                return [CGRect(x: piece.minX, y: piece.minY, width: piece.width, height: cut.minY - piece.minY),
                        CGRect(x: piece.minX, y: cut.maxY, width: piece.width, height: piece.maxY - cut.maxY),
                        CGRect(x: piece.minX, y: cut.minY, width: cut.minX - piece.minX, height: cut.height),
                        CGRect(x: cut.maxX, y: cut.minY, width: piece.maxX - cut.maxX, height: cut.height)]
                    .filter { $0.width > 0 && $0.height > 0 }
            }
        }
        return pieces
    }

    static func sweptMasks(_ before: [CGRect], _ after: [CGRect]) -> [CGRect] {
        if before == after { return after }
        // AX is read after ScreenCaptureKit delivers the raster. A field can
        // move between those two moments. Cover the path with field-sized
        // footprints; the bounding rectangle needlessly hides unrelated UI
        // whenever movement has both a horizontal and vertical component.
        if before.count == after.count && before.allSatisfy(after.contains) { return after }
        var remaining = after
        var result = [CGRect]()
        for old in before {
            let match = remaining.enumerated()
                .filter { nearby(old, $0.element) }
                .min { distance(old, $0.element) < distance(old, $1.element) }
            if let match {
                result.append(contentsOf: motionCorridor(old, remaining.remove(at: match.offset)))
            } else {
                result.append(old)
            }
        }
        return result + remaining
    }

    private static func motionCorridor(_ first: CGRect, _ second: CGRect) -> [CGRect] {
        let combined = first.union(second)
        let largestArea = max(first.width * first.height, second.width * second.height)
        if combined.width * combined.height <= largestArea * 1.6 { return [combined] }
        let xSteps = abs(first.midX - second.midX) / max(first.width, second.width)
        let ySteps = abs(first.midY - second.midY) / max(first.height, second.height)
        let steps = Int(ceil(max(xSteps, ySteps))) + 1
        // A pathological jump still fails closed without an unprotected gap.
        if steps > 32 { return [combined] }
        return (0...steps).map { step in
            let progress = CGFloat(step) / CGFloat(steps)
            return CGRect(x: first.minX + (second.minX - first.minX) * progress,
                          y: first.minY + (second.minY - first.minY) * progress,
                          width: first.width + (second.width - first.width) * progress,
                          height: first.height + (second.height - first.height) * progress)
        }
    }

    private static func nearby(_ first: CGRect, _ second: CGRect) -> Bool {
        guard first.width > 0, first.height > 0, second.width > 0, second.height > 0 else { return false }
        let widthRatio = first.width / second.width
        let heightRatio = first.height / second.height
        guard (0.6...1.4).contains(widthRatio), (0.6...1.4).contains(heightRatio) else { return false }
        let swept = first.union(second)
        let largestArea = max(first.width * first.height, second.width * second.height)
        return swept.width * swept.height <= largestArea * 10
    }

    private static func distance(_ first: CGRect, _ second: CGRect) -> CGFloat {
        abs(first.midX - second.midX) + abs(first.midY - second.midY)
    }

    static func outside(_ window: CGRect, videoSize: CGSize) -> [CGRect] {
        let bounds = CGRect(origin: .zero, size: videoSize)
        let box = window.intersection(bounds)
        guard !box.isNull else { return [bounds] }
        return [
            CGRect(x: 0, y: 0, width: bounds.width, height: box.minY),
            CGRect(x: 0, y: box.maxY, width: bounds.width, height: bounds.height - box.maxY),
            CGRect(x: 0, y: box.minY, width: box.minX, height: box.height),
            CGRect(x: box.maxX, y: box.minY, width: bounds.width - box.maxX, height: box.height)
        ].filter { $0.width > 0 && $0.height > 0 }
    }
}
