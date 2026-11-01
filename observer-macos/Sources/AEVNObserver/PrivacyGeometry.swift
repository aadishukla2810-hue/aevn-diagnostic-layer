import CoreGraphics

enum PrivacyGeometry {
    // The union matters: overlapping field and OCR boxes must not add up to
    // a false whole-screen decision.
    static func coveredFraction(_ rectangles: [CGRect], in frame: CGSize) -> Double {
        guard frame.width > 0, frame.height > 0 else { return 1 }
        guard rectangles.allSatisfy({ $0.minX.isFinite && $0.minY.isFinite &&
                                     $0.width.isFinite && $0.height.isFinite }) else { return 1 }
        let bounds = CGRect(origin: .zero, size: frame)
        let clipped = rectangles.map { $0.standardized.intersection(bounds) }
            .filter { !$0.isNull && !$0.isEmpty }
        guard !clipped.isEmpty else { return 0 }
        // The browser helper accepts up to 400 field regions. Treat all of
        // them by actual area; the old 256 limit froze otherwise safe pages.
        guard clipped.count <= 400 else { return 1 }
        let edges = Array(Set(clipped.flatMap { [$0.minX, $0.maxX] })).sorted()
        var area: CGFloat = 0
        for index in 0..<(edges.count - 1) {
            let left = edges[index], right = edges[index + 1]
            guard right > left else { continue }
            let intervals = clipped.filter { $0.minX < right && $0.maxX > left }
                .map { ($0.minY, $0.maxY) }.sorted { $0.0 < $1.0 }
            var low: CGFloat = 0, high: CGFloat = 0
            for (start, end) in intervals {
                if end <= high { continue }
                if start > high {
                    area += (right - left) * max(0, high - low)
                    low = start
                }
                high = end
            }
            area += (right - left) * max(0, high - low)
        }
        return min(1, Double(area / (frame.width * frame.height)))
    }

    static func selfTest() -> Bool {
        let size = CGSize(width: 100, height: 100)
        let same = CGRect(x: 0, y: 0, width: 50, height: 50)
        var manySmall = [CGRect]()
        for index in 0..<300 {
            let x = CGFloat((index % 30) * 3)
            let y = CGFloat((index / 30) * 3)
            manySmall.append(CGRect(x: x, y: y, width: 1, height: 1))
        }
        return abs(coveredFraction([same, same], in: size) - 0.25) < 0.0001 &&
            abs(coveredFraction([same, CGRect(x: 50, y: 0, width: 50, height: 50)],
                                in: size) - 0.5) < 0.0001 &&
            abs(coveredFraction(manySmall, in: size) - 0.03) < 0.0001
    }
}
