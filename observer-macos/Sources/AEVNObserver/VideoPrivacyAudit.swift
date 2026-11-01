import AVFoundation
import AppKit
import CoreMedia
import Foundation
import Vision
import Darwin

// Independent, on-device check of the actual encoded movie. An unsafe movie
// is never approved for workflow processing, but a failed repair must not
// destroy the rest of a recording.
enum VideoPrivacyAudit {
    private enum RepairMode { case localized, expanded, conservative }

    // A single missed live mask should not discard an otherwise usable
    // workflow. Repair the encoded file on this Mac, then independently audit
    // the replacement before it can be marked complete or reviewed.
    static func checkAndRepair(_ url: URL, summary: ((Int, Int) -> Void)? = nil) async throws -> Int {
        do {
            return try await check(url, summary: summary)
        } catch AuditError.sensitiveFrame {
            // Try precise masks first. If compression or OCR leaves a value
            // readable, replace only the remaining unsafe frames with black
            // frames. The original stays in place until a replacement passes
            // a complete encoded-video audit and is atomically renamed.
            var source = url
            var temporaryFiles = [URL]()
            defer { temporaryFiles.forEach { try? FileManager.default.removeItem(at: $0) } }
            for mode in [RepairMode.localized, .expanded, .expanded, .conservative, .conservative] {
                let repaired = url.deletingLastPathComponent()
                    .appendingPathComponent(".privacy-repair-\(UUID().uuidString).mov")
                temporaryFiles.append(repaired)
                try await repair(source, to: repaired, mode: mode)
                do {
                    let checked = try await check(repaired, summary: summary)
                    guard Darwin.rename(repaired.path, url.path) == 0 else {
                        throw AuditError.repairFailed
                    }
                    return checked
                } catch AuditError.sensitiveFrame {
                    // This intermediate copy remains local and unavailable
                    // to AI. A second pass targets the exact encoded pixels.
                    source = repaired
                    continue
                }
            }
            throw AuditError.repairFailed
        }
    }

