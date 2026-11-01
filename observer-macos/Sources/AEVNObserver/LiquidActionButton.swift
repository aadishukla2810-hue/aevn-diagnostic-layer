import AppKit
import QuartzCore

// Retain the class name for existing controls. All buttons now share an opaque
// charcoal material; no capture, tilt or glass rendering.
@MainActor
final class LiquidActionButton: NSButton {
    var usesOpaqueStyle = true
    var accent = RecorderTheme.raised
    private var hovering = false
    private var tracking: NSTrackingArea?
    private var emphasis: CGFloat = 0
    private var hoverAnimation: Timer?

    override func layout() {
        super.layout()
        // Cast a real, diffuse shadow from the button silhouette. There is no
        // extra oval, gradient plate or stroked outline beneath the control.
        layer?.masksToBounds = false
        layer?.shadowColor = NSColor.black.cgColor
        layer?.shadowOpacity = 0.18
        layer?.shadowRadius = 4
        layer?.shadowOffset = CGSize(width: 0, height: -2)
        layer?.shadowPath = CGPath(roundedRect: bounds, cornerWidth: min(8, bounds.height / 3), cornerHeight: min(8, bounds.height / 3), transform: nil)
    }

    override func updateTrackingAreas() {
        if let tracking { removeTrackingArea(tracking) }
        let area = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect], owner: self)
        addTrackingArea(area)
        tracking = area
        super.updateTrackingAreas()
    }
    override func mouseEntered(with event: NSEvent) { hovering = true; animateEmphasis() }
    override func mouseExited(with event: NSEvent) { hovering = false; animateEmphasis() }

    override func highlight(_ flag: Bool) {
        super.highlight(flag)
        animateEmphasis()
    }

    private func animateEmphasis() {
        hoverAnimation?.invalidate()
        let target: CGFloat = isHighlighted ? -1 : hovering ? 1 : 0
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion, window != nil else {
            emphasis = target
            needsDisplay = true
            return
        }
        let origin = emphasis
        let started = ProcessInfo.processInfo.systemUptime
        let animation = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] timer in
            MainActor.assumeIsolated {
                guard let self else { timer.invalidate(); return }
                let progress = min(1, (ProcessInfo.processInfo.systemUptime - started) / 0.2)
                self.emphasis = origin + (target - origin) * (1 - pow(1 - progress, 3))
                let scale = 1 + self.emphasis * 0.025
                CATransaction.begin()
                CATransaction.setDisableActions(true)
                self.layer?.setAffineTransform(CGAffineTransform(scaleX: scale, y: scale))
                CATransaction.commit()
                self.needsDisplay = true
                if progress >= 1 { timer.invalidate(); self.hoverAnimation = nil }
            }
        }
        hoverAnimation = animation
        RunLoop.main.add(animation, forMode: .common)
    }

    override func draw(_ dirtyRect: NSRect) {
        let radius = min(8, bounds.height / 3)
        let shape = NSBezierPath(roundedRect: bounds, xRadius: radius, yRadius: radius)
        let light: CGFloat = !isEnabled ? 0.14 : 0.18 + emphasis * 0.035
        NSColor(srgbRed: light, green: light, blue: light + 0.012, alpha: 1).setFill()
        shape.fill()
        cell?.drawInterior(withFrame: bounds, in: self)
    }
}
