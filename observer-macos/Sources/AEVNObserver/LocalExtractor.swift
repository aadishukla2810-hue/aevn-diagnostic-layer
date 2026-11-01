import AVFoundation
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

private struct SamplePoint {
    let sourceChunk: String
    let displayID: UInt32?
    let sessionOffsetSeconds: Double
    let chunkOffsetSeconds: Double
    let fingerprint: [UInt8]
    let visualChangeScore: Double
}

final class LocalExtractor {
    private let sessionDirectory: URL
    private let manifest: SessionManifest
    private let observationsURL: URL
    private let contextURL: URL
    private let sampleIntervalSeconds: Double
    private let visualChangeThreshold: Double

    init(
        sessionDirectory: URL,
        sampleIntervalSeconds: Double = 1.0,
        visualChangeThreshold: Double = 0.008
    ) throws {
        self.sessionDirectory = sessionDirectory
        self.sampleIntervalSeconds = sampleIntervalSeconds
        self.visualChangeThreshold = visualChangeThreshold
        let manifestURL = sessionDirectory.appendingPathComponent("manifest.json")
        self.manifest = try JSONCoding.decoder.decode(
            SessionManifest.self,
            from: Data(contentsOf: manifestURL)
        )
        guard manifest.captureMode != "redacted_video" else {
            throw NSError(domain: "AEVNObserver", code: 21, userInfo: [
                NSLocalizedDescriptionKey: "Protected sessions cannot create raw text or preview files"
            ])
        }
        guard !manifest.videoChunks.isEmpty else {
            throw NSError(domain: "AEVNObserver", code: 20, userInfo: [
                NSLocalizedDescriptionKey: "Event-only sessions contain no video to extract"
            ])
        }
        self.observationsURL = sessionDirectory.appendingPathComponent("observations.jsonl")
        self.contextURL = sessionDirectory.appendingPathComponent("agent-context.md")
    }

    func run() async throws -> (kept: Int, sampled: Int) {
        let activityEvents = try loadActivityEvents()
        var priorSampleFingerprint: [UInt8]?
        var sessionOffset = 0.0
        var sampled = 0
        var samples: [SamplePoint] = []

        // Pass one records lightweight fingerprints for every sampled second.
        // We deliberately choose representative frames only after the complete
        // activity timeline is available, so loading states and app-switch
        // transitions do not become evidence cards.
        for chunkName in manifest.videoChunks {
            let chunkURL = sessionDirectory.appendingPathComponent(chunkName)
            let asset = AVURLAsset(url: chunkURL)
            let duration = try await asset.load(.duration).seconds
            guard duration.isFinite, duration > 0 else { continue }
            let generator = makeGenerator(asset: asset)

            var second = 0.0
            while second < duration {
                sampled += 1
                let time = CMTime(seconds: second, preferredTimescale: 600)
                let image = try await image(from: generator, at: time)
                let fingerprint = try makeFingerprint(image)
                let change = difference(fingerprint, priorSampleFingerprint)
                samples.append(SamplePoint(
                    sourceChunk: chunkName,
                    displayID: displayID(from: chunkName),
                    sessionOffsetSeconds: sessionOffset + second,
                    chunkOffsetSeconds: second,
                    fingerprint: fingerprint,
                    visualChangeScore: change
                ))
                priorSampleFingerprint = fingerprint
                second += sampleIntervalSeconds
            }
            sessionOffset += duration
        }

        let selectedSamples = selectRepresentativeSamples(samples, events: activityEvents)
        FileManager.default.createFile(atPath: observationsURL.path, contents: nil)
        let output = try FileHandle(forWritingTo: observationsURL)
        defer { try? output.close() }

        var kept = 0
        var observations: [FrameObservation] = []

        // Pass two decodes only the selected stable evidence frames.
        for sample in selectedSamples {
            let chunkURL = sessionDirectory.appendingPathComponent(sample.sourceChunk)
            let asset = AVURLAsset(url: chunkURL)
            let generator = makeGenerator(asset: asset)
            let time = CMTime(seconds: sample.chunkOffsetSeconds, preferredTimescale: 600)
            let image = try await image(from: generator, at: time)
            let context = context(at: sample.sessionOffsetSeconds, events: activityEvents)
            let text = try recognizeText(image)
            let previewFile = kept < 18 ? try writePreview(image, index: kept + 1) : nil
            let observation = FrameObservation(
                schemaVersion: "1.1",
                observationID: UUID().uuidString,
                sessionID: manifest.sessionID,
                sourceChunk: sample.sourceChunk,
                sessionOffsetSeconds: sample.sessionOffsetSeconds,
                chunkOffsetSeconds: sample.chunkOffsetSeconds,
                visualChangeScore: sample.visualChangeScore,
                applicationName: context?.applicationName,
                windowTitle: context?.windowTitle,
                visibleText: text,
                previewFile: previewFile,
                displayID: sample.displayID ?? context?.displayID
            )
            let data = try JSONCoding.lineEncoder.encode(observation)
            output.write(data)
            output.write(Data([0x0A]))
            observations.append(observation)
            kept += 1
        }
        try output.synchronize()

        let transitions = activityEvents
            .filter { $0.type == "foreground_context_changed" || $0.type == "display_context_changed" }
            .map(timelineEvent)
        let markdown = makeAgentContext(observations: observations, transitions: transitions, sampled: sampled)
        try markdown.write(to: contextURL, atomically: true, encoding: .utf8)
        return (kept, sampled)
    }

