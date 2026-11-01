import AppKit
import QuartzCore

@MainActor
enum RecorderTheme {
    static let background = NSColor(srgbRed: 0.067, green: 0.067, blue: 0.071, alpha: 1)
    static let surface = NSColor(srgbRed: 0.094, green: 0.094, blue: 0.102, alpha: 1)
    static let raised = NSColor(srgbRed: 0.125, green: 0.125, blue: 0.133, alpha: 1)
    static let text = NSColor(srgbRed: 0.945, green: 0.945, blue: 0.95, alpha: 1)
    static let secondary = NSColor(srgbRed: 0.63, green: 0.63, blue: 0.66, alpha: 1)
    static let border = NSColor.white.withAlphaComponent(0.14)
    static let success = NSColor(srgbRed: 0.67, green: 0.78, blue: 0.72, alpha: 1)

    static func present(_ window: NSWindow, makeKey: Bool = false) {
        let animate = !window.isVisible && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        window.alphaValue = animate ? 0 : 1
        if makeKey { window.makeKeyAndOrderFront(nil) }
        else { window.orderFrontRegardless() }
        if animate {
            NSAnimationContext.runAnimationGroup { context in
                context.duration = 0.26
                context.timingFunction = CAMediaTimingFunction(name: .easeOut)
                window.animator().alphaValue = 1
            }
        }
    }
}
