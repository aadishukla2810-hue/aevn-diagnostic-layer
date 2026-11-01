import AppKit
import ApplicationServices
import CoreGraphics
import CoreVideo
import Darwin
import Foundation
import ScreenCaptureKit

struct CLIOptions {
    var durationSeconds: Int?
    var outputRoot: URL
    var framesPerSecond = RecordedVideoFormat.framesPerSecond
    var averageBitrate = RecordedVideoFormat.averageBitrate
    var chunkDurationSeconds = 300
    var controlFile: URL?
    var pauseFile: URL?
    var statusFile: URL?
    var fixedDisplayID: UInt32? = nil

    static func parse(_ arguments: [String]) throws -> CLIOptions {
        var options = CLIOptions(
            durationSeconds: nil,
            outputRoot: FileManager.default.homeDirectoryForCurrentUser
                .appendingPathComponent("AEVN-Sessions", isDirectory: true)
        )
        var index = 0
        while index < arguments.count {
            switch arguments[index] {
            case "--display-id":
                index += 1
                guard index < arguments.count, let value = UInt32(arguments[index]) else { throw CLIError("--display-id requires a display ID") }
                options.fixedDisplayID = value
            case "--minutes":
                index += 1
                guard index < arguments.count, let minutes = Double(arguments[index]), minutes > 0 else {
                    throw CLIError("--minutes requires a positive number")
                }
                options.durationSeconds = Int(minutes * 60)
            case "--output":
                index += 1
                guard index < arguments.count else { throw CLIError("--output requires a path") }
                options.outputRoot = URL(fileURLWithPath: NSString(string: arguments[index]).expandingTildeInPath)
            case "--fps":
                index += 1
                guard index < arguments.count, let fps = Int(arguments[index]), (1...10).contains(fps) else {
                    throw CLIError("--fps must be between 1 and 10")
                }
                options.framesPerSecond = fps
            case "--bitrate":
                index += 1
                guard index < arguments.count, let bitrate = Int(arguments[index]), bitrate >= 100_000 else {
                    throw CLIError("--bitrate must be at least 100000")
                }
                options.averageBitrate = bitrate
            case "--chunk-seconds":
                index += 1
                guard index < arguments.count, let seconds = Int(arguments[index]), seconds >= 10 else {
                    throw CLIError("--chunk-seconds must be at least 10")
                }
                options.chunkDurationSeconds = seconds
            case "--control-file":
                index += 1
                guard index < arguments.count else { throw CLIError("--control-file requires a path") }
                options.controlFile = URL(fileURLWithPath: NSString(string: arguments[index]).expandingTildeInPath)
            case "--pause-file":
                index += 1
                guard index < arguments.count else { throw CLIError("--pause-file requires a path") }
                options.pauseFile = URL(fileURLWithPath: NSString(string: arguments[index]).expandingTildeInPath)
            case "--status-file":
                index += 1
                guard index < arguments.count else { throw CLIError("--status-file requires a path") }
                options.statusFile = URL(fileURLWithPath: NSString(string: arguments[index]).expandingTildeInPath)
            default:
                throw CLIError("Unknown argument: \(arguments[index])")
            }
            index += 1
        }
        return options
    }
}

private struct CLIError: Error, CustomStringConvertible {
    let description: String
    init(_ description: String) { self.description = description }
}

