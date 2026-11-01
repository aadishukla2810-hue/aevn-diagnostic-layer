import AppKit
import ApplicationServices
import CoreGraphics
import Foundation

enum ObserverPermissions {
    static func current() -> PermissionState {
        PermissionState(
            screenRecording: CGPreflightScreenCaptureAccess(),
            accessibility: AXIsProcessTrusted()
        )
    }

}
