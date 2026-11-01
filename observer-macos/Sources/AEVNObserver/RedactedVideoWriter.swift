import AVFoundation
import CoreVideo
import Foundation

// This writer receives only frames that have passed the local privacy gate.
// When inspection is uncertain, it may repeat the last approved frame; raw
// ScreenCaptureKit buffers are never written before the privacy decision.
final class RedactedVideoWriter {
    private let writer: AVAssetWriter
    private let input: AVAssetWriterInput
    private let adaptor: AVAssetWriterInputPixelBufferAdaptor
    private let width: Int
    private let height: Int
    private let realTime: Bool
    private var lastTime = CMTime.invalid
    private var lastApprovedFrame: CVPixelBuffer?
    private(set) var firstApprovedAt: Double?
    private(set) var frameCount = 0
    private(set) var hiddenFrameCount = 0
    var hasApprovedFrame: Bool { lastApprovedFrame != nil }

    init(outputURL: URL, width: Int, height: Int,
         framesPerSecond: Int = RecordedVideoFormat.framesPerSecond,
         realTime: Bool = true) throws {
        self.width = width
        self.height = height
        self.realTime = realTime
        writer = try AVAssetWriter(outputURL: outputURL, fileType: .mov)
        input = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: width,
            AVVideoHeightKey: height,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: RecordedVideoFormat.averageBitrate,
                AVVideoMaxKeyFrameIntervalKey: framesPerSecond * 2,
                AVVideoMaxKeyFrameIntervalDurationKey: 2.0,
                AVVideoAllowFrameReorderingKey: false
            ]
        ])
        input.expectsMediaDataInRealTime = realTime
        adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width,
            kCVPixelBufferHeightKey as String: height,
            kCVPixelBufferIOSurfacePropertiesKey as String: [:]
        ])
        guard writer.canAdd(input) else { throw WriterError.cannotStart }
        writer.add(input)
        // A single long MOV is otherwise unreadable when the app exits before
        // finishWriting. Publish playable fragments while capture continues,
        // so an interruption loses at most the unflushed tail.
        if #available(macOS 14.0, *) {
            writer.movieFragmentInterval = CMTime(seconds: 2, preferredTimescale: 600)
            writer.initialMovieFragmentInterval = CMTime(seconds: 1, preferredTimescale: 600)
        } else {
            writer.movieFragmentInterval = CMTime(seconds: 2, preferredTimescale: 600)
        }
        guard writer.startWriting() else { throw writer.error ?? WriterError.cannotStart }
        writer.startSession(atSourceTime: .zero)
    }

    @discardableResult
    func append(_ frame: CVPixelBuffer, at seconds: Double, hidden: Bool,
                redactions: [CGRect] = []) throws -> Bool {
        guard CVPixelBufferGetWidth(frame) == width, CVPixelBufferGetHeight(frame) == height else {
            throw WriterError.invalidFrame
        }
        if hidden {
            guard let lastApprovedFrame, let firstApprovedAt else { return false }
            let written = try appendBuffer(lastApprovedFrame, at: max(0, seconds - firstApprovedAt))
            if written { hiddenFrameCount += 1 }
            return written
        }
        // ScreenCaptureKit reuses buffers. Keep an independent copy of the
        // last approved pixels so uncertain frames can hold that image.
        let approved = try Self.maskedCopy(of: frame, redactions: redactions)
        let origin = firstApprovedAt ?? seconds
        let written = try appendBuffer(approved, at: max(0, seconds - origin))
        if written {
            firstApprovedAt = origin
            lastApprovedFrame = approved
        }
        return written
    }

    static func maskedCopy(of source: CVPixelBuffer, redactions: [CGRect]) throws -> CVPixelBuffer {
        let width = CVPixelBufferGetWidth(source)
        let height = CVPixelBufferGetHeight(source)
        var destination: CVPixelBuffer?
        let status = CVPixelBufferCreate(kCFAllocatorDefault, width, height,
                                         kCVPixelFormatType_32BGRA,
                                         [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary,
                                         &destination)
        guard status == kCVReturnSuccess, let destination else { throw WriterError.cannotMask }
        guard CVPixelBufferLockBaseAddress(source, .readOnly) == kCVReturnSuccess else {
            throw WriterError.cannotMask
        }
        defer { CVPixelBufferUnlockBaseAddress(source, .readOnly) }
        guard CVPixelBufferLockBaseAddress(destination, []) == kCVReturnSuccess else {
            throw WriterError.cannotMask
        }
        defer { CVPixelBufferUnlockBaseAddress(destination, []) }
        guard let from = CVPixelBufferGetBaseAddress(source),
              let to = CVPixelBufferGetBaseAddress(destination) else { throw WriterError.cannotMask }
        let sourceStride = CVPixelBufferGetBytesPerRow(source)
        let destinationStride = CVPixelBufferGetBytesPerRow(destination)
        for y in 0..<height {
            memcpy(to.advanced(by: y * destinationStride),
                   from.advanced(by: y * sourceStride), width * 4)
        }
        for rectangle in redactions {
            let clipped = rectangle.integral.intersection(CGRect(x: 0, y: 0, width: width, height: height))
            guard !clipped.isNull, clipped.width > 0, clipped.height > 0 else { continue }
            let x0 = Int(clipped.minX)
            let x1 = Int(clipped.maxX)
            let y0 = Int(clipped.minY)
            let y1 = Int(clipped.maxY)
            for y in y0..<y1 {
                let row = to.advanced(by: y * destinationStride).assumingMemoryBound(to: UInt8.self)
                for x in x0..<x1 {
                    let pixel = row.advanced(by: x * 4)
                    pixel[0] = 0
                    pixel[1] = 0
                    pixel[2] = 0
                    pixel[3] = 255
                }
            }
        }
        return destination
    }

    private func appendBuffer(_ frame: CVPixelBuffer, at seconds: Double) throws -> Bool {
        guard writer.status == .writing else { throw writer.error ?? WriterError.cannotStart }
        let time = CMTime(seconds: max(0, seconds), preferredTimescale: 600)
        guard !lastTime.isValid || time > lastTime else { return false }
        // Live capture drops a frame instead of blocking ScreenCaptureKit. The
        // offline privacy repair must retain every source frame and timestamp.
        if !realTime {
            let deadline = Date().addingTimeInterval(30)
            while !input.isReadyForMoreMediaData && writer.status == .writing && Date() < deadline {
                Thread.sleep(forTimeInterval: 0.005)
            }
        }
        guard input.isReadyForMoreMediaData else {
            if realTime { return false }
            throw writer.error ?? WriterError.cannotAppend
        }
        guard adaptor.append(frame, withPresentationTime: time) else {
            throw writer.error ?? WriterError.cannotAppend
        }
        lastTime = time
        frameCount += 1
        return true
    }

    @discardableResult
    func finish(at seconds: Double) async throws -> Bool {
        guard let lastApprovedFrame, let firstApprovedAt else { throw WriterError.noApprovedFrame }
        let videoEnd = max(0.1, seconds - firstApprovedAt)
        let appendedHold = try appendBuffer(lastApprovedFrame, at: videoEnd)
        writer.endSession(atSourceTime: CMTime(seconds: videoEnd, preferredTimescale: 600))
        input.markAsFinished()
        await withCheckedContinuation { continuation in
            writer.finishWriting { continuation.resume() }
        }
        guard writer.status == .completed else { throw writer.error ?? WriterError.cannotFinish }
        return appendedHold
    }

    enum WriterError: LocalizedError {
        case cannotStart, cannotMask, invalidFrame, cannotAppend, cannotFinish, noApprovedFrame
        var errorDescription: String? { "Protected video could not be written safely" }
    }
}