@main
struct AEVNObserverCLI {
    static func main() async {
        setbuf(stdout, nil)
        setbuf(stderr, nil)
        let arguments = Array(CommandLine.arguments.dropFirst()).filter { !$0.hasPrefix("-psn_") }
        if arguments.isEmpty {
            await RecorderApplication.run()
            return
        }
        // Chromium passes its extension origin; Firefox passes its native-host
        // manifest path and add-on ID. Neither is a normal app launch.
        if let origin = arguments.first, origin.hasPrefix("chrome-extension://") {
            BrowserActivityBridge.runNativeHost(arguments: arguments)
            return
        }
        if arguments.count == 2, arguments[0].hasSuffix("/NativeMessagingHosts/io.aevn.recorder.json") {
            BrowserActivityBridge.runNativeHost(arguments: arguments)
            return
        }
        let command = arguments.first ?? "help"
        do {
            switch command {
            case "doctor":
                doctor()
            case "privacy-selftest":
                try PrivacySelfTest.run()
                try await VideoPrivacyAudit.selfTest()
                try await selfTestSessionRecovery()
                print("Privacy rules passed.")
            case "fragment-canary":
                guard arguments.count == 2 else { throw CLIError("fragment-canary requires one output path") }
                try VideoPrivacyAudit.writeUnfinishedCanary(
                    to: URL(fileURLWithPath: arguments[1]))
            case "privacy-audit":
                guard arguments.count == 2 else { throw CLIError("privacy-audit requires one video path") }
                let path = NSString(string: arguments[1]).expandingTildeInPath
                let checked = try await VideoPrivacyAudit.check(URL(fileURLWithPath: path))
                print("Privacy audit passed: \(checked) encoded frames checked.")
            case "privacy-repair":
                guard arguments.count == 2 else { throw CLIError("privacy-repair requires one video path") }
                let path = NSString(string: arguments[1]).expandingTildeInPath
                let checked = try await VideoPrivacyAudit.checkAndRepair(URL(fileURLWithPath: path))
                print("Privacy repair passed: \(checked) encoded frames checked.")
            case "repair-session":
                guard arguments.count == 2 else { throw CLIError("repair-session requires one session path") }
                let path = NSString(string: arguments[1]).expandingTildeInPath
                try await repairSession(at: URL(fileURLWithPath: path))
            case "privacy-inspect":
                let display = arguments.count > 1 ? (UInt32(arguments[1]) ?? CGMainDisplayID()) : CGMainDisplayID()
                let decision = NativeFieldRedaction.inspect(processID: 0, displayID: display, videoSize: CGSize(width: 1280, height: 720))
                switch decision {
                case .hide: print("{\"available\":false}")
                case .mask(let rects):
                    let data = try JSONSerialization.data(withJSONObject: ["available": true, "displayID": display, "rects": rects.map { [$0.rectangle.minX, $0.rectangle.minY, $0.rectangle.width, $0.rectangle.height] }], options: [.sortedKeys])
                    print(String(data: data, encoding: .utf8)!)
                }
            case "native-host":
                BrowserActivityBridge.runNativeHost(arguments: Array(arguments.dropFirst()))
            case "record":
                let options = try CLIOptions.parse(Array(arguments.dropFirst()))
                try await record(options)
            case "extract":
                guard arguments.count == 2 else {
                    throw CLIError("extract requires exactly one session-directory path")
                }
                let path = NSString(string: arguments[1]).expandingTildeInPath
                let extractor = try LocalExtractor(sessionDirectory: URL(fileURLWithPath: path))
                let result = try await extractor.run()
                print("Sampled \(result.sampled) frame(s); retained \(result.kept) distinct visual state(s).")
                print("Agent context: \(path)/agent-context.md")
            case "export":
                guard arguments.count == 2 else {
                    throw CLIError("export requires exactly one session-directory path")
                }
                let path = NSString(string: arguments[1]).expandingTildeInPath
                let output = try await SessionExporter.export(sessionDirectory: URL(fileURLWithPath: path))
                print(output.path)
            case "help", "--help", "-h":
                help()
            default:
                throw CLIError("Unknown command: \(command)")
            }
        } catch {
            FileHandle.standardError.write(Data("Error: \(error)\n".utf8))
            exit(1)
        }
    }

    private static func help() {
        print("""
        AEVN macOS Observer — private activity recorder

        Commands:
          aevn-observer doctor
          aevn-observer privacy-selftest
          aevn-observer privacy-audit <video-path>
          aevn-observer privacy-repair <video-path>
          aevn-observer repair-session <session-path>
          aevn-observer privacy-inspect [display-id]
          aevn-observer native-host <chrome-extension-origin>
          aevn-observer record [--minutes 3] [--output ~/AEVN-Sessions]
                               [--fps \(RecordedVideoFormat.framesPerSecond)] [--bitrate \(RecordedVideoFormat.averageBitrate)] [--chunk-seconds 300]
                               [--control-file /tmp/stop] [--pause-file /tmp/pause]
                               [--status-file /tmp/session] [--display-id 1]
          aevn-observer extract <session-directory>
          aevn-observer export <session-directory>

        New sessions store a locally reviewed, protected video and fixed activity
        events. Included Chrome/Arc tabs can supply locally masked frames; other
        browsers and known secret apps stay hidden. Raw OCR text is not saved.
        Press Control-C to stop an open-ended session.
        """)
    }

