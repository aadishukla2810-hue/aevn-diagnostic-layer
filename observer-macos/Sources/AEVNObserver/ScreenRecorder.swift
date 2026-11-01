import AppKit
import CoreMedia
import Foundation
import ScreenCaptureKit
import Vision

struct SafeScreenObservation: Codable {
    let schemaVersion: String
    let observationID: String
    let sessionID: String
    let timestamp: Date
    let sessionOffsetSeconds: Double
    let type: String
    let category: String?
    let displayID: UInt32
    var privacyReason: String? = nil
    var captureSource: String? = nil
    var maskedFraction: Double? = nil
    var maskCount: Int? = nil
}

// Screen frames stay in ScreenCaptureKit's queue until the privacy decision.
// The writer receives the current frame with local masks; it reuses its last
// approved frame only when inspection of that frame actually fails.
final class ScreenRecorder: NSObject, SCStreamOutput, SCStreamDelegate {
    private enum FrameWriteResult { case approved, held, skipped }
    static func localizedBrowserMasks(_ masks: [NativeFieldRedaction.Mask],
                                      processID: pid_t) -> [NativeFieldRedaction.Mask] {
        let structuralReasons: Set<String> = [
            "empty_accessibility_tree", "unavailable_accessibility_tree",
            "unmatched_window", "inspection_limit"
        ]
        return masks.filter { mask in
            // Missing AX children and unmatched browser windows are not
            // evidence of sensitive pixels, regardless of rectangle size.
            // Four individually small fallbacks formed the wide black bands
            // in the sign-in recording. Exact fields, excluded apps, browser
            // DOM geometry, and current-frame OCR retain their masks.
            return !(mask.ownerProcessID == processID &&
                     structuralReasons.contains(mask.reason))
        }
    }

    static func motionMasks(previousPassword: [CGRect], currentPassword: [CGRect],
                            previousOther: [CGRect], currentOther: [CGRect],
                            rasterPasswordAnchored: Bool) -> [CGRect] {
        let other = NativeFieldRedaction.sweptMasks(previousOther, currentOther)
        // The current raster's reveal label locates the password field more
        // precisely than AX sampled after the frame. Do not paint an old AX
        // password location over unrelated workflow content.
        let password = rasterPasswordAnchored || currentPassword.isEmpty ? [] :
            NativeFieldRedaction.sweptMasks(previousPassword, currentPassword)
        return other + password
    }
    private let sessionID: String
    private let outputDirectory: URL
    private let framesPerSecond: Int
    private var activeDisplay: SCDisplay
    private let excludedApplications: [SCRunningApplication]
    private let excludedProcessIDs: Set<pid_t>
    private let captureQueue = DispatchQueue(label: "io.aevn.observer.private-capture", qos: .userInitiated)
    private let stateLock = NSLock()
    private let interruptionLock = NSLock()
    private var stream: SCStream?
    private var output: FileHandle?
    private var videoWriter: RedactedVideoWriter?
    private var writerFailed = false
    private var lastPasswordMasks: [CGRect] = []
    private var lastOtherMasks: [CGRect] = []
    private var lastNativeFieldMasks: [NativeFieldRedaction.Mask] = []
    private var lastMaskGeneration = -1
    private var pausedSince: TimeInterval?
    private var pausedSeconds: TimeInterval = 0
    private let videoName = "protected-recording.mov"
    private var activeBundleID: String?
    private var contextGeneration = 0
    private var displaySwitching = false
    private var currentDisplayID: CGDirectDisplayID
    private var paused = false
    private var stopped = false
    private var captureInterrupted = false
    private var lastSignature: String?
    private var wasSuppressed = false
    private var lastEmission = Date.distantPast
    private let startedAt = ProcessInfo.processInfo.systemUptime
    private(set) var observationCount = 0
    private(set) var videoFrameCount = 0
    private(set) var hiddenVideoFrameCount = 0
    private(set) var videoStartOffsetSeconds: Double?
    var onFailure: ((Error) -> Void)?
    var onDisplayChanged: ((CGDirectDisplayID) -> Void)?
    var onFirstApprovedFrame: (() -> Void)?

    var needsCaptureRecovery: Bool { interruptionLock.withLock { captureInterrupted } }