    private func makeGenerator(asset: AVURLAsset) -> AVAssetImageGenerator {
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.requestedTimeToleranceBefore = CMTime(seconds: 0.15, preferredTimescale: 600)
        generator.requestedTimeToleranceAfter = CMTime(seconds: 0.15, preferredTimescale: 600)
        return generator
    }

    private func selectRepresentativeSamples(
        _ samples: [SamplePoint],
        events: [ActivityEvent]
    ) -> [SamplePoint] {
        guard !samples.isEmpty else { return [] }
        let transitions = events.filter {
            $0.type == "foreground_context_changed" || $0.type == "display_context_changed"
        }
        var selected = Set<Int>()

        if !transitions.isEmpty {
            for (position, transition) in transitions.enumerated() {
                let start = max(0, transition.monotonicSeconds)
                let end = position + 1 < transitions.count
                    ? transitions[position + 1].monotonicSeconds
                    : (samples.last!.sessionOffsetSeconds + sampleIntervalSeconds)
                let duration = end - start
                let minimumDuration = transition.type == "display_context_changed" ? 0.75 : 2.25
                guard duration >= minimumDuration else { continue }

                let settledStart = start + min(transition.type == "display_context_changed" ? 0.25 : 1.5, duration * 0.28)
                let settledEnd = end - min(transition.type == "display_context_changed" ? 0.15 : 0.75, duration * 0.16)
                var candidates = samples.indices.filter {
                    samples[$0].sessionOffsetSeconds >= settledStart
                        && samples[$0].sessionOffsetSeconds <= settledEnd
                }
                if candidates.isEmpty {
                    candidates = samples.indices.filter {
                        samples[$0].sessionOffsetSeconds >= start
                            && samples[$0].sessionOffsetSeconds < end
                    }
                }
                guard !candidates.isEmpty else { continue }
                let best = candidates.min { stabilityScore($0, samples) < stabilityScore($1, samples) }!
                selected.insert(best)
            }
        }

        // Every display segment contributes evidence even when its contents are
        // static and ScreenCaptureKit emits only a short initial frame run.
        for chunk in Set(samples.map(\.sourceChunk)) {
            let indices = samples.indices.filter { samples[$0].sourceChunk == chunk }
            guard !indices.isEmpty,
                  !selected.contains(where: { samples[$0].sourceChunk == chunk }) else { continue }
            selected.insert(indices[indices.count / 2])
        }

        // Fallback for old sessions without usable activity events, plus stable
        // in-app changes whose window title did not change.
        if selected.isEmpty {
            selected.insert(min(1, samples.count - 1))
        }
        if samples.count >= 3 {
            for index in 1..<(samples.count - 1) {
                let stableBefore = difference(samples[index].fingerprint, samples[index - 1].fingerprint)
                let stableAfter = difference(samples[index].fingerprint, samples[index + 1].fingerprint)
                guard max(stableBefore, stableAfter) <= 0.010 else { continue }
                let farFromExisting = selected.allSatisfy {
                    abs(samples[$0].sessionOffsetSeconds - samples[index].sessionOffsetSeconds) >= 3.0
                }
                let visuallyNew = selected.allSatisfy {
                    difference(samples[$0].fingerprint, samples[index].fingerprint) >= visualChangeThreshold
                }
                if farFromExisting && visuallyNew { selected.insert(index) }
                if selected.count >= 18 { break }
            }
        }

        return selected.sorted().prefix(18).map { samples[$0] }
    }

