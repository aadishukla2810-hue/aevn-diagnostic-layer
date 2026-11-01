import CoreGraphics
import Foundation
import IOKit

enum CapturePauseReason: String {
    case lidClosed = "lid_closed"
    case displaySleep = "display_sleep"
    case captureInterrupted = "capture_interrupted"

    var message: String {
        switch self {
        case .lidClosed:
            return "Paused while the MacBook lid is closed. Recording will resume when it opens."
        case .displaySleep:
            return "Paused while the display is asleep. Recording will resume when the display wakes."
        case .captureInterrupted:
            return "Paused while macOS restores the display capture."
        }
    }
}

enum CaptureAvailability {
    static var automaticPauseReason: CapturePauseReason? {
        if isClamshellClosed { return .lidClosed }
        if allActiveDisplaysAreAsleep { return .displaySleep }
        return nil
    }

    static var isClamshellClosed: Bool {
        let service = IOServiceGetMatchingService(
            kIOMainPortDefault,
            IOServiceMatching("IOPMrootDomain")
        )
        guard service != IO_OBJECT_NULL else { return false }
        defer { IOObjectRelease(service) }
        guard let value = IORegistryEntryCreateCFProperty(
            service,
            "AppleClamshellState" as CFString,
            kCFAllocatorDefault,
            0
        )?.takeRetainedValue() else { return false }
        return (value as? NSNumber)?.boolValue ?? false
    }

    static var allActiveDisplaysAreAsleep: Bool {
        var count: UInt32 = 0
        guard CGGetActiveDisplayList(0, nil, &count) == .success, count > 0 else { return true }
        var displays = [CGDirectDisplayID](repeating: 0, count: Int(count))
        guard CGGetActiveDisplayList(count, &displays, &count) == .success else { return true }
        return displays.prefix(Int(count)).allSatisfy { CGDisplayIsAsleep($0) != 0 }
    }
}