    @discardableResult
    func markRecoverableCaptureInterruption(_ error: Error) -> Bool {
        let value = error as NSError
        guard value.domain == SCStreamErrorDomain,
              [-3813, -3814, -3815, -3821].contains(value.code) else { return false }
        interruptionLock.withLock { captureInterrupted = true }
        return true
    }

    init(sessionID: String, outputDirectory: URL, display: SCDisplay,
         excludedApplications: [SCRunningApplication],
         framesPerSecond: Int = RecordedVideoFormat.framesPerSecond) {
        self.sessionID = sessionID
        self.outputDirectory = outputDirectory
        self.framesPerSecond = framesPerSecond
        self.activeDisplay = display
        self.currentDisplayID = display.displayID
        self.excludedApplications = excludedApplications
        self.excludedProcessIDs = Set(excludedApplications.map(\.processID))
    }

    func setActiveBundleID(_ bundleID: String?) {
        let changed = stateLock.withLock { () -> Bool in
            if activeBundleID != bundleID {
                activeBundleID = bundleID
                contextGeneration += 1
                return true
            }
            return false
        }
        if changed { _ = BrowserFrameBridge.clear(at: Int64(Date().timeIntervalSince1970 * 1000)) }
    }

    func start() async throws {
        _ = BrowserFrameBridge.clear(at: Int64(Date().timeIntervalSince1970 * 1000))
        let url = outputDirectory.appendingPathComponent("safe-observations.jsonl")
        FileManager.default.createFile(
            atPath: url.path, contents: nil,
            attributes: [.posixPermissions: NSNumber(value: 0o600)]
        )
        output = try FileHandle(forWritingTo: url)
        videoWriter = try RedactedVideoWriter(
            outputURL: outputDirectory.appendingPathComponent(videoName),
            width: RecordedVideoFormat.width, height: RecordedVideoFormat.height,
            framesPerSecond: framesPerSecond
        )
        try await startStream(for: activeDisplay)
    }

    func switchDisplay(to display: SCDisplay) async throws {
        guard !stateLock.withLock({ stopped }), display.displayID != activeDisplay.displayID else { return }
        _ = BrowserFrameBridge.clear(at: Int64(Date().timeIntervalSince1970 * 1000))
        stateLock.withLock {
            displaySwitching = true
            contextGeneration += 1
        }
        defer { stateLock.withLock { displaySwitching = false } }
        guard let stream else {
            activeDisplay = display
            stateLock.withLock { currentDisplayID = display.displayID }
            onDisplayChanged?(display.displayID)
            return
        }
        // The output geometry is fixed at 1920×1080. Leaving sourceRect unset
        // captures each filter's entire display, so a monitor change needs
        // only one ScreenCaptureKit update instead of two serial updates.
        try await stream.updateContentFilter(makeFilter(for: display))
        activeDisplay = display
        stateLock.withLock {
            currentDisplayID = display.displayID
        }
        captureQueue.sync { lastSignature = nil }
        onDisplayChanged?(display.displayID)
    }

    func pause() async {
        let shouldPause = stateLock.withLock { () -> Bool in
            guard !stopped, !paused else { return false }
            paused = true
            pausedSince = ProcessInfo.processInfo.systemUptime
            return true
        }
        guard shouldPause else { return }
        _ = BrowserFrameBridge.clear(at: Int64(Date().timeIntervalSince1970 * 1000))
        if let stream { try? await stream.stopCapture() }
        stream = nil
        captureQueue.sync {}
        try? output?.synchronize()
    }

    func resume(on display: SCDisplay? = nil) async throws {
        let shouldResume = stateLock.withLock { !stopped && paused }
        guard shouldResume else { return }
        if let display { activeDisplay = display }
        stateLock.withLock { currentDisplayID = activeDisplay.displayID }
        do {
            try await startStream(for: activeDisplay)
            stateLock.withLock {
                if let pausedSince {
                    pausedSeconds += ProcessInfo.processInfo.systemUptime - pausedSince
                    self.pausedSince = nil
                }
                paused = false
                contextGeneration += 1
            }
            interruptionLock.withLock { captureInterrupted = false }
            onDisplayChanged?(activeDisplay.displayID)
        } catch {
            stream = nil
            throw error
        }
    }

