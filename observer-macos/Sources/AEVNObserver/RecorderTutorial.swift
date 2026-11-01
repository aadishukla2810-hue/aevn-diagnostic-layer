import AppKit
import QuartzCore

@MainActor
final class RecorderTutorialController: NSObject {
    private var panels: [NSPanel] = []
    private var completion: (() -> Void)?

    func show(
        spotlightFrame: NSRect,
        targetScreen: NSScreen,
        completion: @escaping () -> Void
    ) {
        self.completion = completion
        for screen in NSScreen.screens {
            let panel = NSPanel(
                contentRect: screen.frame,
                styleMask: [.borderless, .nonactivatingPanel],
                backing: .buffered,
                defer: false
            )
            panel.level = .floating
            panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
            panel.backgroundColor = .clear
            panel.isOpaque = false
            panel.hasShadow = false
            panel.hidesOnDeactivate = false
            panel.isReleasedWhenClosed = false

            let isTarget = screenNumber(screen) == screenNumber(targetScreen)
            let localSpotlight = isTarget
                ? NSRect(
                    x: spotlightFrame.minX - screen.frame.minX,
                    y: spotlightFrame.minY - screen.frame.minY - 7,
                    width: spotlightFrame.width + 7,
                    height: spotlightFrame.height + 14
                )
                : nil
            let overlay = RecorderTutorialOverlayView(
                frame: NSRect(origin: .zero, size: screen.frame.size),
                spotlight: localSpotlight,
                showsCallout: isTarget
            )
            overlay.onDismiss = { [weak self] in self?.dismiss() }
            panel.contentView = overlay
            RecorderTheme.present(panel)
            panels.append(panel)
        }
    }

    func dismiss() {
        guard !panels.isEmpty else { return }
        let retiringPanels = panels
        panels.removeAll()
        let callback = completion
        completion = nil
        if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            retiringPanels.forEach { $0.orderOut(nil) }
            callback?()
        } else {
            NSAnimationContext.runAnimationGroup({ context in
                context.duration = 0.18
                retiringPanels.forEach { $0.animator().alphaValue = 0 }
            }, completionHandler: {
                MainActor.assumeIsolated {
                    retiringPanels.forEach { $0.orderOut(nil) }
                    callback?()
                }
            })
        }
    }

    private func screenNumber(_ screen: NSScreen) -> NSNumber? {
        screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber
    }
}

@MainActor
private final class RecorderTutorialOverlayView: NSView {
    var onDismiss: (() -> Void)?

    private let spotlight: NSRect?
    private let showsCallout: Bool
    private let callout = NSView()

    init(frame: NSRect, spotlight: NSRect?, showsCallout: Bool) {
        self.spotlight = spotlight
        self.showsCallout = showsCallout
        super.init(frame: frame)
        wantsLayer = true
        if showsCallout, let spotlight { buildCallout(beside: spotlight) }
    }

    required init?(coder: NSCoder) { nil }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        NSColor.black.withAlphaComponent(0.70).setFill()
        let dimmer = NSBezierPath(rect: bounds)
        if let spotlight {
            dimmer.append(stripPath(in: spotlight))
            dimmer.windingRule = .evenOdd
        }
        dimmer.fill()

        guard let spotlight else { return }
        let glow = NSShadow()
        glow.shadowColor = NSColor.white.withAlphaComponent(0.12)
        glow.shadowBlurRadius = 16
        glow.shadowOffset = .zero
        NSGraphicsContext.saveGraphicsState()
        glow.set()
        RecorderTheme.text.setStroke()
        let ring = stripPath(in: spotlight)
        ring.lineWidth = 1
        ring.stroke()
        NSGraphicsContext.restoreGraphicsState()

