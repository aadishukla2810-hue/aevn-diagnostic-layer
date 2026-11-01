import Foundation

// A second, deterministic boundary between a completed local session and any
// future workflow processor. Invalid or sensitive event lines are removed;
// sessions are never marked complete when the audit cannot finish.
enum SessionPrivacyAudit {
    struct Result {
        let retained: Int
        let removed: Int
    }

    private static let files: [(String, Set<String>, Set<String>)] = [
        ("events.jsonl",
         ["schemaVersion", "eventID", "sessionID", "timestamp", "monotonicSeconds", "type",
          "bundleIdentifier", "isIdle", "idleSeconds", "displayID", "pauseReason"],
         ["schemaVersion", "eventID", "sessionID", "timestamp", "monotonicSeconds", "type", "isIdle", "idleSeconds"]),
        ("safe-observations.jsonl",
         ["schemaVersion", "observationID", "sessionID", "timestamp", "sessionOffsetSeconds",
          "type", "category", "displayID", "privacyReason", "captureSource", "maskedFraction", "maskCount"],
         ["schemaVersion", "observationID", "sessionID", "timestamp", "sessionOffsetSeconds", "type", "displayID"]),
        ("browser-events.jsonl",
         ["schemaVersion", "observationID", "sessionID", "timestamp", "sessionOffsetSeconds",
          "type", "source", "siteHost", "action", "objectCategory", "verb", "control"],
         ["schemaVersion", "observationID", "sessionID", "timestamp", "sessionOffsetSeconds",
          "type", "source", "siteHost", "action", "objectCategory", "verb", "control"])
    ]
    private static let activityTypes: Set<String> = [
        "recording_paused", "recording_resumed", "privacy_suppressed",
        "display_context_changed", "activity_heartbeat", "foreground_context_changed"
    ]
    private static let screenTypes: Set<String> = [
        "privacy_suppressed", "screen_category", "frame_privacy", "capture_gap"
    ]
    private static let frameReasons: Set<String> = [
        "recording_start_placeholder", "recording_end_placeholder", "browser_tab_only",
        "browser_masked_region", "clear_desktop", "foreground_changed",
        "accessibility_unavailable", "inspection_failed", "sensitive_field",
        "opaque_canvas", "unmatched_window", "empty_accessibility_tree",
        "unavailable_accessibility_tree", "inspection_limit", "excluded_app_window",
        "mask_motion_guard", "browser_native_ocr_fallback", "native_raster_aligned", "large_region_masked",
        "ocr_secret_text", "large_mask_held", "large_browser_region", "no_safe_frame_yet",
        "browser_geometry_unavailable",
        "recording_end_hold"
    ]
    private static let gapReasons: Set<String> = [
        "display_switching", "foreground_changed", "writer_backpressure", "no_safe_frame_yet"
    ]
    private static let screenCategories: Set<String> = [
        "invoice_view", "purchase_order_view", "return_view", "inventory_view",
        "quote_view", "schedule_view", "order_view", "general_work_view"
    ]
    private static let actions: Set<String> = ["page_view", "control_activated", "form_submitted", "field_changed"]
    private static let controls: Set<String> = ["navigation", "button", "link", "form", "field"]
    private static let objects: Set<String> = [
        "invoice", "purchase_order", "order", "inventory", "return", "quote", "schedule",
        "customer", "project", "task", "report", "expense", "payment", "shipment",
        "document", "workflow", "unknown"
    ]
    private static let verbs: Set<String> = [
        "view", "create", "edit", "save", "submit", "approve", "reject", "send",
        "search", "filter", "upload", "download", "delete", "assign", "complete", "unknown"
    ]

