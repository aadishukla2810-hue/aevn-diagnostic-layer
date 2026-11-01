import AppKit
import CoreGraphics
import CoreImage
import CoreVideo
import Darwin
import Foundation
import ImageIO
import Vision

// A captured browser image exists only in the extension and local native-host
// process until DOM geometry and OCR have produced mask rectangles. The image
// is then discarded; the recorder receives only short-lived geometry.
enum BrowserFrameBridge {
    struct SafeFrame {
        let maskRectangles: [CGRect]
        let contentBounds: CGRect
        let maskedRegionCount: Int
        let maskedFraction: Double
    }

    private struct Sanitized {
        let maskRectangles: [CGRect]
        let contentBounds: CGRect
        let maskedRegionCount: Int
        let maskedFraction: Double
    }
    private static let root = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/AEVN Recorder", isDirectory: true)
    private static let lockURL = root.appendingPathComponent("browser-frame.lock")
    private static let imageURL = root.appendingPathComponent("browser-safe-frame.png")
    private static let metadataURL = root.appendingPathComponent("browser-safe-frame.json")
    private static let clearURL = root.appendingPathComponent("browser-frame-cleared.txt")
    static let browserBundleIDs: Set<String> = [
        "com.google.Chrome", "company.thebrowser.Browser", "com.brave.Browser",
        "ai.perplexity.comet", "org.mozilla.firefox"
    ]

    private struct Metadata: Codable {
        let sessionID: String
        let bundleID: String
        let capturedAt: Int64
        let validatedAt: Int64
        let maskedRegionCount: Int
        let maskedFraction: Double
        let maskRectangles: [CGRect]
        let contentBounds: CGRect
    }

    static func clear(at milliseconds: Int64) -> Bool {
        withLock {
            let previous = Int64((try? String(contentsOf: clearURL, encoding: .utf8)) ?? "") ?? 0
            let clearedAt = max(previous, milliseconds)
            try? String(clearedAt).write(to: clearURL, atomically: true, encoding: .utf8)
            let storedAt = (try? Data(contentsOf: metadataURL))
                .flatMap { try? JSONDecoder().decode(Metadata.self, from: $0) }?.capturedAt ?? 0
            if storedAt <= clearedAt {
                // Remove images written by older builds. New builds persist
                // only mask geometry; browser screenshots remain in memory.
                try? FileManager.default.removeItem(at: imageURL)
                try? FileManager.default.removeItem(at: metadataURL)
            }
            return true
        } ?? false
    }