    func stop() async {
        let shouldStop = stateLock.withLock { () -> Bool in
            guard !stopped else { return false }
            stopped = true
            return true
        }
        guard shouldStop else { return }
        _ = BrowserFrameBridge.clear(at: Int64(Date().timeIntervalSince1970 * 1000))
        if let stream { try? await stream.stopCapture() }
        stream = nil
        captureQueue.sync {}
        try? output?.synchronize()
        if let videoWriter {
            do {
                let elapsed = stateLock.withLock { () -> Double in
                    let now = ProcessInfo.processInfo.systemUptime
                    return max(0.1, now - startedAt - pausedSeconds -
                               (pausedSince.map { now - $0 } ?? 0))
                }
                if try await videoWriter.finish(at: elapsed) {
                    emitFrameProtection(at: elapsed, source: "held_frame", reason: "recording_end_hold",
                                        rectangles: [])
                }
                videoFrameCount = videoWriter.frameCount
                hiddenVideoFrameCount = videoWriter.hiddenFrameCount
                videoStartOffsetSeconds = videoWriter.firstApprovedAt
            } catch {
                onFailure?(error)
            }
            self.videoWriter = nil
        }
        try? output?.synchronize()
        try? output?.close()
        output = nil
    }

    private func startStream(for display: SCDisplay) async throws {
        let newStream = SCStream(filter: makeFilter(for: display), configuration: makeConfiguration(), delegate: self)
        try newStream.addStreamOutput(self, type: .screen, sampleHandlerQueue: captureQueue)
        stream = newStream
        try await newStream.startCapture()
    }

    private func makeFilter(for display: SCDisplay) -> SCContentFilter {
        SCContentFilter(display: display, excludingApplications: excludedApplications, exceptingWindows: [])
    }

