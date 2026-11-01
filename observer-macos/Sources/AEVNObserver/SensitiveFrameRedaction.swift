import CoreGraphics
import Vision

// This decision is tied to the actual raster being encoded. Labels in articles,
// help text, and source code never hide a whole frame. Values stay in memory.
enum SensitiveFrameRedaction {
    case hide
    case mask([CGRect])
    case clear(String)

    static func decide(_ observations: [VNRecognizedTextObservation], size: CGSize) -> Self {
        let recognized = observations.compactMap { observation -> (String, CGRect, VNRecognizedText)? in
            guard let candidate = observation.topCandidates(1).first else { return nil }
            return (candidate.string, observation.boundingBox, candidate)
        }
        var boxes = PrivacyOCRValueDetector.detect(observations).map(\.box)
        boxes.append(contentsOf: PrivacyOCRValueDetector.passwordRevealRegions(
            recognized.map { ($0.0, $0.1) }))
        for (text, box, _) in recognized {
            for match in PrivacyRuleLibrary.matches(in: text) {
                if match.ruleID == "C13.pem-header" {
                    // A private key extends beyond its BEGIN header. Cover the
                    // visible block in the same text column, through END or the
                    // bottom of this frame, without suppressing other columns.
                    for (line, next, _) in recognized.sorted(by: { $0.1.midY > $1.1.midY })
                        where next.maxY <= box.minY + 0.02 &&
                              abs(next.minX - box.minX) <= 0.08 {
                        boxes.append(next)
                        if line.contains("END") && line.contains("PRIVATE KEY") { break }
                    }
                }
            }
        }
        let rectangles = boxes.map { box in
            CGRect(x: box.minX * size.width - 12,
                   y: (1 - box.maxY) * size.height - 8,
                   width: box.width * size.width + 24,
                   height: box.height * size.height + 16)
        }
        if !rectangles.isEmpty { return .mask(rectangles) }
        return .clear(PrivacyTextClassifier.category(recognized.map(\.0)))
    }

}
