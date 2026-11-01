import Foundation

enum SessionRetention {
    static let days = 30
    private static let eventFiles: Set<String> = [
        "manifest.json", "events.jsonl", "safe-observations.jsonl", "browser-events.jsonl"
    ]
    private static let protectedVideoFiles = eventFiles.union(["protected-recording.mov"])

    @discardableResult
    static func pruneCompletedEventSessions(in root: URL, now: Date = Date()) throws -> Int {
        let manager = FileManager.default
        let cutoff = now.addingTimeInterval(-Double(days) * 24 * 60 * 60)
        let rootURL = root.resolvingSymlinksInPath().standardizedFileURL
        guard manager.fileExists(atPath: rootURL.path) else { return 0 }
        var removed = 0
        for directory in try manager.contentsOfDirectory(
            at: rootURL, includingPropertiesForKeys: [.isDirectoryKey, .isSymbolicLinkKey], options: []
        ) {
            let properties = try directory.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
            guard properties.isDirectory == true, properties.isSymbolicLink != true,
                  directory.deletingLastPathComponent().standardizedFileURL == rootURL else { continue }
            let entries = try manager.contentsOfDirectory(
                at: directory, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey], options: []
            )
            let names = Set(entries.map(\.lastPathComponent))
            guard names == eventFiles || names == protectedVideoFiles,
                  try entries.allSatisfy({ entry in
                      let values = try entry.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
                      return values.isRegularFile == true && values.isSymbolicLink != true
                  }),
                  let data = try? Data(contentsOf: directory.appendingPathComponent("manifest.json")),
                  let manifest = try? JSONCoding.decoder.decode(SessionManifest.self, from: data),
                  (manifest.status == "complete" || manifest.status == "privacy_review_failed"),
                  ((manifest.captureMode == "event_only" && names == eventFiles && manifest.videoChunks.isEmpty) ||
                   (manifest.captureMode == "redacted_video" && names == protectedVideoFiles &&
                    manifest.videoChunks == ["protected-recording.mov"] &&
                    (manifest.privacyReviewedAt != nil || manifest.status == "privacy_review_failed"))),
                  manifest.eventFile == "events.jsonl",
                  manifest.safeObservationFile == "safe-observations.jsonl",
                  manifest.browserEventFile == "browser-events.jsonl",
                  let endedAt = manifest.endedAt, endedAt < cutoff else { continue }
            try manager.removeItem(at: directory)
            removed += 1
        }
        return removed
    }

    static func selfTest() throws {
        let manager = FileManager.default
        let root = manager.temporaryDirectory.appendingPathComponent("aevn-retention-\(UUID().uuidString)")
        try manager.createDirectory(at: root, withIntermediateDirectories: true)
        defer { try? manager.removeItem(at: root) }
        let now = Date()
        for (name, mode, age, extraFile) in [
            ("expired-event", "event_only", 31, false),
            ("recent-event", "event_only", 29, false),
            ("legacy-video", "video", 60, false),
            ("event-with-extra-file", "event_only", 60, true),
            ("expired-protected-video", "redacted_video", 31, false),
            ("recent-protected-video", "redacted_video", 29, false)
        ] {
            let directory = root.appendingPathComponent(name)
            try manager.createDirectory(at: directory, withIntermediateDirectories: true)
            let expected = mode == "redacted_video" ? protectedVideoFiles : eventFiles
            for file in expected where file != "manifest.json" {
                try Data().write(to: directory.appendingPathComponent(file))
            }
            if extraFile { try Data().write(to: directory.appendingPathComponent("notes.md")) }
            let manifest = SessionManifest(
                schemaVersion: "1.2", captureMode: mode,
                safeObservationFile: "safe-observations.jsonl", browserEventFile: "browser-events.jsonl",
                sessionID: UUID().uuidString, startedAt: now.addingTimeInterval(-Double(age) * 86_400 - 60),
                endedAt: now.addingTimeInterval(-Double(age) * 86_400), hostName: "redacted",
                operatingSystem: "test", configuration: ObserverConfiguration(
                    requestedDurationSeconds: nil, framesPerSecond: 1, averageBitrate: 0,
                    chunkDurationSeconds: 0, displayID: 0, displayIDs: nil
                ), permissions: PermissionState(screenRecording: true, accessibility: false),
                videoChunks: mode == "redacted_video" ? ["protected-recording.mov"] : [],
                eventFile: "events.jsonl", status: "complete", error: nil,
                privacyReviewedAt: mode == "redacted_video" ? now : nil
            )
            try JSONCoding.encoder.encode(manifest).write(to: directory.appendingPathComponent("manifest.json"))
        }
        let failedDirectory = root.appendingPathComponent("expired-failed-video")
        try manager.copyItem(at: root.appendingPathComponent("expired-protected-video"),
                             to: failedDirectory)
        let failedManifestURL = failedDirectory.appendingPathComponent("manifest.json")
        var failedManifest = try JSONCoding.decoder.decode(SessionManifest.self,
                                                            from: Data(contentsOf: failedManifestURL))
        failedManifest.status = "privacy_review_failed"
        failedManifest.privacyReviewedAt = nil
        try JSONCoding.encoder.encode(failedManifest).write(to: failedManifestURL)
        let count = try pruneCompletedEventSessions(in: root, now: now)
        guard count == 3,
              !manager.fileExists(atPath: root.appendingPathComponent("expired-event").path),
              manager.fileExists(atPath: root.appendingPathComponent("recent-event").path),
              manager.fileExists(atPath: root.appendingPathComponent("legacy-video").path),
              manager.fileExists(atPath: root.appendingPathComponent("event-with-extra-file").path),
              !manager.fileExists(atPath: root.appendingPathComponent("expired-protected-video").path),
              !manager.fileExists(atPath: failedDirectory.path),
              manager.fileExists(atPath: root.appendingPathComponent("recent-protected-video").path) else {
            throw NSError(domain: "AEVNRetentionSelfTest", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "Retention selection was unsafe"])
        }
    }
}