    private func makeConfiguration() -> SCStreamConfiguration {
        let config = SCStreamConfiguration()
        config.width = RecordedVideoFormat.width
        config.height = RecordedVideoFormat.height
        config.minimumFrameInterval = CMTime(value: 1, timescale: CMTimeScale(framesPerSecond))
        config.queueDepth = 3
        if #available(macOS 14.0, *) { config.preservesAspectRatio = true }
        config.showsCursor = false
        config.capturesAudio = false
        config.pixelFormat = kCVPixelFormatType_32BGRA
        return config
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, sampleBuffer.isValid,
              let image = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        // The activity heartbeat is only once a second. Refresh the foreground
        // context on each frame so a click into another monitor does not lose
        // its first frame while waiting for that heartbeat.
        let foregroundBundle = NSWorkspace.shared.frontmostApplication?.bundleIdentifier
        if foregroundBundle != stateLock.withLock({ activeBundleID }) {
            setActiveBundleID(foregroundBundle)
        }
        let (active, switching, generation) = stateLock.withLock {
            (!stopped && !paused && !displaySwitching, displaySwitching, contextGeneration)
        }
        guard active else {
            if switching { emitCaptureGap(reason: "display_switching") }
            return
        }
        let currentApplication = NSWorkspace.shared.frontmostApplication
        let displayID = stateLock.withLock { currentDisplayID }
        guard currentApplication?.bundleIdentifier == stateLock.withLock({ activeBundleID }),
              let processID = currentApplication?.processIdentifier else {
            writeProtectedFrame(image, hidden: true, generation: generation, reason: "foreground_changed")
            emit(type: "privacy_suppressed", category: nil, reason: "foreground_changed")
            return
        }
        let videoSize = CGSize(width: CVPixelBufferGetWidth(image), height: CVPixelBufferGetHeight(image))
        let fieldDecision = NativeFieldRedaction.inspect(
            processID: processID, displayID: displayID,
            videoSize: videoSize, excludedProcessIDs: excludedProcessIDs)
        guard case .mask(let currentMasks) = fieldDecision else {
            writeProtectedFrame(image, hidden: true, generation: generation, reason: "accessibility_unavailable")
            emit(type: "privacy_suppressed", category: nil, reason: "accessibility_unavailable")
            return
        }

        let isBrowser = currentApplication?.bundleIdentifier
            .map { BrowserFrameBridge.browserBundleIDs.contains($0) } ?? false
        var selectedMasks = isBrowser
            ? Self.localizedBrowserMasks(currentMasks, processID: processID)
            : currentMasks
        if isBrowser, let focused = NativeFieldRedaction.focusedSensitiveField(
            processID: processID, displayID: displayID, videoSize: videoSize) {
            selectedMasks.append(focused)
        }
        var browserRects = [CGRect]()
        var browserSnapshotMatched = false
        let webArea = isBrowser ? NativeFieldRedaction.focusedBrowserWebArea(
            processID: processID, displayID: displayID,
            videoSize: videoSize, excludedProcessIDs: excludedProcessIDs) : nil
        if let bundleID = currentApplication?.bundleIdentifier,
           isBrowser,
           let helper = BrowserFrameBridge.currentFrame(sessionID: sessionID, bundleID: bundleID),
           let webArea,
           let mapped = BrowserFrameBridge.mappedMasks(helper, to: webArea.bounds) {
            browserSnapshotMatched = true
            // A validated, fresh browser snapshot can replace only the broad
            // AX fallback for this exact web area. Other windows and popovers
            // keep their native masks; the desktop frame is never replaced.
            selectedMasks.removeAll { mask in
                guard mask.ownerProcessID == processID,
                      ["empty_accessibility_tree", "unavailable_accessibility_tree",
                       "unmatched_window"].contains(mask.reason) else { return false }
                let overlap = mask.rectangle.intersection(webArea.bounds)
                return !overlap.isNull && overlap.width * overlap.height >=
                    mask.rectangle.width * mask.rectangle.height * 0.9 &&
                    mask.rectangle.width * mask.rectangle.height >=
                        webArea.bounds.width * webArea.bounds.height * 0.5
            }
            browserRects = BrowserFrameBridge.visibleMasks(mapped, within: webArea.visibleRegions)
        }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        request.minimumTextHeight = 0.008
        let controls = VNDetectRectanglesRequest()
        controls.maximumObservations = 64
        controls.minimumConfidence = 0.3
        controls.minimumAspectRatio = 0.015
        controls.maximumAspectRatio = 1
        controls.minimumSize = 0.02
        do {
            try VNImageRequestHandler(cvPixelBuffer: image, options: [:]).perform([request, controls])
            let recognizedLines = (request.results ?? []).compactMap { observation -> (text: String, box: CGRect)? in
                guard let value = observation.topCandidates(1).first?.string else { return nil }
                return (value, observation.boundingBox)
            }
            selectedMasks = NativeFieldRedaction.rasterAlignedMasks(
                selectedMasks, lines: recognizedLines, videoSize: videoSize,
                previous: lastMaskGeneration == generation ? lastNativeFieldMasks : [],
                controlRectangles: (controls.results ?? []).map { observation in
                    let box = observation.boundingBox
                    return CGRect(x: box.minX * videoSize.width,
                        y: (1 - box.maxY) * videoSize.height,
                        width: box.width * videoSize.width, height: box.height * videoSize.height)
                })
            lastNativeFieldMasks = selectedMasks.filter { $0.reason == "sensitive_field" }
            let rasterRects = selectedMasks.filter(\.rasterAnchored).map(\.rectangle)
            let currentPasswordRects = selectedMasks.filter { $0.isPassword && !$0.rasterAnchored }.map(\.rectangle)
            let currentOtherRects = selectedMasks.filter { !$0.isPassword && !$0.rasterAnchored }.map(\.rectangle) + browserRects
            let previousPasswordRects = lastMaskGeneration == generation ? lastPasswordMasks : currentPasswordRects
            let previousOtherRects = lastMaskGeneration == generation ? lastOtherMasks : currentOtherRects
            lastPasswordMasks = currentPasswordRects
            lastOtherMasks = currentOtherRects
            lastMaskGeneration = generation
            // A reveal control is located on the exact captured raster. When
            // present, its field mask supersedes the temporally stale AX
            // password track. Other fields retain their independent guards.
            let rasterPasswordAnchored = !PrivacyOCRValueDetector.passwordRevealRegions(recognizedLines).isEmpty
            let fieldMasks = Self.motionMasks(
                previousPassword: previousPasswordRects, currentPassword: currentPasswordRects,
                previousOther: previousOtherRects, currentOther: currentOtherRects,
                rasterPasswordAnchored: rasterPasswordAnchored) + rasterRects
            let appliedNative = rasterPasswordAnchored
                ? selectedMasks.filter { !$0.isPassword || $0.rasterAnchored } : selectedMasks
            var protections = Dictionary(grouping: appliedNative, by: \.reason)
                .map { (reason: $0.key, rectangles: $0.value.map(\.rectangle)) }
            if !rasterRects.isEmpty {
                protections.append((reason: "native_raster_aligned", rectangles: rasterRects))
            }
            if !browserRects.isEmpty {
                protections.append((reason: "browser_masked_region", rectangles: browserRects))
            }
            if isBrowser && !browserSnapshotMatched {
                protections.append((reason: "browser_native_ocr_fallback", rectangles: []))
            }
            let appliedCurrentRects = appliedNative.map(\.rectangle) + browserRects
            if fieldMasks != appliedCurrentRects {
                protections.append((reason: "mask_motion_guard", rectangles: fieldMasks))
            }
            let contextStillSafe = stateLock.withLock {
                !stopped && !paused && !displaySwitching && contextGeneration == generation

            }
            guard contextStillSafe else {
                writeProtectedFrame(image, hidden: true, generation: generation, reason: "foreground_changed")
                emit(type: "privacy_suppressed", category: nil, reason: "foreground_changed")
                return
            }
            let decision = SensitiveFrameRedaction.decide(
                request.results ?? [],
                size: CGSize(width: CVPixelBufferGetWidth(image),
                             height: CVPixelBufferGetHeight(image))
            )
            switch decision {
            case .hide:
                writeProtectedFrame(image, hidden: true, generation: generation, reason: "inspection_failed")
                emit(type: "privacy_suppressed", category: nil, reason: "inspection_failed")
            case .mask(let redactions):
                let result = writeProtectedFrame(image, hidden: false, generation: generation,
                                    redactions: fieldMasks + redactions,
                                    protections: protections + [(reason: "ocr_secret_text", rectangles: redactions)])
                if result == .approved {
                    emit(type: "privacy_suppressed", category: nil, reason: "secret_region_masked")
                }
            case .clear(let category):
                let result = writeProtectedFrame(image, hidden: false, generation: generation,
                                    redactions: fieldMasks, protections: protections)
                if result == .approved { emit(type: "screen_category", category: category) }
            }
        } catch {
            // An inspection failure cannot turn into permission to emit a
            // screen-derived category. Error detail and pixels are discarded.
            writeProtectedFrame(image, hidden: true, generation: generation, reason: "inspection_failed")
            emit(type: "privacy_suppressed", category: nil, reason: "inspection_failed")
        }
    }