        if showsCallout { drawArrow(from: callout.frame, to: spotlight) }
    }

    override func mouseDown(with event: NSEvent) {
        onDismiss?()
    }

    private func buildCallout(beside spotlight: NSRect) {
        let width: CGFloat = 344
        let height: CGFloat = 154
        let x = min(spotlight.maxX + 42, bounds.maxX - width - 28)
        let y = max(28, min(spotlight.midY - height / 2, bounds.maxY - height - 28))
        callout.frame = NSRect(x: x, y: y, width: width, height: height)
        callout.wantsLayer = true
        callout.layer?.cornerRadius = 16
        callout.layer?.masksToBounds = true
        callout.layer?.borderWidth = 1
        callout.layer?.borderColor = RecorderTheme.border.cgColor

        callout.layer?.backgroundColor = RecorderTheme.surface.cgColor
        callout.appearance = NSAppearance(named: .darkAqua)

        let kicker = label("FIRST RECORDING", size: 10, weight: .bold, color: RecorderTheme.text)
        kicker.frame = NSRect(x: 20, y: 119, width: 200, height: 16)
        let title = label("This is your recording strip.", size: 18, weight: .semibold, color: .white)
        title.frame = NSRect(x: 20, y: 86, width: 304, height: 24)
        let copy = label("Press Start when you’re ready. Pause keeps your place; Stop saves this session on your Mac.", size: 12, weight: .regular, color: NSColor.white.withAlphaComponent(0.72))
        copy.frame = NSRect(x: 20, y: 40, width: 304, height: 40)
        copy.maximumNumberOfLines = 2
        copy.lineBreakMode = .byWordWrapping

        let button = LiquidActionButton(title: "Got it", target: self, action: #selector(dismissPressed))
        button.frame = NSRect(x: 263, y: 12, width: 62, height: 24)
        button.isBordered = false
        button.font = NSFont.systemFont(ofSize: 11, weight: .semibold)
        button.contentTintColor = .white
        button.wantsLayer = true
        button.layer?.cornerRadius = 12

        [kicker, title, copy, button].forEach(callout.addSubview)
        addSubview(callout)
    }

    private func label(_ value: String, size: CGFloat, weight: NSFont.Weight, color: NSColor) -> NSTextField {
        let field = NSTextField(labelWithString: value)
        field.font = NSFont.systemFont(ofSize: size, weight: weight)
        field.textColor = color
        field.backgroundColor = .clear
        field.isBezeled = false
        field.isEditable = false
        field.isSelectable = false
        return field
    }

    private func stripPath(in rect: NSRect) -> NSBezierPath {
        let radius = rect.height / 2
        let center = NSPoint(x: rect.maxX - radius, y: rect.midY)
        let path = NSBezierPath()
        path.move(to: NSPoint(x: rect.minX, y: rect.minY))
        path.line(to: NSPoint(x: center.x, y: rect.minY))
        path.appendArc(withCenter: center, radius: radius, startAngle: -90, endAngle: 90)
        path.line(to: NSPoint(x: rect.minX, y: rect.maxY))
        path.close()
        return path
    }

    private func drawArrow(from callout: NSRect, to spotlight: NSRect) {
        let start = NSPoint(x: callout.minX - 9, y: callout.midY)
        let end = NSPoint(x: spotlight.maxX - 16, y: spotlight.midY)
        NSColor.white.withAlphaComponent(0.9).setStroke()
        let arrow = NSBezierPath()
        arrow.move(to: start)
        arrow.curve(
            to: end,
            controlPoint1: NSPoint(x: start.x - 28, y: start.y),
            controlPoint2: NSPoint(x: end.x + 34, y: end.y + 18)
        )
        arrow.lineWidth = 2
        arrow.lineCapStyle = .round
        arrow.stroke()

        let head = NSBezierPath()
        head.move(to: end)
        head.line(to: NSPoint(x: end.x + 10, y: end.y + 6))
        head.move(to: end)
        head.line(to: NSPoint(x: end.x + 10, y: end.y - 6))
        head.lineWidth = 2
        head.lineCapStyle = .round
        head.stroke()
    }

    @objc private func dismissPressed() {
        onDismiss?()
    }
}
