import AppKit
import CoreGraphics
import Foundation

final class EventMonitor {
    private let sessionID: String
    private let fileHandle: FileHandle
    private let startedAt = ProcessInfo.processInfo.systemUptime
    private var timer: DispatchSourceTimer?
    private var activationObserver: NSObjectProtocol?
    private var lastSignature: String?
    private var lastDisplayID: CGDirectDisplayID?
    private var pausedAt: TimeInterval?
    private var accumulatedPausedSeconds: TimeInterval = 0
    var onForegroundBundleChanged: ((String?) -> Void)?

    init(sessionID: String, outputURL: URL) throws {
        self.sessionID = sessionID
        FileManager.default.createFile(
            atPath: outputURL.path, contents: nil,
            attributes: [.posixPermissions: NSNumber(value: 0o600)]
        )
        self.fileHandle = try FileHandle(forWritingTo: outputURL)
    }

    func start() {
        // Keep foreground-app state on the main queue in this UI-less helper.
        activationObserver = NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.didActivateApplicationNotification,
            object: nil, queue: .main
        ) { [weak self] notification in
            let application = notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
            self?.onForegroundBundleChanged?(application?.bundleIdentifier)
        }
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now(), repeating: 1.0, leeway: .milliseconds(100))
        timer.setEventHandler { [weak self] in self?.capture() }
        self.timer = timer
        timer.resume()
    }

    func stop() {
        if let activationObserver {
            NSWorkspace.shared.notificationCenter.removeObserver(activationObserver)
            self.activationObserver = nil
        }
        timer?.cancel()
        timer = nil
        try? fileHandle.synchronize()
        try? fileHandle.close()
    }

    func setPaused(_ paused: Bool, reason: CapturePauseReason? = nil) {
        let now = ProcessInfo.processInfo.systemUptime
        if paused {
            guard pausedAt == nil else { return }
            writeEvent(
                type: "recording_paused",
                monotonicSeconds: activeElapsed(at: now),
                pauseReason: reason?.rawValue
            )
            pausedAt = now
        } else {
            guard let pausedAt else { return }
            accumulatedPausedSeconds += now - pausedAt
            self.pausedAt = nil
            writeEvent(type: "recording_resumed", monotonicSeconds: activeElapsed(at: now))
        }
    }

    private func capture() {
        guard pausedAt == nil else { return }
        let bundleID = NSWorkspace.shared.frontmostApplication?.bundleIdentifier
        onForegroundBundleChanged?(bundleID)
        let excluded = PrivacyCapturePolicy.isExcluded(bundleID)
        let safeBundleID = excluded ? nil : bundleID
        let anyInputEvent = CGEventType(rawValue: UInt32.max)!
        let idleSeconds = CGEventSource.secondsSinceLastEventType(
            .combinedSessionState,
            eventType: anyInputEvent
        )
        let isIdle = idleSeconds >= 60
        let displayID = displayUnderPointer()
        let signature = [safeBundleID ?? "private", String(isIdle), displayID.map(String.init) ?? ""].joined(separator: "|")
        if excluded, signature == lastSignature { return }
        let eventType: String
        if excluded {
            eventType = "privacy_suppressed"
        } else if let displayID, let lastDisplayID, displayID != lastDisplayID {
            eventType = "display_context_changed"
        } else {
            eventType = signature == lastSignature ? "activity_heartbeat" : "foreground_context_changed"
        }
        lastSignature = signature
        lastDisplayID = displayID

        append(ActivityEvent(
            schemaVersion: "1.0",
            eventID: UUID().uuidString,
            sessionID: sessionID,
            timestamp: Date(),
            monotonicSeconds: activeElapsed(),
            type: eventType,
            applicationName: nil,
            bundleIdentifier: safeBundleID,
            processIdentifier: nil,
            windowTitle: nil,
            isIdle: isIdle,
            idleSeconds: isIdle ? 60 : 0,
            displayID: displayID,
            pauseReason: nil
        ))
    }

    private func writeEvent(type: String, monotonicSeconds: TimeInterval, pauseReason: String? = nil) {
        let anyInputEvent = CGEventType(rawValue: UInt32.max)!
        let idleSeconds = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: anyInputEvent)
        append(ActivityEvent(
            schemaVersion: "1.0",
            eventID: UUID().uuidString,
            sessionID: sessionID,
            timestamp: Date(),
            monotonicSeconds: monotonicSeconds,
            type: type,
            applicationName: nil,
            bundleIdentifier: nil,
            processIdentifier: nil,
            windowTitle: nil,
            isIdle: idleSeconds >= 60,
            idleSeconds: idleSeconds >= 60 ? 60 : 0,
            displayID: displayUnderPointer(),
            pauseReason: pauseReason
        ))
    }

    private func append(_ event: ActivityEvent) {
        guard let data = try? JSONCoding.lineEncoder.encode(event) else { return }
        fileHandle.write(data)
        fileHandle.write(Data([0x0A]))
    }

    private func activeElapsed(at now: TimeInterval = ProcessInfo.processInfo.systemUptime) -> TimeInterval {
        let currentPause = pausedAt.map { now - $0 } ?? 0
        return max(0, now - startedAt - accumulatedPausedSeconds - currentPause)
    }

    private func displayUnderPointer() -> CGDirectDisplayID? {
        guard let location = CGEvent(source: nil)?.location else { return nil }
        var displayID = CGDirectDisplayID()
        var count: UInt32 = 0
        guard CGGetDisplaysWithPoint(location, 1, &displayID, &count) == .success, count > 0 else { return nil }
        return displayID
    }

}