    @discardableResult
    private func writeProtectedFrame(_ image: CVPixelBuffer, hidden: Bool, generation: Int,
                                     redactions: [CGRect] = [], reason: String? = nil,
                                     protections: [(reason: String, rectangles: [CGRect])] = []) -> FrameWriteResult {
        guard !writerFailed, let videoWriter else { return .skipped }
        let (canWrite, elapsed) = stateLock.withLock { () -> (Bool, Double) in
            let now = ProcessInfo.processInfo.systemUptime
            return (!stopped && !paused && !displaySwitching && contextGeneration == generation,
                    max(0, now - startedAt - pausedSeconds))
        }
        guard canWrite else { return .skipped }
        let currentApp = NSWorkspace.shared.frontmostApplication?.bundleIdentifier
        guard currentApp == stateLock.withLock({ activeBundleID }) else {
            emitCaptureGap(reason: "foreground_changed")
            return .skipped
        }
        let coverage = PrivacyGeometry.coveredFraction(redactions,
            in: RecordedVideoFormat.size)
        let holding = hidden
        let hadApprovedFrame = videoWriter.hasApprovedFrame
        do {
            if try videoWriter.append(image, at: elapsed, hidden: holding,
                                      redactions: holding ? [] : redactions) {
                if !holding && !hadApprovedFrame { onFirstApprovedFrame?() }
                if holding {
                    emitFrameProtection(at: elapsed, source: hadApprovedFrame ? "held_frame" : "system",
                                        reason: hadApprovedFrame
                                            ? (reason ?? "inspection_failed")
                                            : "no_safe_frame_yet",
                                        rectangles: redactions, maskedFraction: hidden ? 1 : coverage,
                                        maskCount: redactions.count)
                } else if protections.isEmpty {
                    emitFrameProtection(at: elapsed, source: "desktop", reason: "clear_desktop", rectangles: [])
                } else {
                    for protection in protections {
                        emitFrameProtection(at: elapsed, source: "desktop", reason: protection.reason,
                                            rectangles: protection.rectangles)
                    }
                    if coverage >= 0.45 {
                        emitFrameProtection(at: elapsed, source: "desktop", reason: "large_region_masked",
                                            rectangles: redactions)
                    }
                }
            } else {
                emitCaptureGap(reason: hadApprovedFrame ? "writer_backpressure" : "no_safe_frame_yet")
                return .skipped
            }
            return holding ? .held : .approved
        } catch {
            writerFailed = true
            onFailure?(error)
            return .skipped
        }
    }