    private static func doctor() {
        let permissions = ObserverPermissions.current()
        print("Screen Recording: \(permissions.screenRecording ? "granted" : "not granted")")
        print("Accessibility field masking: \(AXIsProcessTrusted() ? "granted" : "not granted")")
        if !permissions.screenRecording {
            print("Enable AEVN Recorder in System Settings → Privacy & Security → Screen & System Audio Recording.")
        }
        if !AXIsProcessTrusted() {
            print("Enable AEVN Recorder in System Settings → Privacy & Security → Accessibility before starting protected video.")
        }
    }

    static func record(_ options: CLIOptions, onCaptureReady: (() -> Void)? = nil) async throws {
        if !ObserverPermissions.current().screenRecording {
            throw CLIError("Screen Recording is off. Enable AEVN Recorder in Mac Settings before recording.")
        }
        if !AXIsProcessTrusted() {
            throw CLIError("Accessibility field masking is off. Enable AEVN Recorder in Mac Settings before protected video recording.")
        }

        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let display = options.fixedDisplayID.flatMap({ id in content.displays.first { $0.displayID == id } }) ?? displayUnderPointer(in: content.displays)
            ?? content.displays.first(where: { $0.displayID == CGMainDisplayID() })
            ?? content.displays.first else {
            throw CLIError("No capturable display was found")
        }

        let sessionID = UUID().uuidString.lowercased()
        let timestamp = ISO8601DateFormatter().string(from: Date())
            .replacingOccurrences(of: ":", with: "-")
        let sessionDirectory = options.outputRoot.appendingPathComponent("\(timestamp)-\(sessionID.prefix(8))", isDirectory: true)
        try FileManager.default.createDirectory(
            at: sessionDirectory, withIntermediateDirectories: true,
            attributes: [.posixPermissions: NSNumber(value: 0o700)]
        )
        let eventURL = sessionDirectory.appendingPathComponent("events.jsonl")
        let manifestURL = sessionDirectory.appendingPathComponent("manifest.json")
        let browserEventURL = sessionDirectory.appendingPathComponent("browser-events.jsonl")
        FileManager.default.createFile(atPath: browserEventURL.path, contents: nil,
                                       attributes: [.posixPermissions: NSNumber(value: 0o600)])
        let processFile = sessionDirectory.appendingPathComponent("recording.pid")
        try String(getpid()).write(to: processFile, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o600)], ofItemAtPath: processFile.path)
        defer { try? FileManager.default.removeItem(at: processFile) }

        if let statusFile = options.statusFile {
            try FileManager.default.createDirectory(
                at: statusFile.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            try sessionDirectory.path.write(to: statusFile, atomically: true, encoding: .utf8)
            try FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o600)], ofItemAtPath: statusFile.path)
        }

        var manifest = SessionManifest(
            schemaVersion: "1.2",
            captureMode: "redacted_video",
            safeObservationFile: "safe-observations.jsonl",
            browserEventFile: "browser-events.jsonl",
            sessionID: sessionID,
            startedAt: Date(),
            endedAt: nil,
            hostName: "redacted",
            operatingSystem: ProcessInfo.processInfo.operatingSystemVersionString,
            configuration: ObserverConfiguration(
                requestedDurationSeconds: options.durationSeconds,
                framesPerSecond: options.framesPerSecond,
                averageBitrate: RecordedVideoFormat.averageBitrate,
                chunkDurationSeconds: 0,
                displayID: display.displayID,
                displayIDs: content.displays.map(\.displayID)
            ),
            permissions: ObserverPermissions.current(),
            videoChunks: [],
            eventFile: eventURL.lastPathComponent,
            status: "recording",
            error: nil
        )
        try writeManifest(manifest, to: manifestURL)

        let monitor = try EventMonitor(sessionID: sessionID, outputURL: eventURL)
        let excludedApplications = content.applications.filter {
            $0.processID == getpid() || PrivacyCapturePolicy.isExcluded($0.bundleIdentifier)
        }
        let recorder = ScreenRecorder(
            sessionID: sessionID,
            outputDirectory: sessionDirectory,
            display: display,
            excludedApplications: excludedApplications,
            framesPerSecond: options.framesPerSecond
        )
        var recorderError: Error?

        let stopped = AsyncStream<Void> { continuation in
            signal(SIGINT, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
            source.setEventHandler {
                source.cancel()
                continuation.yield()
                continuation.finish()
            }
            source.resume()

            let controlTask = Task {
                var paused = false
                var automaticPauseReason: CapturePauseReason?
                var nextRecoveryAttempt = Date.distantPast
                while !Task.isCancelled {
                    if let controlFile = options.controlFile,
                       FileManager.default.fileExists(atPath: controlFile.path) {
                        continuation.yield()
                        continuation.finish()
                        return
                    }

                    var pauseFileReason: CapturePauseReason?
                    let manuallyPaused: Bool
                    if let pauseFile = options.pauseFile,
                       FileManager.default.fileExists(atPath: pauseFile.path) {
                        let value = (try? String(contentsOf: pauseFile, encoding: .utf8))?
                            .trimmingCharacters(in: .whitespacesAndNewlines)
                        pauseFileReason = value.flatMap(CapturePauseReason.init(rawValue:))
                        manuallyPaused = pauseFileReason == nil
                    } else {
                        manuallyPaused = false
                    }

                    if let pauseFileReason {
                        automaticPauseReason = pauseFileReason
                    } else if let systemReason = CaptureAvailability.automaticPauseReason {
                        automaticPauseReason = systemReason
                    } else if recorder.needsCaptureRecovery, automaticPauseReason == nil {
                        automaticPauseReason = .captureInterrupted
                    }

                    if !paused, manuallyPaused || automaticPauseReason != nil {
                        await recorder.pause()
                        monitor.setPaused(true, reason: manuallyPaused ? nil : automaticPauseReason)
                        paused = true
                        nextRecoveryAttempt = Date().addingTimeInterval(0.8)
                        print(automaticPauseReason?.message ?? "Recording paused.")
                    } else if paused, !manuallyPaused {
                        if CaptureAvailability.automaticPauseReason != nil {
                            try? await Task.sleep(for: .milliseconds(200))
                            continue
                        }

                        if automaticPauseReason != nil, Date() < nextRecoveryAttempt {
                            try? await Task.sleep(for: .milliseconds(200))
                            continue
                        }

                        do {
                            let refreshed = try await SCShareableContent.excludingDesktopWindows(
                                false,
                                onScreenWindowsOnly: true
                            )
                            guard let recoveryDisplay = displayUnderPointer(in: refreshed.displays)
                                ?? refreshed.displays.first(where: { $0.displayID == CGMainDisplayID() })
                                ?? refreshed.displays.first else {
                                automaticPauseReason = .captureInterrupted
                                nextRecoveryAttempt = Date().addingTimeInterval(1)
                                try? await Task.sleep(for: .milliseconds(200))
                                continue
                            }
                            try await recorder.resume(on: recoveryDisplay)
                            monitor.setPaused(false)
                            paused = false
                            automaticPauseReason = nil
                            print("Recording resumed on display \(recoveryDisplay.displayID).")
                        } catch {
                            if recorder.markRecoverableCaptureInterruption(error) {
                                automaticPauseReason = CaptureAvailability.automaticPauseReason
                                    ?? .captureInterrupted
                                nextRecoveryAttempt = Date().addingTimeInterval(1)
                            } else {
                                recorderError = error
                                continuation.yield()
                                continuation.finish()
                                return
                            }
                        }
                    }
                    try? await Task.sleep(for: .milliseconds(200))
                }
            }

            continuation.onTermination = { _ in
                source.cancel()
                controlTask.cancel()
            }

            if let seconds = options.durationSeconds {
                DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(seconds)) {
                    source.cancel()
                    continuation.yield()
                    continuation.finish()
                }
            }
        }

        recorder.onFailure = { error in recorderError = error }
        recorder.onFirstApprovedFrame = onCaptureReady
        recorder.onDisplayChanged = { displayID in
            print("Switched capture to display \(displayID).")
        }
        monitor.onForegroundBundleChanged = { recorder.setActiveBundleID($0) }
        recorder.setActiveBundleID(NSWorkspace.shared.frontmostApplication?.bundleIdentifier)
        monitor.start()
        try await recorder.start()

        let displayTracker = Task {
            var activeDisplayID = display.displayID
            while !Task.isCancelled {
                if options.fixedDisplayID == nil, let nextDisplay = displayUnderPointer(in: content.displays),
                   nextDisplay.displayID != activeDisplayID {
                    do {
                        try await recorder.switchDisplay(to: nextDisplay)
                        activeDisplayID = nextDisplay.displayID
                    } catch {
                        if !recorder.markRecoverableCaptureInterruption(error) {
                            recorderError = error
                            break
                        }
                    }
                }
                try? await Task.sleep(for: .milliseconds(150))
            }
        }

        print("Recording display \(display.displayID) locally.")
        print("Session: \(sessionDirectory.path)")
        print(options.durationSeconds == nil ? "Press Control-C to stop." : "The session will stop automatically.")

        for await _ in stopped { break }
        displayTracker.cancel()
        await recorder.stop()
        monitor.stop()
        // Stop native browser messages before reviewing the event files.
        manifest.status = "reviewing"
        try writeManifest(manifest, to: manifestURL)

        // Nothing may be marked complete (or handed to a later workflow AI)
        // until the on-device, schema-bound second privacy pass has finished.
        var privacyAudit: SessionPrivacyAudit.Result?
        let videoURL = sessionDirectory.appendingPathComponent("protected-recording.mov")
        if recorderError == nil {
            do {
                privacyAudit = try SessionPrivacyAudit.scrub(directory: sessionDirectory, sessionID: sessionID)
                _ = try await VideoPrivacyAudit.checkAndRepair(videoURL) { total, black in
                    manifest.reviewedVideoFrames = total
                    manifest.blackVideoFrames = black
                }
            } catch {
                recorderError = error
            }
        }
        // A review failure quarantines this local session. Never erase hours
        // of already captured work because one encoded frame needs repair.
        // The manifest gate keeps the movie unavailable to review or AI until
        // a later audit succeeds.
        applyVideoReviewOutcome(to: &manifest, videoURL: videoURL, error: recorderError)
        manifest.endedAt = Date()
        manifest.permissions = ObserverPermissions.current()
        manifest.heldVideoFrames = recorderError == nil ? recorder.hiddenVideoFrameCount : nil
        manifest.videoStartOffsetSeconds = recorderError == nil ? recorder.videoStartOffsetSeconds : nil
        if let privacyAudit {
            manifest.privacyRemovedEvents = privacyAudit.removed
            if recorderError == nil { manifest.privacyReviewedAt = Date() }
        }
        try writeManifest(manifest, to: manifestURL)

        if let privacyAudit {
            print("Privacy review retained \(privacyAudit.retained) events and removed \(privacyAudit.removed) unsafe events.")
        }
        if let recorderError {
            // The files stay private and are excluded by every review gate.
            // The owner can retry local repair without losing the recording.
            throw recorderError
        }
        print("Saved locally reviewed video and privacy-filtered activity events.")
        print("Manifest: \(manifestURL.path)")
    }

    private static func displayUnderPointer(in displays: [SCDisplay]) -> SCDisplay? {
        guard let location = CGEvent(source: nil)?.location else { return nil }
        return displays.first { CGDisplayBounds($0.displayID).contains(location) }
    }

    private static func selfTestSessionRecovery() async throws {
        let manager = FileManager.default
        let root = manager.temporaryDirectory
            .appendingPathComponent("aevn-recovery-test-\(UUID().uuidString)", isDirectory: true)
        let session = root.appendingPathComponent("interrupted-session", isDirectory: true)
        try manager.createDirectory(at: session, withIntermediateDirectories: true,
                                    attributes: [.posixPermissions: NSNumber(value: 0o700)])
        defer { try? manager.removeItem(at: root) }
        for name in ["events.jsonl", "safe-observations.jsonl", "browser-events.jsonl"] {
            try Data().write(to: session.appendingPathComponent(name))
        }
        let video = session.appendingPathComponent("protected-recording.mov")
        var buffer: CVPixelBuffer?
        guard CVPixelBufferCreate(kCFAllocatorDefault, 640, 360, kCVPixelFormatType_32BGRA,
                                  [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary,
                                  &buffer) == kCVReturnSuccess,
              let buffer,
              CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess,
              let bytes = CVPixelBufferGetBaseAddress(buffer) else {
            throw CLIError("Could not create a session recovery test frame")
        }
        memset(bytes, 210, CVPixelBufferGetDataSize(buffer))
        CVPixelBufferUnlockBaseAddress(buffer, [])
        let writer = try RedactedVideoWriter(outputURL: video, width: 640, height: 360,
                                             realTime: false)
        try writer.append(buffer, at: 0, hidden: false)
        try await writer.finish(at: 1)
        let now = Date()
        var manifest = SessionManifest(
            schemaVersion: "1.2", captureMode: "redacted_video",
            safeObservationFile: "safe-observations.jsonl", browserEventFile: "browser-events.jsonl",
            sessionID: UUID().uuidString, startedAt: now.addingTimeInterval(-1), endedAt: now,
            hostName: "redacted", operatingSystem: "test",
            configuration: ObserverConfiguration(requestedDurationSeconds: 1, framesPerSecond: 1,
                                                 averageBitrate: 0, chunkDurationSeconds: 0,
                                                 displayID: 1, displayIDs: [1]),
            permissions: PermissionState(screenRecording: true, accessibility: true),
            videoChunks: [], eventFile: "events.jsonl",
            status: "recording", error: nil)
        applyVideoReviewOutcome(to: &manifest, videoURL: video,
                                error: CLIError("synthetic review failure"))
        guard manifest.status == "privacy_review_failed",
              manifest.videoChunks == [video.lastPathComponent],
              manager.fileExists(atPath: video.path) else {
            throw CLIError("Failed review discarded the saved recording")
        }
        try writeManifest(manifest, to: session.appendingPathComponent("manifest.json"))
        try await repairSession(at: session)
        let recovered = try JSONCoding.decoder.decode(SessionManifest.self,
            from: Data(contentsOf: session.appendingPathComponent("manifest.json")))
        guard recovered.status == "complete", recovered.privacyReviewedAt != nil,
              recovered.error == nil, recovered.videoChunks == [video.lastPathComponent],
              manager.fileExists(atPath: video.path) else {
            throw CLIError("Session recovery lost the saved recording")
        }

        // Simulate an app crash during capture, then verify startup recovery
        // discovers, audits and publishes the playable fragments on disk.
        try manager.removeItem(at: video)
        let child = Process()
        child.executableURL = URL(fileURLWithPath: CommandLine.arguments[0])
        child.arguments = ["fragment-canary", video.path]
        try child.run()
        child.waitUntilExit()
        guard child.terminationStatus == 0 else {
            throw CLIError("Could not create interrupted recording")
        }
        manifest.status = "recording"
        manifest.endedAt = nil
        manifest.privacyReviewedAt = nil
        manifest.videoChunks = []
        try writeManifest(manifest, to: session.appendingPathComponent("manifest.json"))
        try "999999".write(to: session.appendingPathComponent("recording.pid"),
                           atomically: true, encoding: .utf8)
        await recoverInterruptedSessions(in: root)
        let interrupted = try JSONCoding.decoder.decode(SessionManifest.self,
            from: Data(contentsOf: session.appendingPathComponent("manifest.json")))
        guard interrupted.status == "complete", interrupted.privacyReviewedAt != nil,
              interrupted.videoChunks == [video.lastPathComponent],
              !manager.fileExists(atPath: session.appendingPathComponent("recording.pid").path),
              try await VideoPrivacyAudit.check(video) >= 10 else {
            throw CLIError("Interrupted recording was not recovered on launch")
        }
    }

    private static func applyVideoReviewOutcome(to manifest: inout SessionManifest,
                                                videoURL: URL, error: Error?) {
        let retainedVideo = FileManager.default.fileExists(atPath: videoURL.path) &&
            ((try? videoURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0) > 0
        if error != nil, retainedVideo {
            try? FileManager.default.setAttributes(
                [.posixPermissions: NSNumber(value: 0o600)], ofItemAtPath: videoURL.path)
        }
        manifest.videoChunks = retainedVideo ? [videoURL.lastPathComponent] : []
        manifest.status = error == nil ? "complete" :
            (retainedVideo ? "privacy_review_failed" : "failed")
        manifest.error = error.map(String.init(describing:))
    }

    static func recoverInterruptedSessions(in root: URL) async {
        let manager = FileManager.default
        guard let directories = try? manager.contentsOfDirectory(
            at: root, includingPropertiesForKeys: [.isDirectoryKey, .isSymbolicLinkKey],
            options: [.skipsHiddenFiles]
        ) else { return }
        for directory in directories {
            guard let manifestData = try? Data(contentsOf: directory.appendingPathComponent("manifest.json")),
                  let manifest = try? JSONCoding.decoder.decode(SessionManifest.self, from: manifestData),
                  manifest.captureMode == "redacted_video",
                  ["recording", "reviewing"].contains(manifest.status) else { continue }
            do {
                try await repairSession(at: directory)
            } catch {
                // The session and any video remain on disk. A failed audit is
                // quarantined by repairSession and can be retried locally.
                fputs("AEVN could not recover \(directory.lastPathComponent): \(error)\n", stderr)
            }
        }
    }

    private static func recordingProcessIsAlive(in directory: URL) -> Bool {
        let pidURL = directory.appendingPathComponent("recording.pid")
        guard let text = try? String(contentsOf: pidURL, encoding: .utf8),
              let pid = pid_t(text.trimmingCharacters(in: .whitespacesAndNewlines)),
              pid > 0 else { return false }
        return Darwin.kill(pid, 0) == 0 || errno == EPERM
    }

    private static func repairSession(at directory: URL) async throws {
        let manager = FileManager.default
        let session = directory.standardizedFileURL
        let manifestURL = session.appendingPathComponent("manifest.json")
        let videoURL = session.appendingPathComponent("protected-recording.mov")
        let directoryInfo = try session.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
        let videoInfo = try videoURL.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
        guard directoryInfo.isDirectory == true, directoryInfo.isSymbolicLink != true,
              videoInfo.isRegularFile == true, videoInfo.isSymbolicLink != true else {
            throw CLIError("A local recording session is required")
        }
        var manifest = try JSONCoding.decoder.decode(
            SessionManifest.self, from: Data(contentsOf: manifestURL))
        guard manifest.captureMode == "redacted_video",
              ["privacy_review_failed", "recording", "reviewing"].contains(manifest.status),
              (manifest.videoChunks.isEmpty || manifest.videoChunks == [videoURL.lastPathComponent]) else {
            throw CLIError("This session is not awaiting privacy repair")
        }
        guard !recordingProcessIsAlive(in: session) else {
            throw CLIError("Cannot repair a recording while its capture process is running")
        }
        // Publish an interrupted session as quarantined before attempting the
        // audit. A second crash during recovery must still leave a discoverable
        // video, never an invisible 'recording' manifest.
        if manifest.status != "privacy_review_failed" {
            applyVideoReviewOutcome(to: &manifest, videoURL: videoURL,
                                    error: CLIError("Capture was interrupted; local privacy review is pending"))
            manifest.endedAt = Date()
            try writeManifest(manifest, to: manifestURL)
        }
        let processFile = session.appendingPathComponent("recording.pid")
        try? manager.removeItem(at: processFile)
        for name in [manifest.eventFile, manifest.safeObservationFile ?? "safe-observations.jsonl",
                     manifest.browserEventFile ?? "browser-events.jsonl"] {
            let file = session.appendingPathComponent(name)
            if !manager.fileExists(atPath: file.path) {
                manager.createFile(atPath: file.path, contents: nil,
                                   attributes: [.posixPermissions: NSNumber(value: 0o600)])
            }
        }
        let scrub = try SessionPrivacyAudit.scrub(directory: session, sessionID: manifest.sessionID)
        let checked = try await VideoPrivacyAudit.checkAndRepair(videoURL) { total, black in
            manifest.reviewedVideoFrames = total
            manifest.blackVideoFrames = black
        }
        try manager.setAttributes([.posixPermissions: NSNumber(value: 0o600)],
                                  ofItemAtPath: videoURL.path)
        manifest.privacyRemovedEvents = (manifest.privacyRemovedEvents ?? 0) + scrub.removed
        manifest.privacyReviewedAt = Date()
        manifest.status = "complete"
        manifest.error = nil
        try writeManifest(manifest, to: manifestURL)
        print("Recovered local session: \(checked) encoded frames verified.")
    }

    private static func writeManifest(_ manifest: SessionManifest, to url: URL) throws {
        let data = try JSONCoding.encoder.encode(manifest)
        try data.write(to: url, options: .atomic)
        try FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o600)], ofItemAtPath: url.path)
    }
}