    static func receive(_ object: [String: Any], sessionID: String,
                        stillActive: () -> Bool) -> Bool {
        let nowMilliseconds = Int64(Date().timeIntervalSince1970 * 1000)
        guard Set(object.keys) == ["kind", "version", "siteHost", "capturedAt", "viewport", "rects", "image"],
              object["version"] as? Int == 1,
              let capturedAt = object["capturedAt"] as? Int64,
              capturedAt > nowMilliseconds - 3_000,
              capturedAt < nowMilliseconds + 3_000,
              let viewport = object["viewport"] as? [Double], viewport.count == 2,
              viewport.allSatisfy({ $0.isFinite && $0 > 0 && $0 <= 10_000 }),
              let rawRects = object["rects"] as? [[Double]], rawRects.count <= 400,
              rawRects.allSatisfy({ $0.count == 4 && $0.allSatisfy { $0.isFinite && $0 >= 0 && $0 <= 10_000 } }),
              let encoded = object["image"] as? String,
              encoded.hasPrefix("data:image/jpeg;base64,"), encoded.count <= 8_000_000,
              let data = Data(base64Encoded: String(encoded.dropFirst("data:image/jpeg;base64,".count))),
              let bundleID = NSWorkspace.shared.frontmostApplication?.bundleIdentifier,
              browserBundleIDs.contains(bundleID) else { return false }
        let rectangles = rawRects.map { CGRect(x: $0[0], y: $0[1], width: $0[2], height: $0[3]) }
        guard let safeImage = sanitize(data, viewport: CGSize(width: viewport[0], height: viewport[1]),
                                       rectangles: rectangles) else {
            _ = clear(at: capturedAt)
            return false
        }
        return withLock {
            guard stillActive(), NSWorkspace.shared.frontmostApplication?.bundleIdentifier == bundleID else { return false }
            let lastClear = Int64((try? String(contentsOf: clearURL, encoding: .utf8)) ?? "") ?? 0
            guard capturedAt > lastClear else { return false }
            // Screenshot decoding and OCR can take longer than the desktop
            // frame interval. Freshness starts after validation, while the
            // original capture time still guards against intervening scrolls.
            let validatedAt = Int64(Date().timeIntervalSince1970 * 1000)
            let metadata = Metadata(sessionID: sessionID, bundleID: bundleID, capturedAt: capturedAt,
                                    validatedAt: validatedAt,
                                    maskedRegionCount: safeImage.maskedRegionCount,
                                    maskedFraction: safeImage.maskedFraction,
                                    maskRectangles: safeImage.maskRectangles,
                                    contentBounds: safeImage.contentBounds)
            guard let json = try? JSONEncoder().encode(metadata) else { return false }
            do {
                try json.write(to: metadataURL, options: .atomic)
                try? FileManager.default.removeItem(at: imageURL)
                try FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o600)],
                                                      ofItemAtPath: metadataURL.path)
                return true
            } catch { return false }
        } ?? false
    }

    static func currentFrame(sessionID: String, bundleID: String) -> SafeFrame? {
        withLock {
            guard let metadataData = try? Data(contentsOf: metadataURL),
                  let metadata = try? JSONDecoder().decode(Metadata.self, from: metadataData),
                  metadata.sessionID == sessionID, metadata.bundleID == bundleID,
                  metadata.capturedAt <= metadata.validatedAt,
                  metadata.validatedAt <= Int64(Date().timeIntervalSince1970 * 1000),
                  Int64(Date().timeIntervalSince1970 * 1000) - metadata.validatedAt < 1_200 else { return nil }
            return SafeFrame(maskRectangles: metadata.maskRectangles,
                             contentBounds: metadata.contentBounds,
                             maskedRegionCount: metadata.maskedRegionCount,
                             maskedFraction: metadata.maskedFraction)
        } ?? nil
    }

    // Map masks from the extension's viewport onto the same live desktop
    // frame that will be encoded. Browser tabs, toolbar and other apps remain
    // native pixels, so a delayed helper image cannot replace the screen.
    static func mappedMasks(_ frame: SafeFrame, to webArea: CGRect) -> [CGRect]? {
        let source = frame.contentBounds
        guard source.width > 0, source.height > 0,
              webArea.width > 0, webArea.height > 0,
              abs(source.width / source.height - webArea.width / webArea.height) < 0.12 else { return nil }
        return frame.maskRectangles.compactMap { rectangle in
            let clipped = rectangle.intersection(source)
            guard !clipped.isNull, !clipped.isEmpty else { return nil }
            let mapped = CGRect(x: webArea.minX + (clipped.minX - source.minX) * webArea.width / source.width,
                                y: webArea.minY + (clipped.minY - source.minY) * webArea.height / source.height,
                                width: clipped.width * webArea.width / source.width,
                                height: clipped.height * webArea.height / source.height)
            return mapped.insetBy(dx: -4, dy: -4).intersection(webArea).integral
        }
    }

    static func visibleMasks(_ masks: [CGRect], within regions: [CGRect]) -> [CGRect] {
        masks.flatMap { mask in
            regions.compactMap { region in
                let visible = mask.intersection(region)
                return visible.isNull || visible.isEmpty ? nil : visible
            }
        }
    }

    private static func sanitize(_ jpeg: Data, viewport: CGSize,
                                 rectangles: [CGRect]) -> Sanitized? {
        guard let frame = makePixelBuffer(jpeg) else { return nil }
        let width = CVPixelBufferGetWidth(frame)
        let height = CVPixelBufferGetHeight(frame)
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        request.minimumTextHeight = 0.008
        guard (try? VNImageRequestHandler(cvPixelBuffer: frame, options: [:]).perform([request])) != nil else { return nil }
        let decision = SensitiveFrameRedaction.decide(request.results ?? [],
                                                     size: CGSize(width: width, height: height))
        guard case .hide = decision else {
            let scale = min(CGFloat(width) / viewport.width, CGFloat(height) / viewport.height)
            let origin = CGPoint(x: (CGFloat(width) - viewport.width * scale) / 2,
                                 y: (CGFloat(height) - viewport.height * scale) / 2)
            let dom = rectangles.map { rectangle in
                CGRect(x: origin.x + rectangle.minX * scale,
                       y: origin.y + rectangle.minY * scale,
                       width: rectangle.width * scale,
                       height: rectangle.height * scale)
            }
            let ocr: [CGRect]
            if case .mask(let found) = decision { ocr = found } else { ocr = [] }
            let all = dom + ocr
            let contentBounds = CGRect(x: origin.x, y: origin.y,
                                       width: viewport.width * scale, height: viewport.height * scale)
            let fraction = PrivacyGeometry.coveredFraction(all,
                in: CGSize(width: width, height: height))
            return Sanitized(maskRectangles: all, contentBounds: contentBounds,
                             maskedRegionCount: all.count, maskedFraction: fraction)
        }
        return nil
    }

    private static func makePixelBuffer(_ data: Data) -> CVPixelBuffer? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
              image.width > 0, image.height > 0,
              image.width <= 8192, image.height <= 8192 else { return nil }
        var frame: CVPixelBuffer?
        guard CVPixelBufferCreate(kCFAllocatorDefault, RecordedVideoFormat.width, RecordedVideoFormat.height, kCVPixelFormatType_32BGRA,
                                  [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary,
                                  &frame) == kCVReturnSuccess,
              let frame, CVPixelBufferLockBaseAddress(frame, []) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(frame, []) }
        guard let base = CVPixelBufferGetBaseAddress(frame),
              let context = CGContext(data: base, width: RecordedVideoFormat.width, height: RecordedVideoFormat.height, bitsPerComponent: 8,
                                      bytesPerRow: CVPixelBufferGetBytesPerRow(frame),
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue |
                                          CGBitmapInfo.byteOrder32Little.rawValue) else { return nil }
        context.setFillColor(CGColor(gray: 0, alpha: 1))
        context.fill(CGRect(origin: .zero, size: RecordedVideoFormat.size))
        let scale = min(CGFloat(RecordedVideoFormat.width) / CGFloat(image.width),
                        CGFloat(RecordedVideoFormat.height) / CGFloat(image.height))
        let size = CGSize(width: CGFloat(image.width) * scale, height: CGFloat(image.height) * scale)
        context.draw(image, in: CGRect(x: (CGFloat(RecordedVideoFormat.width) - size.width) / 2,
                                       y: (CGFloat(RecordedVideoFormat.height) - size.height) / 2,
                                       width: size.width, height: size.height))
        return frame
    }

    private static func encodeMasked(_ frame: CVPixelBuffer, rectangles: [CGRect]) -> Data? {
        guard CVPixelBufferLockBaseAddress(frame, []) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(frame, []) }
        guard let base = CVPixelBufferGetBaseAddress(frame) else { return nil }
        let width = CVPixelBufferGetWidth(frame)
        let height = CVPixelBufferGetHeight(frame)
        let stride = CVPixelBufferGetBytesPerRow(frame)
        for rectangle in rectangles {
            let clip = rectangle.integral.intersection(CGRect(x: 0, y: 0, width: width, height: height))
            guard !clip.isNull else { continue }
            for y in Int(clip.minY)..<Int(clip.maxY) {
                let row = base.advanced(by: y * stride).assumingMemoryBound(to: UInt8.self)
                for x in Int(clip.minX)..<Int(clip.maxX) {
                    let pixel = row.advanced(by: x * 4)
                    pixel[0] = 0; pixel[1] = 0; pixel[2] = 0; pixel[3] = 255
                }
            }
        }
        guard let context = CGContext(data: base, width: width, height: height,
                                      bitsPerComponent: 8, bytesPerRow: stride,
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue |
                                          CGBitmapInfo.byteOrder32Little.rawValue),
              let image = context.makeImage() else { return nil }
        let output = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(output, "public.png" as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(destination, image, nil)
        guard CGImageDestinationFinalize(destination) else { return nil }
        return output as Data
    }

    private static func withLock<T>(_ body: () -> T) -> T? {
        try? FileManager.default.createDirectory(at: root, withIntermediateDirectories: true,
                                                 attributes: [.posixPermissions: NSNumber(value: 0o700)])
        let descriptor = open(lockURL.path, O_CREAT | O_RDWR | O_NOFOLLOW, 0o600)
        guard descriptor >= 0 else { return nil }
        defer { close(descriptor) }
        guard flock(descriptor, LOCK_EX) == 0 else { return nil }
        defer { flock(descriptor, LOCK_UN) }
        return body()
    }

    static func selfTest() throws {
        let width = 1280, height = 720
        var pixels = [UInt8](repeating: 255, count: width * height * 4)
        for y in 0..<200 {
            for x in 0..<300 {
                let index = (y * width + x) * 4
                pixels[index] = 30; pixels[index + 1] = 80; pixels[index + 2] = 170
            }
        }
        let image = pixels.withUnsafeMutableBytes { buffer -> CGImage? in
            guard let context = CGContext(data: buffer.baseAddress, width: width, height: height,
                                          bitsPerComponent: 8, bytesPerRow: width * 4,
                                          space: CGColorSpaceCreateDeviceRGB(),
                                          bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue |
                                              CGBitmapInfo.byteOrder32Little.rawValue) else { return nil }
            return context.makeImage()
        }
        guard let image else { throw TestError.failed }
        let jpeg = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(jpeg, "public.jpeg" as CFString, 1, nil) else { throw TestError.failed }
        CGImageDestinationAddImage(destination, image, nil)
        guard CGImageDestinationFinalize(destination),
              let sourceFrame = makePixelBuffer(jpeg as Data),
              let result = sanitize(jpeg as Data, viewport: CGSize(width: width, height: height),
                                    rectangles: [CGRect(x: 0, y: 0, width: 300, height: 200)]),
              let maskedData = encodeMasked(sourceFrame, rectangles: result.maskRectangles),
              let safe = makePixelBuffer(maskedData),
              CVPixelBufferGetWidth(safe) == RecordedVideoFormat.width,
              CVPixelBufferGetHeight(safe) == RecordedVideoFormat.height,
              CVPixelBufferLockBaseAddress(safe, .readOnly) == kCVReturnSuccess else { throw TestError.failed }
        defer { CVPixelBufferUnlockBaseAddress(safe, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(safe) else { throw TestError.failed }
        let bytes = base.assumingMemoryBound(to: UInt8.self)
        let masked = bytes.advanced(by: 100 * CVPixelBufferGetBytesPerRow(safe) + 100 * 4)
        let visible = bytes.advanced(by: 350 * CVPixelBufferGetBytesPerRow(safe) + 100 * 4)
        CVPixelBufferLockBaseAddress(sourceFrame, .readOnly)
        let sourceBytes = CVPixelBufferGetBaseAddress(sourceFrame)!.assumingMemoryBound(to: UInt8.self)
        let sourceTop = sourceBytes.advanced(by: 100 * CVPixelBufferGetBytesPerRow(sourceFrame) + 100 * 4)
        let sourceBottom = sourceBytes.advanced(by: 350 * CVPixelBufferGetBytesPerRow(sourceFrame) + 100 * 4)
        let sourceValues = "sourceTop=\(sourceTop[0]),\(sourceTop[1]),\(sourceTop[2]) sourceBottom=\(sourceBottom[0]),\(sourceBottom[1]),\(sourceBottom[2])"
        CVPixelBufferUnlockBaseAddress(sourceFrame, .readOnly)
        guard masked[0] < 10, masked[1] < 10, masked[2] < 10,
              visible[0] > 200, visible[1] > 200, visible[2] > 200 else {
            throw NSError(domain: "AEVNBrowserFrameSelfTest", code: 1,
                          userInfo: [NSLocalizedDescriptionKey:
                            "Image orientation/masking failed: \(sourceValues) top=\(masked[0]),\(masked[1]),\(masked[2]) bottom=\(visible[0]),\(visible[1]),\(visible[2])"])
        }
        guard let tallImage = image.cropping(to: CGRect(x: 0, y: 0, width: 900, height: 720)) else {
            throw TestError.failed
        }
        let tallJPEG = NSMutableData()
        guard let tallDestination = CGImageDestinationCreateWithData(tallJPEG, "public.jpeg" as CFString, 1, nil) else {
            throw TestError.failed
        }
        CGImageDestinationAddImage(tallDestination, tallImage, nil)
        guard CGImageDestinationFinalize(tallDestination),
              let tallResult = sanitize(tallJPEG as Data, viewport: CGSize(width: 900, height: 720),
                                        rectangles: [CGRect(x: 0, y: 0, width: 300, height: 200)]),
              let tallSource = makePixelBuffer(tallJPEG as Data),
              let tallData = encodeMasked(tallSource, rectangles: tallResult.maskRectangles),
              let tallSafe = makePixelBuffer(tallData),
              CVPixelBufferLockBaseAddress(tallSafe, .readOnly) == kCVReturnSuccess else { throw TestError.failed }
        defer { CVPixelBufferUnlockBaseAddress(tallSafe, .readOnly) }
        guard let tallBase = CVPixelBufferGetBaseAddress(tallSafe) else { throw TestError.failed }
        let tallBytes = tallBase.assumingMemoryBound(to: UInt8.self)
        let tallStride = CVPixelBufferGetBytesPerRow(tallSafe)
        let tallMasked = tallBytes.advanced(by: 100 * tallStride + 400 * 4)
        let tallVisible = tallBytes.advanced(by: 100 * tallStride + 850 * 4)
        let sideBar = tallBytes.advanced(by: 350 * tallStride + 100 * 4)
        guard tallMasked[0] < 10, tallMasked[1] < 10, tallMasked[2] < 10,
              tallVisible[0] > 200, tallVisible[1] > 200, tallVisible[2] > 200,
              sideBar[0] < 10, sideBar[1] < 10, sideBar[2] < 10 else {
            throw NSError(domain: "AEVNBrowserFrameSelfTest", code: 2,
                          userInfo: [NSLocalizedDescriptionKey: "Aspect-preserving browser mask did not align"])
        }
        let fixture = SafeFrame(maskRectangles: result.maskRectangles,
                                contentBounds: result.contentBounds,
                                maskedRegionCount: result.maskedRegionCount,
                                maskedFraction: result.maskedFraction)
        let webArea = CGRect(x: 100, y: 125, width: 1600, height: 900)
        guard let mapped = mappedMasks(fixture, to: webArea),
              mapped.contains(where: { $0.contains(CGPoint(x: 200, y: 200)) }),
              !mapped.contains(where: { $0.contains(CGPoint(x: 80, y: 50)) }),
              mappedMasks(fixture, to: CGRect(x: 100, y: 125, width: 500, height: 900)) == nil else {
            throw NSError(domain: "AEVNBrowserFrameSelfTest", code: 3,
                          userInfo: [NSLocalizedDescriptionKey: "Browser masks did not align with the desktop web area"])
        }
        guard visibleMasks(mapped, within: [CGRect(x: 700, y: 125, width: 1000, height: 900)]).isEmpty,
              !visibleMasks(mapped, within: [CGRect(x: 100, y: 125, width: 500, height: 900)]).isEmpty else {
            throw NSError(domain: "AEVNBrowserFrameSelfTest", code: 4,
                          userInfo: [NSLocalizedDescriptionKey: "Occluded browser masks covered another window"])
        }
    }

    private enum TestError: Error { case failed }
}
