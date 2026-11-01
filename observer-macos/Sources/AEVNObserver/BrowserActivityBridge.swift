import AppKit
import Darwin
import Foundation

private struct BrowserActivityObservation: Encodable {
    let schemaVersion = "1.0"
    let observationID = UUID().uuidString
    let sessionID: String
    let timestamp = Date()
    let sessionOffsetSeconds: Double
    let type = "browser_action"
    let source = "approved_browser"
    let siteHost: String
    let action: String
    let objectCategory: String
    let verb: String
    let control: String
}

enum BrowserActivityBridge {
    static let extensionID = "hdkgnnlpodbnpkpdljagiliaceombbko"
    static let firefoxExtensionID = "workflow-signals@aevn.ai"
    private static let hostName = "io.aevn.recorder"
    private static let actions: Set<String> = ["page_view", "control_activated", "form_submitted", "field_changed"]
    private static let controls: Set<String> = ["navigation", "button", "link", "form", "field"]
    private static let objects: Set<String> = [
        "invoice", "purchase_order", "order", "inventory", "return", "quote",
        "schedule", "customer", "project", "task", "report", "expense",
        "payment", "shipment", "document", "workflow", "unknown"
    ]
    private static let verbs: Set<String> = [
        "view", "create", "edit", "save", "submit", "approve", "reject", "send",
        "search", "filter", "upload", "download", "delete", "assign", "complete", "unknown"
    ]
    private static let supportRoot = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/AEVN Recorder", isDirectory: true)

    // Each browser uses its own native-host directory. Registration grants
    // access only to our fixed extension ID, never to arbitrary web pages.
    static func registerBrowserHosts(executableURL: URL) throws {
        let chromiumManifest: [String: Any] = [
            "name": hostName,
            "description": "AEVN privacy-filtered workflow signals",
            "path": executableURL.path,
            "type": "stdio",
            "allowed_origins": ["chrome-extension://\(extensionID)/"]
        ]
        let firefoxManifest: [String: Any] = [
            "name": hostName,
            "description": "AEVN privacy-filtered workflow signals",
            "path": executableURL.path,
            "type": "stdio",
            "allowed_extensions": [firefoxExtensionID]
        ]
        let home = FileManager.default.homeDirectoryForCurrentUser
        for relativePath in [
            "Library/Application Support/Google/Chrome/NativeMessagingHosts",
            "Library/Application Support/Arc/User Data/NativeMessagingHosts",
            "Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts",
            "Library/Application Support/Comet/NativeMessagingHosts"
        ] {
            try writeHostManifest(chromiumManifest, at: home.appendingPathComponent(relativePath, isDirectory: true))
        }
        try writeHostManifest(firefoxManifest, at: home.appendingPathComponent(
            "Library/Application Support/Mozilla/NativeMessagingHosts", isDirectory: true))
    }