    private func emitCaptureGap(reason: String) {
        let observation = SafeScreenObservation(
            schemaVersion: "1.0", observationID: UUID().uuidString,
            sessionID: sessionID, timestamp: Date(),
            sessionOffsetSeconds: max(0, ProcessInfo.processInfo.systemUptime - startedAt -
                                      stateLock.withLock { pausedSeconds }),
            type: "capture_gap", category: nil, displayID: stateLock.withLock { currentDisplayID },
            privacyReason: reason
        )
        guard let output, let data = try? JSONCoding.lineEncoder.encode(observation) else { return }
        output.write(data)
        output.write(Data([0x0A]))
        observationCount += 1
    }

    private func emitFrameProtection(at offset: Double, source: String, reason: String,
                                     rectangles: [CGRect], maskedFraction: Double? = nil,
                                     maskCount: Int? = nil) {
        let fraction = PrivacyGeometry.coveredFraction(rectangles,
            in: RecordedVideoFormat.size)
        let observation = SafeScreenObservation(
            schemaVersion: "1.0", observationID: UUID().uuidString,
            sessionID: sessionID, timestamp: Date(), sessionOffsetSeconds: offset,
            type: "frame_privacy", category: nil, displayID: stateLock.withLock { currentDisplayID },
            privacyReason: reason, captureSource: source,
            maskedFraction: maskedFraction ?? fraction, maskCount: maskCount ?? rectangles.count
        )
        guard let data = try? JSONCoding.lineEncoder.encode(observation) else { return }
        output?.write(data)
        output?.write(Data([0x0A]))
        observationCount += 1
    }

    private func emit(type: String, category: String?, reason: String? = nil) {
        let now = Date()
        let suppressed = type == "privacy_suppressed"
        if suppressed != wasSuppressed {
            wasSuppressed = suppressed
            DispatchQueue.main.async {
                NotificationCenter.default.post(
                    name: PrivacyCapturePolicy.stateChanged, object: nil,
                    userInfo: ["suppressed": suppressed]
                )
            }
        }
        let signature = reason ?? category ?? type
        guard signature != lastSignature || now.timeIntervalSince(lastEmission) >= 15 else { return }
        lastSignature = signature
        lastEmission = now
        let displayID = stateLock.withLock { currentDisplayID }
        let observation = SafeScreenObservation(
            schemaVersion: "1.0", observationID: UUID().uuidString,
            sessionID: sessionID, timestamp: now,
            sessionOffsetSeconds: max(0, ProcessInfo.processInfo.systemUptime - startedAt),
            type: type, category: category, displayID: displayID, privacyReason: reason
        )
        guard let data = try? JSONCoding.lineEncoder.encode(observation) else { return }
        output?.write(data)
        output?.write(Data([0x0A]))
        observationCount += 1
    }

    func stream(_ stream: SCStream, didStopWithError error: Error) {
        let active = stateLock.withLock { !stopped && !paused }
        guard active else { return }
        if markRecoverableCaptureInterruption(error) { return }
        onFailure?(error)
    }
}