    private static func repair(_ source: URL, to destination: URL,
                               mode: RepairMode) async throws {
        let asset = AVURLAsset(url: source)
        guard let track = try await asset.loadTracks(withMediaType: .video).first else {
            throw AuditError.invalidVideo
        }
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ])
        reader.add(output)
        guard reader.startReading() else { throw AuditError.invalidVideo }
        var writer: RedactedVideoWriter?
        var previousTime = -1.0
        var frameCount = 0
        var repairedCount = 0
        while let sample = output.copyNextSampleBuffer() {
            guard let image = CMSampleBufferGetImageBuffer(sample) else { throw AuditError.invalidVideo }
            if writer == nil {
                writer = try RedactedVideoWriter(
                    outputURL: destination, width: CVPixelBufferGetWidth(image),
                    height: CVPixelBufferGetHeight(image), realTime: false
                )
            }
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = false
            request.minimumTextHeight = 0.008
            try VNImageRequestHandler(cvPixelBuffer: image, options: [:]).perform([request])
            let matches = PrivacyOCRValueDetector.detect(request.results ?? [])
            var masks = [CGRect]()
            if !matches.isEmpty {
                switch mode {
                case .localized:
                    masks = try localizedRepairMasks(image, observations: request.results ?? [])
                case .expanded:
                    masks = try localizedRepairMasks(image, observations: request.results ?? [], expandLines: true)
                case .conservative:
                    // A frame is sacrificed only if it still contains a
                    // detected value. Its timestamp and all other frames stay.
                    masks = [CGRect(x: 0, y: 0,
                                    width: CVPixelBufferGetWidth(image),
                                    height: CVPixelBufferGetHeight(image))]
                }
                if ProcessInfo.processInfo.environment["AEVN_DEBUG_AUDIT"] == "1" {
                    let t = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
                    fputs("AEVN repair mode=\(mode) t=\(t) rules=\(matches.map { ($0.ruleID, $0.box) }) masks=\(masks)\n", stderr)
                }
                repairedCount += 1
            }
            let sourceTime = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
            guard sourceTime.isFinite else { throw AuditError.invalidVideo }
            let time = max(0, sourceTime, previousTime + 1.0 / 600.0)
            guard try writer?.append(image, at: time, hidden: false, redactions: masks) == true else {
                throw AuditError.repairFailed
            }
            previousTime = time
            frameCount += 1
        }
        guard reader.status == .completed, frameCount > 0, repairedCount > 0,
              let writer else { throw AuditError.repairFailed }
        try await writer.finish(at: previousTime + 0.1)
    }

    // A mask can change Vision's line segmentation. Text missed in the first
    // read can become detectable after an adjacent value is covered. Re-read
    // the actual masked pixels instead of treating a second detection as proof
    // that only a whole-frame blackout can protect this frame.
    private static func localizedRepairMasks(_ image: CVPixelBuffer,
                                             observations: [VNRecognizedTextObservation],
                                             expandLines: Bool = false) throws -> [CGRect] {
        let size = CGSize(width: CVPixelBufferGetWidth(image), height: CVPixelBufferGetHeight(image))
        var current = observations
        var masks = [CGRect]()
        for _ in 0..<4 {
            guard !PrivacyOCRValueDetector.detect(current).isEmpty else { break }
            guard case .mask(let found) = SensitiveFrameRedaction.decide(current, size: size),
                  !found.isEmpty else { throw AuditError.repairFailed }
            masks.append(contentsOf: found)
            if expandLines {
                // Compression can reveal another fragment at a mask edge.
                // Cover its owning OCR line with a small margin; never turn
                // one localized detection into a whole-page rectangle.
                for match in PrivacyOCRValueDetector.detect(current) {
                    let line = current.map(\.boundingBox).filter { box in
                        !box.intersection(match.box).isEmpty && !box.intersection(match.box).isNull
                    }.reduce(match.box) { $0.union($1) }
                    masks.append(CGRect(x: line.minX * size.width - 24,
                                        y: (1 - line.maxY) * size.height - 16,
                                        width: line.width * size.width + 48,
                                        height: line.height * size.height + 32))
                }
            }
            let protected = try RedactedVideoWriter.maskedCopy(of: image, redactions: masks)
            let read = VNRecognizeTextRequest()
            read.recognitionLevel = .accurate
            read.usesLanguageCorrection = false
            read.minimumTextHeight = 0.008
            try VNImageRequestHandler(cvPixelBuffer: protected, options: [:]).perform([read])
            current = read.results ?? []
        }
        // Encoding can change OCR again. checkAndRepair still audits every
        // encoded frame and retains its conservative emergency fallback.
        return masks
    }

    static func check(_ url: URL, summary: ((Int, Int) -> Void)? = nil) async throws -> Int {
        let attributes = try url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
        guard attributes.isRegularFile == true, attributes.isSymbolicLink != true,
              (attributes.fileSize ?? 0) > 0 else { throw AuditError.invalidVideo }
        let asset = AVURLAsset(url: url)
        guard let track = try await asset.loadTracks(withMediaType: .video).first else {
            throw AuditError.invalidVideo
        }
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ])
        reader.add(output)
        guard reader.startReading() else { throw AuditError.invalidVideo }
        var checked = 0
        var black = 0
        while let sample = output.copyNextSampleBuffer() {
            guard let image = CMSampleBufferGetImageBuffer(sample) else { throw AuditError.invalidVideo }
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = false
            request.minimumTextHeight = 0.008
            try VNImageRequestHandler(cvPixelBuffer: image, options: [:]).perform([request])
            let detections = PrivacyOCRValueDetector.detect(request.results ?? [])
            if !detections.isEmpty {
                if ProcessInfo.processInfo.environment["AEVN_DEBUG_AUDIT"] == "1" {
                    let time = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
                    fputs("AEVN audit frame \(checked) t=\(time) rules=\(detections.map { ($0.ruleID, $0.box) })\n", stderr)
                }
                throw AuditError.sensitiveFrame
            }
            if isEffectivelyBlank(image) { black += 1 }
            checked += 1
        }
        guard reader.status == .completed, checked > 0 else { throw AuditError.invalidVideo }
        summary?(checked, black)
        return checked
    }

    // H.264 can leave a few bright compression pixels in an otherwise hidden
    // frame. Count those frames as blank for the capture-coverage warning.
    private static func isEffectivelyBlank(_ image: CVPixelBuffer) -> Bool {
        guard CVPixelBufferLockBaseAddress(image, .readOnly) == kCVReturnSuccess else { return false }
        defer { CVPixelBufferUnlockBaseAddress(image, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(image) else { return false }
        let stride = CVPixelBufferGetBytesPerRow(image)
        var visible = 0
        var sampled = 0
        for y in Swift.stride(from: 0, to: CVPixelBufferGetHeight(image), by: 12) {
            for x in Swift.stride(from: 0, to: CVPixelBufferGetWidth(image), by: 12) {
                let pixel = base.advanced(by: y * stride + x * 4).assumingMemoryBound(to: UInt8.self)
                if pixel[0] > 8 || pixel[1] > 8 || pixel[2] > 8 { visible += 1 }
                sampled += 1
            }
        }
        return sampled > 0 && Double(visible) / Double(sampled) < 0.01
    }

    enum AuditError: LocalizedError {
        case invalidVideo, sensitiveFrame, repairFailed
        var errorDescription: String? {
            switch self {
            case .invalidVideo: "The saved video could not be read. The session was kept locally for recovery."
            case .sensitiveFrame: "Sensitive content remained visible after local review. The session was kept locally for repair."
            case .repairFailed: "Sensitive content could not be safely covered yet. The session was kept locally for repair."
            }
        }
    }

    static func selfTest() async throws {
        let directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("aevn-video-audit-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }

        let cleanURL = directory.appendingPathComponent("clean.mov")
        let clean = try RedactedVideoWriter(outputURL: cleanURL, width: 1280, height: 720)
        try clean.append(makeCanaryFrame(text: "Invoice approved"), at: 0, hidden: false)
        try await clean.finish(at: 1)
        guard try await check(cleanURL) > 0 else { throw AuditError.invalidVideo }

        // Abrupt process exit must leave a readable movie. A child process
        // deliberately skips finishWriting, as a real crash would.
        let interruptedURL = directory.appendingPathComponent("interrupted.mov")
        let process = Process()
        process.executableURL = URL(fileURLWithPath: CommandLine.arguments[0])
        process.arguments = ["fragment-canary", interruptedURL.path]
        try process.run()
        process.waitUntilExit()
        guard process.terminationStatus == 0,
              try await check(interruptedURL) >= 10 else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 16,
                          userInfo: [NSLocalizedDescriptionKey: "Interrupted recording was not readable"])
        }

        let fullHDURL = directory.appendingPathComponent("full-hd.mov")
        let fullHD = try RedactedVideoWriter(outputURL: fullHDURL,
                                             width: RecordedVideoFormat.width,
                                             height: RecordedVideoFormat.height)
        try fullHD.append(makeCanaryFrame(text: "Invoice approved",
                                          width: RecordedVideoFormat.width,
                                          height: RecordedVideoFormat.height), at: 0, hidden: false)
        try await fullHD.finish(at: 1)
        let fullHDAsset = AVURLAsset(url: fullHDURL)
        guard let fullHDTrack = try await fullHDAsset.loadTracks(withMediaType: .video).first,
              try await fullHDTrack.load(.naturalSize) == RecordedVideoFormat.size,
              try await check(fullHDURL) > 0 else { throw AuditError.invalidVideo }

        let canaryURL = directory.appendingPathComponent("canary.mov")
        let canary = try RedactedVideoWriter(outputURL: canaryURL, width: 1280, height: 720)
        let frame = try makeCanaryFrame()
        try canary.append(frame, at: 1, hidden: false)
        try await canary.finish(at: 2)
        var rejected = false
        do {
            _ = try await check(canaryURL)
        } catch AuditError.sensitiveFrame {
            // The encoded frame must be rejected, not just the in-memory image.
            rejected = true
        }
        guard rejected else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "Encoded sensitive frame was not rejected"])
        }
        guard try await checkAndRepair(canaryURL) > 0,
              try await hasVisibleSafeStripeAndHiddenSecret(canaryURL) else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 12,
                          userInfo: [NSLocalizedDescriptionKey: "Encoded sensitive frame was not repaired safely"])
        }

        // Localized repair must preserve every frame and its visible margin
        // when several credential lines share a raster. Exercise more than
        // one glyph scale; a passing audit obtained by blacking frames fails.
        for fontSize in [CGFloat(24), CGFloat(34)] {
            let url = directory.appendingPathComponent("multi-field-\(Int(fontSize)).mov")
            let writer = try RedactedVideoWriter(outputURL: url, width: 1280, height: 720,
                                                 realTime: false)
            let mixed = try makeCanaryFrame(
                text: "Password: bluebird73\nAPI key: sk-abcdefghijklmnopqrstuv\nCard number: 4111 1111 1111 1111",
                fontSize: fontSize)
            try writer.append(mixed, at: 0, hidden: false)
            try writer.append(makeCanaryFrame(text: "Invoice approved"), at: 1, hidden: false)
            try await writer.finish(at: 2)
            var blank = 0
            guard try await checkAndRepair(url, summary: { _, count in blank = count }) == 2,
                  blank == 0, try await hasReadableText("Invoice approved", in: url) else {
                throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 17,
                              userInfo: [NSLocalizedDescriptionKey: "Multi-field regional repair lost a frame or ordinary work"])
            }
        }

        // A repair failure must cost at most the unsafe frame, never an
        // entire multi-hour session. Verify that the conservative path keeps
        // its neighboring safe frames and original timeline.
        let rescueSource = directory.appendingPathComponent("rescue-source.mov")
        let rescueOutput = directory.appendingPathComponent("rescue-output.mov")
        let rescueWriter = try RedactedVideoWriter(outputURL: rescueSource, width: 1280, height: 720)
        try rescueWriter.append(makeCanaryFrame(text: "Invoice approved"), at: 0, hidden: false)
        try rescueWriter.append(frame, at: 1, hidden: false)
        try rescueWriter.append(makeCanaryFrame(text: "Order shipped"), at: 2, hidden: false)
        try await rescueWriter.finish(at: 3)
        try await repair(rescueSource, to: rescueOutput, mode: .conservative)
        var rescueBlackFrames = 0
        let rescueFrames = try await check(rescueOutput) { _, black in rescueBlackFrames = black }
        guard rescueFrames >= 3, rescueBlackFrames == 1,
              try await hasReadableText("Invoice approved", in: rescueOutput),
              try await hasReadableText("Order shipped", in: rescueOutput) else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 15,
                          userInfo: [NSLocalizedDescriptionKey: "Conservative repair lost safe work or timeline"])
        }

        // Notes and other editors often show an arbitrary value after a field
        // label. A synthetic labelled value must fail the encoded-video audit
        // even when it does not match a provider-specific token format or Luhn.
        for (labelType, labelled) in [("key", "API Key - syntheticValue123"),
                                      ("card", "Card number: 1234123456785432"),
                                      ("aadhaar", "Aadhaar no. - 1234 5678 9012"),
                                      ("mobile", "Mobile number - +91 98765 43210"),
                                      ("verification", "Verification code - 123456"),
                                      ("email", "person@example.com")] {
            let labelledURL = directory.appendingPathComponent("labelled-\(UUID().uuidString).mov")
            let labelledWriter = try RedactedVideoWriter(outputURL: labelledURL, width: 1280, height: 720)
            let labelledFrame = try makeCanaryFrame(text: labelled, fontSize: 28)
            let labelledRecognition = VNRecognizeTextRequest()
            labelledRecognition.recognitionLevel = .accurate
            labelledRecognition.usesLanguageCorrection = false
            labelledRecognition.minimumTextHeight = 0.008
            try VNImageRequestHandler(cvPixelBuffer: labelledFrame, options: [:]).perform([labelledRecognition])
            guard !PrivacyOCRValueDetector.detect(labelledRecognition.results ?? []).isEmpty else {
                throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 9,
                              userInfo: [NSLocalizedDescriptionKey: "Labelled \(labelType) source frame was not recognized"])
            }
            guard case .mask(let labelledMasks) = SensitiveFrameRedaction.decide(
                labelledRecognition.results ?? [], size: CGSize(width: 1280, height: 720)
            ), !labelledMasks.isEmpty else {
                throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 10,
                              userInfo: [NSLocalizedDescriptionKey: "Labelled \(labelType) value had no mask"])
            }
            try labelledWriter.append(labelledFrame, at: 1, hidden: false)
            try await labelledWriter.finish(at: 2)
            do {
                _ = try await check(labelledURL)
                throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 8,
                              userInfo: [NSLocalizedDescriptionKey: "Labelled \(labelType) value passed the encoded-video audit"])
            } catch AuditError.sensitiveFrame {
                // Expected: this video is unsafe until the value is masked.
            }
            guard try await checkAndRepair(labelledURL) > 0 else {
                throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 13,
                              userInfo: [NSLocalizedDescriptionKey: "Labelled \(labelType) video was not repaired"])
            }
            let labelledMaskedURL = directory.appendingPathComponent("labelled-masked-\(UUID().uuidString).mov")
            let labelledMaskedWriter = try RedactedVideoWriter(outputURL: labelledMaskedURL,
                                                               width: 1280, height: 720)
            try labelledMaskedWriter.append(labelledFrame, at: 1, hidden: false,
                                            redactions: labelledMasks)
            try await labelledMaskedWriter.finish(at: 2)
            guard try await check(labelledMaskedURL) > 0 else {
                throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 11,
                              userInfo: [NSLocalizedDescriptionKey: "Labelled \(labelType) mask did not pass audit"])
            }
        }

        let maskedURL = directory.appendingPathComponent("masked.mov")
        let masked = try RedactedVideoWriter(outputURL: maskedURL, width: 1280, height: 720)
        try masked.append(frame, at: 1, hidden: false,
                          redactions: [CGRect(x: 80, y: 0, width: 1050, height: 720)])
        try masked.append(frame, at: 1.5, hidden: true)
        try await masked.finish(at: 2)
        var blankFrames = 0
        let maskedFrames = try await check(maskedURL) { _, black in blankFrames = black }
        guard maskedFrames >= 2, masked.hiddenFrameCount == 1, blankFrames == 0,
              masked.firstApprovedAt == 1,
              try await hasVisibleSafeStripeAndHiddenSecret(maskedURL) else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 2,
                          userInfo: [NSLocalizedDescriptionKey: "Held frame did not preserve the last safe pixels"])
        }

        for ordinary in ["How password fields work", "API key documentation", "Invoice approved"] {
            let frame = try makeCanaryFrame(text: ordinary, fontSize: 44)
            let recognition = VNRecognizeTextRequest()
            recognition.recognitionLevel = .accurate
            recognition.usesLanguageCorrection = false
            try VNImageRequestHandler(cvPixelBuffer: frame, options: [:]).perform([recognition])
            guard case .clear = SensitiveFrameRedaction.decide(recognition.results ?? [], size: CGSize(width: 1280, height: 720)) else {
                throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 5, userInfo: [NSLocalizedDescriptionKey: "Ordinary documentation was masked"])
            }
        }

        // A revealed, arbitrary password must be covered at the raster's
        // current position even after the containing window moves. It has no
        // token prefix for the ordinary secret-pattern matcher to recognize.
        let movingURL = directory.appendingPathComponent("moving-password.mov")
        let movingWriter = try RedactedVideoWriter(outputURL: movingURL, width: 1280, height: 720)
        for (index, x) in [CGFloat(180), CGFloat(420), CGFloat(650)].enumerated() {
            let frame = try makeRevealedPasswordFrame(x: x)
            let recognition = VNRecognizeTextRequest()
            recognition.recognitionLevel = .accurate
            recognition.usesLanguageCorrection = false
            try VNImageRequestHandler(cvPixelBuffer: frame, options: [:]).perform([recognition])
            let lines = (recognition.results ?? []).compactMap { observation -> (String, CGRect)? in
                guard let value = observation.topCandidates(1).first?.string else { return nil }
                return (value, observation.boundingBox)
            }
            let valueBox = lines.first { $0.0 == "bluebird73" }?.1
            guard let valueBox,
                  PrivacyOCRValueDetector.detect(recognition.results ?? [])
                    .contains(where: { $0.ruleID == "P03.revealed-password" }),
                  case .mask(let masks) = SensitiveFrameRedaction.decide(
                    recognition.results ?? [], size: CGSize(width: 1280, height: 720)),
                  masks.contains(where: { $0.contains(CGPoint(
                    x: valueBox.midX * 1280, y: (1 - valueBox.midY) * 720)) }),
                  !masks.contains(where: { $0.contains(CGPoint(x: 1130, y: 65)) }) else {
                throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 12,
                              userInfo: [NSLocalizedDescriptionKey: "Moved revealed password was not raster-masked"])
            }
            try movingWriter.append(frame, at: Double(index), hidden: false, redactions: masks)
        }
        try await movingWriter.finish(at: 3)
        guard try await check(movingURL) == 3 else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 14,
                          userInfo: [NSLocalizedDescriptionKey: "Moving password escaped encoded-video review"])
        }

        // Independent geometry oracle: compare the original glyph pixels
        // with the protected raster, rather than declaring success just
        // because the same OCR detector no longer recognizes a value.
        let stackedURL = directory.appendingPathComponent("stacked-fields.mov")
        let stackedWriter = try RedactedVideoWriter(outputURL: stackedURL, width: 1280, height: 720,
                                                    realTime: false)
        var stackedCount = 0
        for fontSize in [CGFloat(20), CGFloat(31)] {
            for gap in [CGFloat(10), CGFloat(24)] {
                for x in [CGFloat(110), CGFloat(620)] {
                    for clipped in [false, true] {
                        let (frame, valueBounds) = try makeStackedFieldFrame(
                            x: x, y: x < 200 ? 180 : 420, fontSize: fontSize, gap: gap,
                            label: clipped ? "Passwor" : "Password")
                        let read = VNRecognizeTextRequest()
                        read.recognitionLevel = .accurate
                        read.usesLanguageCorrection = false
                        read.minimumTextHeight = 0.008
                        try VNImageRequestHandler(cvPixelBuffer: frame, options: [:]).perform([read])
                        guard case .mask(let masks) = SensitiveFrameRedaction.decide(
                            read.results ?? [], size: CGSize(width: 1280, height: 720)) else {
                            throw AuditError.repairFailed
                        }
                        let protected = try RedactedVideoWriter.maskedCopy(of: frame, redactions: masks)
                        guard glyphsAreHidden(source: frame, protected: protected, in: valueBounds) else {
                            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 18,
                                userInfo: [NSLocalizedDescriptionKey:
                                    "Stacked field leaked pixels: font=\(fontSize), gap=\(gap), clipped=\(clipped)"])
                        }
                        try stackedWriter.append(frame, at: Double(stackedCount), hidden: false, redactions: masks)
                        stackedCount += 1
                    }
                }
            }
        }
        try await stackedWriter.finish(at: Double(stackedCount))
        var stackedBlack = 0
        guard try await check(stackedURL, summary: { _, black in stackedBlack = black }) == stackedCount,
              stackedBlack == 0, try await hasReadableText("Invoice approved", in: stackedURL) else {
            throw AuditError.repairFailed
        }

        let tokenFrame = try makeCanaryFrame(text: "sk-abcdefghijklmnopqrstuv", fontSize: 50)
        let recognition = VNRecognizeTextRequest()
        recognition.recognitionLevel = .accurate
        recognition.usesLanguageCorrection = false
        recognition.minimumTextHeight = 0.008
        try VNImageRequestHandler(cvPixelBuffer: tokenFrame, options: [:]).perform([recognition])
        guard case .mask(let rectangles) = SensitiveFrameRedaction.decide(
            recognition.results ?? [], size: CGSize(width: 1280, height: 720)
        ), !rectangles.isEmpty else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 3,
                          userInfo: [NSLocalizedDescriptionKey: "The in-memory token was not located for redaction"])
        }
        let detectedURL = directory.appendingPathComponent("detected-mask.mov")
        let detected = try RedactedVideoWriter(outputURL: detectedURL, width: 1280, height: 720)
        try detected.append(tokenFrame, at: 1, hidden: false, redactions: rectangles)
        try await detected.finish(at: 2)
        guard try await check(detectedURL) > 0,
              try await hasVisibleSafeStripeAndHiddenSecret(detectedURL) else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 4,
                          userInfo: [NSLocalizedDescriptionKey: "Detected token was visible after redaction"])
        }

        // A BEGIN marker alone is not enough: the visible key body must be
        // covered, while normal work in another column remains untouched.
        let keyFrame = try makeKeyBlockFrame()
        let keyRecognition = VNRecognizeTextRequest()
        keyRecognition.recognitionLevel = .accurate
        keyRecognition.usesLanguageCorrection = false
        try VNImageRequestHandler(cvPixelBuffer: keyFrame, options: [:]).perform([keyRecognition])
        let keyLines = (keyRecognition.results ?? []).compactMap { observation -> (String, CGRect)? in
            guard let line = observation.topCandidates(1).first?.string else { return nil }
            return (line, observation.boundingBox)
        }
        guard let body = keyLines.first(where: { $0.0.contains("SYNTHETICKEYMATERIAL") }),
              case .mask(let keyMasks) = SensitiveFrameRedaction.decide(
                keyRecognition.results ?? [], size: CGSize(width: 1280, height: 720)) else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 6,
                          userInfo: [NSLocalizedDescriptionKey: "Private-key block was not recognized"])
        }
        let bodyCenter = CGPoint(x: body.1.midX * 1280, y: (1 - body.1.midY) * 720)
        let bodyMasked = keyMasks.contains(where: { $0.contains(bodyCenter) })
        let safeMasked = keyMasks.contains(where: { $0.contains(CGPoint(x: 1030, y: 340)) })
        guard bodyMasked, !safeMasked else {
            throw NSError(domain: "AEVNVideoPrivacySelfTest", code: 7,
                          userInfo: [NSLocalizedDescriptionKey: "Private-key block geometry: body=\(bodyMasked), safe=\(safeMasked)"])
        }
    }

    static func writeUnfinishedCanary(to url: URL) throws {
        let writer = try RedactedVideoWriter(outputURL: url, width: 1280,
                                             height: 720, realTime: false)
        let frame = try makeCanaryFrame(text: "Invoice approved")
        for second in 0..<22 {
            guard try writer.append(frame, at: Double(second), hidden: false) else {
                throw AuditError.invalidVideo
            }
        }
        // Allow the compression queue to publish its completed fragments;
        // a live recorder naturally has this wall-clock time between frames.
        Thread.sleep(forTimeInterval: 2)
        // Do not call finishWriting or deinit cleanly; exercise the fragment
        // checkpoint exactly as it would be left by an unexpected exit.
        Darwin._exit(0)
    }

    private static func hasVisibleSafeStripeAndHiddenSecret(_ url: URL) async throws -> Bool {
        let asset = AVURLAsset(url: url)
        guard let track = try await asset.loadTracks(withMediaType: .video).first else { return false }
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ])
        reader.add(output)
        guard reader.startReading() else { return false }
        var passed = false
        while let sample = output.copyNextSampleBuffer(),
              let image = CMSampleBufferGetImageBuffer(sample) {
            CVPixelBufferLockBaseAddress(image, .readOnly)
            if let base = CVPixelBufferGetBaseAddress(image) {
                let bytes = base.assumingMemoryBound(to: UInt8.self)
                let stride = CVPixelBufferGetBytesPerRow(image)
                let stripe = bytes.advanced(by: 360 * stride + 30 * 4)
                let secret = bytes.advanced(by: 360 * stride + 350 * 4)
                let stripeVisible = stripe[0] > 35 || stripe[1] > 35 || stripe[2] > 35
                let secretHidden = secret[0] < 25 && secret[1] < 25 && secret[2] < 25
                if stripeVisible && secretHidden { passed = true }
            }
            CVPixelBufferUnlockBaseAddress(image, .readOnly)
        }
        return reader.status == .completed && passed
    }

    private static func hasReadableText(_ text: String, in url: URL) async throws -> Bool {
        let asset = AVURLAsset(url: url)
        guard let track = try await asset.loadTracks(withMediaType: .video).first else { return false }
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ])
        reader.add(output)
        guard reader.startReading() else { return false }
        var found = false
        while let sample = output.copyNextSampleBuffer(),
              let image = CMSampleBufferGetImageBuffer(sample) {
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            try VNImageRequestHandler(cvPixelBuffer: image, options: [:]).perform([request])
            let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
            if lines.contains(where: { $0.localizedCaseInsensitiveContains(text) }) { found = true }
        }
        return reader.status == .completed && found
    }

    private static func makeCanaryFrame(text: String = "sk-abcdefghijklmnopqrstuv", fontSize: CGFloat = 50,
                                        width: Int = 1280, height: Int = 720) throws -> CVPixelBuffer {
        var frame: CVPixelBuffer?
        let status = CVPixelBufferCreate(kCFAllocatorDefault, width, height,
                                         kCVPixelFormatType_32BGRA,
                                         [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &frame)
        guard status == kCVReturnSuccess, let frame else { throw AuditError.invalidVideo }
        CVPixelBufferLockBaseAddress(frame, [])
        defer { CVPixelBufferUnlockBaseAddress(frame, []) }
        guard let base = CVPixelBufferGetBaseAddress(frame),
              let context = CGContext(data: base, width: width, height: height,
                                      bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(frame),
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue |
                                          CGBitmapInfo.byteOrder32Little.rawValue) else {
            throw AuditError.invalidVideo
        }
        context.setFillColor(NSColor.black.cgColor)
        context.fill(CGRect(x: 0, y: 0, width: width, height: height))
        context.setFillColor(NSColor.systemBlue.cgColor)
        context.fill(CGRect(x: 0, y: 0, width: 60, height: height))
        let graphics = NSGraphicsContext(cgContext: context, flipped: false)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = graphics
        (text as NSString).draw(
            at: NSPoint(x: 100, y: 300),
            withAttributes: [.font: NSFont.monospacedSystemFont(ofSize: fontSize, weight: .bold),
                             .foregroundColor: NSColor.white]
        )
        NSGraphicsContext.restoreGraphicsState()
        return frame
    }

    private static func makeKeyBlockFrame() throws -> CVPixelBuffer {
        let frame = try makeCanaryFrame(text: "", width: 1280, height: 720)
        guard CVPixelBufferLockBaseAddress(frame, []) == kCVReturnSuccess else { throw AuditError.invalidVideo }
        defer { CVPixelBufferUnlockBaseAddress(frame, []) }
        guard let base = CVPixelBufferGetBaseAddress(frame),
              let context = CGContext(data: base, width: 1280, height: 720,
                                      bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(frame),
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue |
                                          CGBitmapInfo.byteOrder32Little.rawValue) else { throw AuditError.invalidVideo }
        let graphics = NSGraphicsContext(cgContext: context, flipped: false)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = graphics
        for (line, y) in [("-----BEGIN PRIVATE KEY-----", 430.0),
                          ("SYNTHETICKEYMATERIAL1234567890", 350.0),
                          ("-----END PRIVATE KEY-----", 270.0)] {
            (line as NSString).draw(at: NSPoint(x: 100, y: y),
                withAttributes: [.font: NSFont.monospacedSystemFont(ofSize: 38, weight: .bold),
                                 .foregroundColor: NSColor.white])
        }
        ("Invoice approved" as NSString).draw(at: NSPoint(x: 900, y: 350),
            withAttributes: [.font: NSFont.systemFont(ofSize: 26), .foregroundColor: NSColor.white])
        NSGraphicsContext.restoreGraphicsState()
        return frame
    }

    private static func makeRevealedPasswordFrame(x: CGFloat) throws -> CVPixelBuffer {
        let frame = try makeCanaryFrame(text: "", width: 1280, height: 720)
        guard CVPixelBufferLockBaseAddress(frame, []) == kCVReturnSuccess else { throw AuditError.invalidVideo }
        defer { CVPixelBufferUnlockBaseAddress(frame, []) }
        guard let base = CVPixelBufferGetBaseAddress(frame),
              let context = CGContext(data: base, width: 1280, height: 720,
                                      bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(frame),
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue |
                                          CGBitmapInfo.byteOrder32Little.rawValue) else { throw AuditError.invalidVideo }
        let graphics = NSGraphicsContext(cgContext: context, flipped: false)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = graphics
        ("bluebird73" as NSString).draw(at: NSPoint(x: x, y: 365), withAttributes: [
            .font: NSFont.systemFont(ofSize: 31), .foregroundColor: NSColor.white])
        ("Show password" as NSString).draw(at: NSPoint(x: x + 24, y: 310), withAttributes: [
            .font: NSFont.systemFont(ofSize: 25), .foregroundColor: NSColor.white])
        ("SAFE" as NSString).draw(at: NSPoint(x: 1090, y: 640), withAttributes: [
            .font: NSFont.systemFont(ofSize: 25), .foregroundColor: NSColor.white])
        NSGraphicsContext.restoreGraphicsState()
        return frame
    }

    private static func makeStackedFieldFrame(x: CGFloat, y: CGFloat, fontSize: CGFloat,
                                               gap: CGFloat, label: String) throws -> (CVPixelBuffer, CGRect) {
        let frame = try makeCanaryFrame(text: "", width: 1280, height: 720)
        CVPixelBufferLockBaseAddress(frame, [])
        defer { CVPixelBufferUnlockBaseAddress(frame, []) }
        guard let base = CVPixelBufferGetBaseAddress(frame),
              let context = CGContext(data: base, width: 1280, height: 720,
                bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(frame),
                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo:
                    CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue) else {
            throw AuditError.invalidVideo
        }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
        defer { NSGraphicsContext.restoreGraphicsState() }
        let attributes: [NSAttributedString.Key: Any] = [
            .font: NSFont.monospacedSystemFont(ofSize: fontSize, weight: .regular),
            .foregroundColor: NSColor.white]
        let value = "Cedar-Willow-849!" as NSString
        let size = value.size(withAttributes: attributes)
        value.draw(at: NSPoint(x: x + 12, y: y), withAttributes: attributes)
        (label as NSString).draw(at: NSPoint(x: x, y: y + size.height + gap), withAttributes: attributes)
        ("Invoice approved" as NSString).draw(at: NSPoint(x: 850, y: 650), withAttributes: attributes)
        return (frame, CGRect(x: x + 12, y: 720 - y - size.height,
                              width: size.width, height: size.height).integral)
    }

    private static func glyphsAreHidden(source: CVPixelBuffer, protected: CVPixelBuffer,
                                        in bounds: CGRect) -> Bool {
        CVPixelBufferLockBaseAddress(source, .readOnly)
        CVPixelBufferLockBaseAddress(protected, .readOnly)
        defer {
            CVPixelBufferUnlockBaseAddress(source, .readOnly)
            CVPixelBufferUnlockBaseAddress(protected, .readOnly)
        }
        guard let raw = CVPixelBufferGetBaseAddress(source)?.assumingMemoryBound(to: UInt8.self),
              let masked = CVPixelBufferGetBaseAddress(protected)?.assumingMemoryBound(to: UInt8.self) else {
            return false
        }
        let clipped = bounds.intersection(CGRect(x: 0, y: 0, width: 1280, height: 720))
        guard !clipped.isNull else { return false }
        var checked = 0
        for y in Int(clipped.minY)..<Int(clipped.maxY) {
            for x in Int(clipped.minX)..<Int(clipped.maxX) {
                let a = y * CVPixelBufferGetBytesPerRow(source) + x * 4
                let b = y * CVPixelBufferGetBytesPerRow(protected) + x * 4
                if raw[a] > 150 && raw[a + 1] > 150 && raw[a + 2] > 150 {
                    checked += 1
                    if masked[b] > 32 || masked[b + 1] > 32 || masked[b + 2] > 32 { return false }
                }
            }
        }
        return checked > 30
    }
}
