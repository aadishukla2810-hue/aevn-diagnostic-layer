import AVFoundation
import Foundation

// The recorder keeps short recovery chunks on disk. Export only when the web
// reviewer needs a file; the native reviewer uses the same composition in memory.
enum SessionExporter {
    static func export(sessionDirectory: URL) async throws -> URL {
        let manifest = try JSONCoding.decoder.decode(
            SessionManifest.self,
            from: Data(contentsOf: sessionDirectory.appendingPathComponent("manifest.json"))
        )
        guard manifest.status == "complete", !manifest.videoChunks.isEmpty else {
            throw ExportError("This recording is not ready to review")
        }
        if manifest.captureMode == "redacted_video" {
            guard manifest.privacyReviewedAt != nil,
                  manifest.videoChunks == ["protected-recording.mov"] else {
                throw ExportError("This recording has not passed privacy review")
            }
            let video = sessionDirectory.appendingPathComponent("protected-recording.mov")
            // A previously approved video may be unsafe after new local rules
            // are added. Recheck the encoded pixels with the current library.
            _ = try await VideoPrivacyAudit.check(video)
            return video
        }

        let output = sessionDirectory.appendingPathComponent("continuous-recording.mov")
        if FileManager.default.fileExists(atPath: output.path),
           let size = try? output.resourceValues(forKeys: [.fileSizeKey]).fileSize,
           size > 0 {
            return output
        }

        let composition = AVMutableComposition()
        guard let destination = composition.addMutableTrack(
            withMediaType: .video,
            preferredTrackID: kCMPersistentTrackID_Invalid
        ) else { throw ExportError("Could not create the recording timeline") }

        var insertionTime = CMTime.zero
        for name in manifest.videoChunks {
            let asset = AVURLAsset(url: sessionDirectory.appendingPathComponent(name))
            let duration = try await asset.load(.duration)
            guard duration.seconds > 0,
                  let source = try await asset.loadTracks(withMediaType: .video).first else { continue }
            try destination.insertTimeRange(
                CMTimeRange(start: .zero, duration: duration),
                of: source,
                at: insertionTime
            )
            insertionTime = insertionTime + duration
        }
        guard insertionTime.seconds > 0 else { throw ExportError("No recorded video was found") }

        guard let exporter = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetPassthrough) else {
            throw ExportError("Could not prepare the continuous recording")
        }
        let temporary = sessionDirectory.appendingPathComponent(".continuous-\(UUID().uuidString).mov")
        exporter.outputURL = temporary
        exporter.outputFileType = .mov
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            exporter.exportAsynchronously { continuation.resume() }
        }
        guard exporter.status == .completed else {
            try? FileManager.default.removeItem(at: temporary)
            throw exporter.error ?? ExportError("Could not export the continuous recording")
        }
        do {
            try FileManager.default.moveItem(at: temporary, to: output)
        } catch {
            try? FileManager.default.removeItem(at: temporary)
            if !FileManager.default.fileExists(atPath: output.path) { throw error }
        }
        return output
    }
}

private struct ExportError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}
