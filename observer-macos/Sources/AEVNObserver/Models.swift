import Foundation

struct ObserverConfiguration: Codable {
    let requestedDurationSeconds: Int?
    let framesPerSecond: Int
    let averageBitrate: Int
    let chunkDurationSeconds: Int
    let displayID: UInt32
    let displayIDs: [UInt32]?
}

struct PermissionState: Codable {
    let screenRecording: Bool
    let accessibility: Bool
}

struct SessionManifest: Codable {
    let schemaVersion: String
    let captureMode: String?
    let safeObservationFile: String?
    let browserEventFile: String?
    let sessionID: String
    let startedAt: Date
    var endedAt: Date?
    let hostName: String
    let operatingSystem: String
    let configuration: ObserverConfiguration
    var permissions: PermissionState
    var videoChunks: [String]
    var eventFile: String
    var status: String
    var error: String?
    var privacyReviewedAt: Date? = nil
    var privacyRemovedEvents: Int? = nil
    var reviewedVideoFrames: Int? = nil
    var blackVideoFrames: Int? = nil
    var heldVideoFrames: Int? = nil
    var videoStartOffsetSeconds: Double? = nil
}

struct ActivityEvent: Codable {
    let schemaVersion: String
    let eventID: String
    let sessionID: String
    let timestamp: Date
    let monotonicSeconds: Double
    let type: String
    let applicationName: String?
    let bundleIdentifier: String?
    let processIdentifier: Int32?
    let windowTitle: String?
    let isIdle: Bool
    let idleSeconds: Double
    let displayID: UInt32?
    let pauseReason: String?
}

struct FrameObservation: Codable {
    let schemaVersion: String
    let observationID: String
    let sessionID: String
    let sourceChunk: String
    let sessionOffsetSeconds: Double
    let chunkOffsetSeconds: Double
    let visualChangeScore: Double
    let applicationName: String?
    let windowTitle: String?
    let visibleText: [String]
    let previewFile: String?
    let displayID: UInt32?
}

struct TimelineEvent: Codable {
    let monotonicSeconds: Double
    let type: String
    let applicationName: String?
    let bundleIdentifier: String?
    let windowTitle: String?
    let isIdle: Bool
    let idleSeconds: Double
    let displayID: UInt32?
}

enum JSONCoding {
    static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        return encoder
    }()

    static let lineEncoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return encoder
    }()

    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }()
}