    static func scrub(directory: URL, sessionID: String) throws -> Result {
        var retained = 0
        var removed = 0
        for (name, allowed, required) in files {
            let url = directory.appendingPathComponent(name)
            let properties = try url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
            guard properties.isRegularFile == true, properties.isSymbolicLink != true,
                  (properties.fileSize ?? Int.max) <= 16_000_000 else {
                throw AuditError.invalidFile(name)
            }
            let input = try Data(contentsOf: url)
            guard let text = String(data: input, encoding: .utf8) else { throw AuditError.invalidFile(name) }
            var clean = Data()
            for line in text.split(separator: "\n", omittingEmptySubsequences: true) {
                guard line.utf8.count <= 4_096,
                      let data = line.data(using: .utf8),
                      let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      valid(object, name: name, allowed: allowed, required: required, sessionID: sessionID) else {
                    removed += 1
                    continue
                }
                clean.append(data)
                clean.append(0x0A)
                retained += 1
            }
            try clean.write(to: url, options: .atomic)
            try FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o600)], ofItemAtPath: url.path)
        }
        return Result(retained: retained, removed: removed)
    }

    private static func valid(_ event: [String: Any], name: String, allowed: Set<String>,
                              required: Set<String>, sessionID: String) -> Bool {
        let keys = Set(event.keys)
        guard keys.isSubset(of: allowed), required.isSubset(of: keys),
              event["sessionID"] as? String == sessionID,
              event["schemaVersion"] as? String == "1.0" else { return false }
        for (key, value) in event {
            guard value is String || value is NSNumber || value is NSNull else { return false }
            if let text = value as? String,
               (text.count > 253 ||
                (key != "privacyReason" && PrivacyTextClassifier.isSensitive([text]))) { return false }
        }
        switch name {
        case "events.jsonl":
            guard let type = event["type"] as? String, activityTypes.contains(type),
                  event["isIdle"] is Bool, event["monotonicSeconds"] is NSNumber,
                  event["idleSeconds"] is NSNumber else { return false }
            if let bundle = event["bundleIdentifier"] as? String,
               PrivacyCapturePolicy.isExcluded(bundle) { return false }
            return event["windowTitle"] == nil && event["applicationName"] == nil
        case "safe-observations.jsonl":
            guard let type = event["type"] as? String, screenTypes.contains(type),
                  event["sessionOffsetSeconds"] is NSNumber, event["displayID"] is NSNumber else { return false }
            if type == "capture_gap" {
                guard event["category"] == nil,
                      let reason = event["privacyReason"] as? String, gapReasons.contains(reason),
                      event["captureSource"] == nil, event["maskedFraction"] == nil,
                      event["maskCount"] == nil else { return false }
                return true
            }
            if type == "frame_privacy" {
                guard event["category"] == nil,
                      let reason = event["privacyReason"] as? String, frameReasons.contains(reason),
                      let source = event["captureSource"] as? String,
                      ["desktop", "browser_tab", "held_frame", "system"].contains(source),
                      let fraction = event["maskedFraction"] as? Double,
                      fraction.isFinite && (0...1).contains(fraction),
                      let count = event["maskCount"] as? Int,
                      (0...5000).contains(count) else { return false }
                return true
            }
            if event["captureSource"] != nil || event["maskedFraction"] != nil || event["maskCount"] != nil {
                return false
            }
            if let reason = event["privacyReason"] as? String,
               !["browser_frame_unavailable", "foreground_changed", "accessibility_unavailable",
                 "inspection_failed", "secret_region_masked", "large_mask_held",
                 "large_browser_region", "browser_geometry_unavailable"].contains(reason) { return false }
            if type == "screen_category" {
                guard let category = event["category"] as? String,
                      screenCategories.contains(category) else { return false }
            } else if event["category"] != nil { return false }
            return true
        case "browser-events.jsonl":
            guard event["type"] as? String == "browser_action",
                  event["source"] as? String == "approved_browser",
                  let host = event["siteHost"] as? String,
                  host.range(of: "^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$", options: .regularExpression) != nil,
                  let action = event["action"] as? String, actions.contains(action),
                  let control = event["control"] as? String, controls.contains(control),
                  let object = event["objectCategory"] as? String, objects.contains(object),
                  let verb = event["verb"] as? String, verbs.contains(verb) else { return false }
            return true
        default: return false
        }
    }

    enum AuditError: LocalizedError {
        case invalidFile(String)
        var errorDescription: String? {
            switch self { case .invalidFile(let name): "Privacy review could not safely read \(name)" }
        }
    }

    static func selfTest() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("aevn-privacy-audit-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        let sessionID = UUID().uuidString
        let safe: [String: Any] = [
            "schemaVersion": "1.0", "eventID": UUID().uuidString, "sessionID": sessionID,
            "timestamp": "2026-10-06T00:00:00Z", "monotonicSeconds": 1,
            "type": "foreground_context_changed", "isIdle": false, "idleSeconds": 0
        ]
        var leaking = safe
        leaking["bundleIdentifier"] = "com.example.sk-abcdefghijklmnopqrstuv"
        var unexpected = safe
        unexpected["windowTitle"] = "Private customer note"
        let eventLines = try [safe, leaking, unexpected].map {
            try JSONSerialization.data(withJSONObject: $0) + Data([0x0A])
        }
        try eventLines.reduce(into: Data()) { $0.append($1) }
            .write(to: directory.appendingPathComponent("events.jsonl"))
        let frame: [String: Any] = [
            "schemaVersion": "1.0", "observationID": UUID().uuidString,
            "sessionID": sessionID, "timestamp": "2026-10-06T00:00:01Z",
            "sessionOffsetSeconds": 1, "type": "frame_privacy", "displayID": 1,
            "privacyReason": "sensitive_field", "captureSource": "desktop",
            "maskedFraction": 0.02, "maskCount": 1
        ]
        var leakingFrame = frame
        leakingFrame["privacyReason"] = "password sk-abcdefghijklmnopqrstuv"
        var ocrFrame = frame
        ocrFrame["observationID"] = UUID().uuidString
        ocrFrame["privacyReason"] = "ocr_secret_text"
        var alignedFrame = frame
        alignedFrame["observationID"] = UUID().uuidString
        alignedFrame["privacyReason"] = "native_raster_aligned"
        var maskedEvent = frame
        maskedEvent["observationID"] = UUID().uuidString
        maskedEvent["type"] = "privacy_suppressed"
        maskedEvent["privacyReason"] = "secret_region_masked"
        maskedEvent.removeValue(forKey: "captureSource")
        maskedEvent.removeValue(forKey: "maskedFraction")
        maskedEvent.removeValue(forKey: "maskCount")
        var placeholderFrame = frame
        placeholderFrame["observationID"] = UUID().uuidString
        placeholderFrame["privacyReason"] = "recording_start_placeholder"
        placeholderFrame["captureSource"] = "system"
        placeholderFrame["maskedFraction"] = 1.0
        var heldFrame = frame
        heldFrame["observationID"] = UUID().uuidString
        heldFrame["captureSource"] = "held_frame"
        heldFrame["privacyReason"] = "large_mask_held"
        heldFrame["maskedFraction"] = 0.7
        var browserHold = heldFrame
        browserHold["observationID"] = UUID().uuidString
        browserHold["privacyReason"] = "browser_geometry_unavailable"
        var gap = frame
        gap["observationID"] = UUID().uuidString
        gap["type"] = "capture_gap"
        gap["privacyReason"] = "display_switching"
        gap.removeValue(forKey: "captureSource")
        gap.removeValue(forKey: "maskedFraction")
        gap.removeValue(forKey: "maskCount")
        let frameLines = try [frame, ocrFrame, alignedFrame, maskedEvent,
                              placeholderFrame, heldFrame, browserHold, gap, leakingFrame].map {
            try JSONSerialization.data(withJSONObject: $0) + Data([0x0A])
        }
        try frameLines.reduce(into: Data()) { $0.append($1) }
            .write(to: directory.appendingPathComponent("safe-observations.jsonl"))
        try Data().write(to: directory.appendingPathComponent("browser-events.jsonl"))
        let result = try scrub(directory: directory, sessionID: sessionID)
        let output = try Data(contentsOf: directory.appendingPathComponent("events.jsonl"))
        let reviewedFrames = try Data(contentsOf: directory.appendingPathComponent("safe-observations.jsonl"))
        guard result.retained == 9, result.removed == 3,
              let text = String(data: output, encoding: .utf8),
              let frameText = String(data: reviewedFrames, encoding: .utf8),
              frameText.contains("sensitive_field"), frameText.contains("ocr_secret_text"),
              frameText.contains("native_raster_aligned"),
              frameText.contains("secret_region_masked"),
              !frameText.contains("sk-abcdefghijklmnopqrstuv"),
              !text.contains("password"), !text.contains("sk-abcdefghijklmnopqrstuv") else {
            throw AuditError.invalidFile("self-test")
        }
    }
}