    private func displayID(from chunkName: String) -> UInt32? {
        guard let marker = chunkName.range(of: "-display-") else { return nil }
        let suffix = chunkName[marker.upperBound...]
        return UInt32(suffix.prefix { $0.isNumber })
    }

    private func stabilityScore(_ index: Int, _ samples: [SamplePoint]) -> Double {
        var values: [Double] = []
        if index > 0 { values.append(difference(samples[index].fingerprint, samples[index - 1].fingerprint)) }
        if index + 1 < samples.count { values.append(difference(samples[index].fingerprint, samples[index + 1].fingerprint)) }
        return values.isEmpty ? 1 : values.reduce(0, +) / Double(values.count)
    }

    private func context(at seconds: Double, events: [ActivityEvent]) -> ActivityEvent? {
        events.last { $0.monotonicSeconds <= seconds + 0.35 }
    }

    private func image(from generator: AVAssetImageGenerator, at time: CMTime) async throws -> CGImage {
        try await withCheckedThrowingContinuation { continuation in
            generator.generateCGImageAsynchronously(for: time) { image, _, error in
                if let image {
                    continuation.resume(returning: image)
                } else {
                    continuation.resume(throwing: error ?? NSError(
                        domain: "AEVNObserver",
                        code: 10,
                        userInfo: [NSLocalizedDescriptionKey: "Could not decode a video frame"]
                    ))
                }
            }
        }
    }

    private func makeFingerprint(_ image: CGImage) throws -> [UInt8] {
        let width = 16
        let height = 16
        var pixels = [UInt8](repeating: 0, count: width * height)
        guard let context = CGContext(
            data: &pixels,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: width,
            space: CGColorSpaceCreateDeviceGray(),
            bitmapInfo: CGImageAlphaInfo.none.rawValue
        ) else {
            throw NSError(domain: "AEVNObserver", code: 11, userInfo: [NSLocalizedDescriptionKey: "Could not create fingerprint context"])
        }
        context.interpolationQuality = .low
        context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        return pixels
    }

    private func difference(_ current: [UInt8], _ previous: [UInt8]?) -> Double {
        guard let previous, previous.count == current.count else { return 1.0 }
        let total = zip(current, previous).reduce(0) { partial, pair in
            partial + abs(Int(pair.0) - Int(pair.1))
        }
        return Double(total) / Double(current.count * 255)
    }

    private func recognizeText(_ image: CGImage) throws -> [String] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        request.minimumTextHeight = 0.006
        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        try handler.perform([request])
        return (request.results ?? [])
            .compactMap { $0.topCandidates(1).first?.string.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
            .prefix(80)
            .map { String($0.prefix(500)) }
    }