    private static func writeHostManifest(_ manifest: [String: Any], at directory: URL) throws {
        let data = try JSONSerialization.data(withJSONObject: manifest, options: [.prettyPrinted, .sortedKeys])
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let manifestURL = directory.appendingPathComponent("\(hostName).json")
        try data.write(to: manifestURL, options: .atomic)
        try FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o600)], ofItemAtPath: manifestURL.path)
    }

    static func authorizedCaller(_ arguments: [String]) -> Bool {
        if arguments == ["chrome-extension://\(extensionID)/"] { return true }
        let firefoxManifest = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(
            "Library/Application Support/Mozilla/NativeMessagingHosts/\(hostName).json")
        return arguments == [firefoxManifest.path, firefoxExtensionID]
    }

    static func runNativeHost(arguments: [String]) {
        let input = FileHandle.standardInput
        let output = FileHandle.standardOutput
        guard authorizedCaller(arguments),
              let header = readExactly(4, from: input) else {
            send(["ok": false, "reason": "unauthorized"], to: output)
            return
        }
        let size = header.enumerated().reduce(UInt32(0)) { result, part in
            result | (UInt32(part.element) << (part.offset * 8))
        }
        guard size > 0, size <= 8_500_000,
              let data = readExactly(Int(size), from: input),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let kind = object["kind"] as? String else {
            send(["ok": false, "reason": "invalid_message"], to: output)
            return
        }
        if kind == "ping" && Set(object.keys) == ["kind"] {
            send(["ok": true, "recording": activeSession() != nil], to: output)
            return
        }
        if kind == "clear_frame", Set(object.keys) == ["kind", "at"],
           let milliseconds = object["at"] as? Int64 {
            send(["ok": BrowserFrameBridge.clear(at: milliseconds)], to: output)
            return
        }
        if kind == "frame" {
            guard let (_, manifest) = activeSession() else {
                send(["ok": false, "reason": "not_recording"], to: output)
                return
            }
            send(["ok": BrowserFrameBridge.receive(object, sessionID: manifest.sessionID,
                                                   stillActive: { activeSession()?.1.sessionID == manifest.sessionID })],
                 to: output)
            return
        }
        guard kind == "event", let validated = validate(object) else {
            send(["ok": false, "reason": "invalid_event"], to: output)
            return
        }
        guard let (directory, manifest) = activeSession() else {
            send(["ok": false, "reason": "not_recording"], to: output)
            return
        }
        let observation = BrowserActivityObservation(
            sessionID: manifest.sessionID,
            sessionOffsetSeconds: max(0, Date().timeIntervalSince(manifest.startedAt)),
            siteHost: validated.siteHost,
            action: validated.action,
            objectCategory: validated.object,
            verb: validated.verb,
            control: validated.control
        )
        let file = directory.appendingPathComponent("browser-events.jsonl")
        guard let line = try? JSONCoding.lineEncoder.encode(observation) else {
            send(["ok": false, "reason": "encoding_failed"], to: output)
            return
        }
        let descriptor = open(file.path, O_WRONLY | O_APPEND | O_NOFOLLOW)
        guard descriptor >= 0 else {
            send(["ok": false, "reason": "event_file_unavailable"], to: output)
            return
        }
        defer { close(descriptor) }
        guard flock(descriptor, LOCK_EX) == 0 else {
            send(["ok": false, "reason": "event_file_unavailable"], to: output)
            return
        }
        defer { flock(descriptor, LOCK_UN) }
        let bytes = line + Data([0x0A])
        let written = bytes.withUnsafeBytes { buffer -> Bool in
            guard let base = buffer.baseAddress else { return false }
            var offset = 0
            while offset < bytes.count {
                let count = write(descriptor, base.advanced(by: offset), bytes.count - offset)
                if count <= 0 { return false }
                offset += count
            }
            return true
        }
        send(["ok": written], to: output)
    }

    private struct ValidEvent {
        let siteHost: String
        let action: String
        let object: String
        let verb: String
        let control: String
    }

    private static func validate(_ value: [String: Any]) -> ValidEvent? {
        guard Set(value.keys) == ["version", "kind", "siteHost", "action", "control", "object", "verb"],
              value["version"] as? Int == 1,
              let host = value["siteHost"] as? String,
              let action = value["action"] as? String,
              let control = value["control"] as? String,
              let object = value["object"] as? String,
              let verb = value["verb"] as? String,
              host.count <= 253,
              host.range(of: "^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$", options: .regularExpression) != nil,
              actions.contains(action), controls.contains(control), objects.contains(object), verbs.contains(verb) else { return nil }
        return ValidEvent(siteHost: host, action: action, object: object, verb: verb, control: control)
    }

    private static func activeSession() -> (URL, SessionManifest)? {
        let appStateURL = supportRoot.appendingPathComponent("recorder-state.json")
        let statusURL = supportRoot.appendingPathComponent("active-session.txt")
        guard let appStateData = try? Data(contentsOf: appStateURL),
              let state = try? JSONSerialization.jsonObject(with: appStateData) as? [String: Any],
              state["status"] as? String == "recording",
              let path = try? String(contentsOf: statusURL, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines),
              !path.isEmpty else { return nil }
        let root = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("AEVN-Sessions", isDirectory: true)
            .resolvingSymlinksInPath().standardizedFileURL
        let directory = URL(fileURLWithPath: path, isDirectory: true).resolvingSymlinksInPath().standardizedFileURL
        guard directory.deletingLastPathComponent() == root,
              let manifest = try? JSONCoding.decoder.decode(SessionManifest.self,
                        from: Data(contentsOf: directory.appendingPathComponent("manifest.json"))),
              manifest.status == "recording",
              ["event_only", "redacted_video"].contains(manifest.captureMode ?? ""),
              manifest.browserEventFile == "browser-events.jsonl",
              let pidText = try? String(contentsOf: directory.appendingPathComponent("recording.pid"), encoding: .utf8),
              let pid = Int32(pidText.trimmingCharacters(in: .whitespacesAndNewlines)),
              pid > 0, kill(pid, 0) == 0 else { return nil }
        return (directory, manifest)
    }

    private static func readExactly(_ count: Int, from input: FileHandle) -> Data? {
        var result = Data()
        while result.count < count {
            let chunk = input.readData(ofLength: count - result.count)
            if chunk.isEmpty { return nil }
            result.append(chunk)
        }
        return result
    }

    private static func send(_ message: [String: Any], to output: FileHandle) {
        guard let data = try? JSONSerialization.data(withJSONObject: message), data.count <= 4_096 else { return }
        var length = UInt32(data.count).littleEndian
        output.write(Data(bytes: &length, count: 4))
        output.write(data)
    }
}