    private func writePreview(_ image: CGImage, index: Int) throws -> String {
        let maxWidth = 720
        let scale = min(1, Double(maxWidth) / Double(image.width))
        let width = max(1, Int(Double(image.width) * scale))
        let height = max(1, Int(Double(image.height) * scale))
        guard let context = CGContext(
            data: nil,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else {
            throw NSError(domain: "AEVNObserver", code: 12, userInfo: [NSLocalizedDescriptionKey: "Could not create preview context"])
        }
        context.interpolationQuality = .medium
        context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        guard let resized = context.makeImage() else {
            throw NSError(domain: "AEVNObserver", code: 13, userInfo: [NSLocalizedDescriptionKey: "Could not resize preview"])
        }
        let name = String(format: "preview-%04d.jpg", index)
        let url = sessionDirectory.appendingPathComponent(name)
        guard let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else {
            throw NSError(domain: "AEVNObserver", code: 14, userInfo: [NSLocalizedDescriptionKey: "Could not create preview file"])
        }
        CGImageDestinationAddImage(destination, resized, [kCGImageDestinationLossyCompressionQuality: 0.62] as CFDictionary)
        guard CGImageDestinationFinalize(destination) else {
            throw NSError(domain: "AEVNObserver", code: 15, userInfo: [NSLocalizedDescriptionKey: "Could not write preview file"])
        }
        return name
    }

    private func loadActivityEvents() throws -> [ActivityEvent] {
        let url = sessionDirectory.appendingPathComponent(manifest.eventFile)
        let content = try String(contentsOf: url, encoding: .utf8)
        return content.split(separator: "\n").compactMap { line in
            guard let data = line.data(using: .utf8),
                  let event = try? JSONCoding.decoder.decode(ActivityEvent.self, from: data) else { return nil }
            return event
        }
    }

    private func timelineEvent(_ event: ActivityEvent) -> TimelineEvent {
        TimelineEvent(
            monotonicSeconds: event.monotonicSeconds,
            type: event.type,
            applicationName: event.applicationName,
            bundleIdentifier: event.bundleIdentifier,
            windowTitle: event.windowTitle,
            isIdle: event.isIdle,
            idleSeconds: event.idleSeconds,
            displayID: event.displayID
        )
    }

    private func makeAgentContext(
        observations: [FrameObservation],
        transitions: [TimelineEvent],
        sampled: Int
    ) -> String {
        var lines: [String] = [
            "# AEVN local session context",
            "",
            "- Session ID: `\(manifest.sessionID)`",
            "- Started: \(ISO8601DateFormatter().string(from: manifest.startedAt))",
            "- Raw video chunks: \(manifest.videoChunks.count)",
            "- Frames sampled locally: \(sampled)",
            "- Distinct visual states retained: \(observations.count)",
            "- Raw video location: local session directory; not uploaded",
            "",
            "## Foreground application transitions",
            ""
        ]

        if transitions.isEmpty {
            lines.append("No foreground transitions were recorded.")
        } else {
            for event in transitions {
                let time = format(event.monotonicSeconds)
                let app = event.applicationName ?? "Unknown application"
                let title = event.windowTitle.map { " — \($0)" } ?? ""
                let display = event.displayID.map { " · Display \($0)" } ?? ""
                lines.append("- `\(time)` **\(app)**\(title)\(display)")
            }
        }

        lines += ["", "## Distinct visible states", ""]
        if observations.isEmpty {
            lines.append("No distinct visual states were extracted.")
        } else {
            for observation in observations {
                let app = observation.applicationName ?? "Visible state"
                let title = observation.windowTitle.map { " — \($0)" } ?? ""
                let display = observation.displayID.map { " · Display \($0)" } ?? ""
                lines.append("### \(format(observation.sessionOffsetSeconds)) — \(app)\(title)\(display)")
                lines.append("")
                if observation.visibleText.isEmpty {
                    lines.append("No text recognized.")
                } else {
                    for text in observation.visibleText {
                        lines.append("- \(text.replacingOccurrences(of: "\n", with: " "))")
                    }
                }
                lines.append("")
            }
        }
        return lines.joined(separator: "\n") + "\n"
    }

    private func format(_ seconds: Double) -> String {
        let whole = max(0, Int(seconds.rounded()))
        return String(format: "%02d:%02d:%02d", whole / 3600, (whole % 3600) / 60, whole % 60)
    }
}
