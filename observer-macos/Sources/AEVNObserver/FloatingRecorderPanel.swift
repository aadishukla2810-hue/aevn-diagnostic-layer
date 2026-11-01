import AppKit
import QuartzCore

@MainActor
private final class EdgeSurfaceView: NSView {
    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
    }
    required init?(coder: NSCoder) { nil }
    override func layout() { super.layout(); needsDisplay = true }
    override func draw(_ dirtyRect: NSRect) {
        let radius = bounds.height / 2
        let center = NSPoint(x: max(0, bounds.width - radius), y: radius)
        func silhouette(inset: CGFloat) -> NSBezierPath {
            let path = NSBezierPath()
            path.move(to: NSPoint(x: 0, y: inset))
            path.line(to: NSPoint(x: center.x, y: inset))
            path.appendArc(withCenter: center, radius: radius - inset, startAngle: -90, endAngle: 90)
            path.line(to: NSPoint(x: 0, y: bounds.height - inset))
            path.close()
            return path
        }
        // The same flat-left silhouette supplies the half-point gradient edge.
        NSGradient(starting: NSColor(white: 0.34, alpha: 1), ending: NSColor(white: 0.14, alpha: 1))?.draw(in: silhouette(inset: 0), angle: -75)
        RecorderTheme.background.setFill()
        silhouette(inset: 0.5).fill()
    }
}

@MainActor
private final class PanelHostView: NSView {
    var interactiveWidth: CGFloat = 0

    override func hitTest(_ point: NSPoint) -> NSView? {
        guard point.x >= 0, point.x <= interactiveWidth else { return nil }
        return super.hitTest(point)
    }
}

@MainActor
private final class CenteredTimerLabel: NSView {
    var stringValue = "00:00:00" {
        didSet { needsDisplay = true }
    }

    private let timerFont = NSFont.monospacedDigitSystemFont(ofSize: 13, weight: .semibold)

    override var isFlipped: Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let paragraph = NSMutableParagraphStyle()
        paragraph.alignment = .center
        let text = NSAttributedString(
            string: stringValue,
            attributes: [
                .font: timerFont,
                .foregroundColor: NSColor.white,
                .paragraphStyle: paragraph,
            ]
        )
        let measured = text.boundingRect(
            with: NSSize(width: bounds.width, height: .greatestFiniteMagnitude),
            options: [.usesLineFragmentOrigin, .usesFontLeading]
        )
        let textHeight = ceil(measured.height)
        let drawingRect = NSRect(
            x: 0,
            y: floor((bounds.height - textHeight) / 2),
            width: bounds.width,
            height: textHeight
        )
        text.draw(with: drawingRect, options: [.usesLineFragmentOrigin, .usesFontLeading])
    }
}

@MainActor
final class FloatingRecorderPanel {
    enum State {
        case idle
        case permissionRequired
        case permissionSettings
        case privacySetupRequired
        case recording
        case paused
        case processing
        case ready
    }

    var onStart: (() -> Void)?
    var onPauseResume: (() -> Void)?
    var onStop: (() -> Void)?

    private let expandedWidth: CGFloat = 206
    private let collapsedWidth: CGFloat = 22
    private let panelHeight: CGFloat = 44
    private let actionColor = RecorderTheme.raised
    private let startActionsFrame = NSRect(x: 122, y: 9, width: 56, height: 26)
    private let recordingActionsFrame = NSRect(x: 112, y: 8, width: 66, height: 28)

    private let panel: NSPanel
    private let host = PanelHostView()
    private let material = EdgeSurfaceView()
    private let controlsClip = NSView()
    private let toggleButton = NSButton()
    private let arrowLayer = CAShapeLayer()
    private let stateLabel = NSTextField(labelWithString: "Record a new video")
    private let timerLabel = CenteredTimerLabel()
    private let startButton = LiquidActionButton()
    private let pauseButton = LiquidActionButton()
    private let stopButton = LiquidActionButton()
    private let actions: NSStackView

    private var state: State = .idle
    private var isExpanded = true
    private var hasAppeared = false
    private var activeScreen: NSScreen?
    private var lastScrollToggle = Date.distantPast
    private var widthAnimation: Timer?
    private var screenSlideAnimation: Timer?
    private var localScrollMonitor: Any?
    private var globalScrollMonitor: Any?
    private var localClickMonitor: Any?
    private var globalClickMonitor: Any?
    private lazy var expansionSound: NSSound? = {
        guard let url = Bundle.main.url(forResource: "water-drop", withExtension: "wav") else { return nil }
        return NSSound(contentsOf: url, byReference: false)
    }()

    init() {
        actions = NSStackView(views: [startButton, pauseButton, stopButton])
        panel = NSPanel(
            contentRect: NSRect(x: 0, y: 0, width: expandedWidth, height: panelHeight),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        configurePanel()
        configureContent()
        installScrollNavigation()
        installScreenClickTracking()
        setState(.idle)
    }

    deinit {
        widthAnimation?.invalidate()
        screenSlideAnimation?.invalidate()
        if let localScrollMonitor { NSEvent.removeMonitor(localScrollMonitor) }
        if let globalScrollMonitor { NSEvent.removeMonitor(globalScrollMonitor) }
        if let localClickMonitor { NSEvent.removeMonitor(localClickMonitor) }
        if let globalClickMonitor { NSEvent.removeMonitor(globalClickMonitor) }
    }

    func show(animated: Bool = true) {
        if !hasAppeared { setExpanded(false, animated: false) }
        positionOnActiveScreen()
        let firstAppearance = !hasAppeared
        hasAppeared = true
        guard firstAppearance, animated, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else {
            panel.orderFrontRegardless()
            return
        }
        panel.alphaValue = 0
        panel.orderFrontRegardless()
        NSAnimationContext.runAnimationGroup({ context in
            context.duration = 0.22
            context.timingFunction = CAMediaTimingFunction(name: .easeOut)
            panel.animator().alphaValue = 1
        })
    }

    func positionOnActiveScreen() {
        moveToScreen(containing: NSEvent.mouseLocation)
    }

    func showTutorialTarget() -> (frame: NSRect, screen: NSScreen)? {
        guard let screen = NSScreen.screens.first(where: { $0.frame.contains(NSEvent.mouseLocation) })
            ?? activeScreen
            ?? NSScreen.main else { return nil }
        activeScreen = screen
        setExpanded(true, animated: false)
        screenSlideAnimation?.invalidate()
        screenSlideAnimation = nil
        let target = targetFrame(expanded: true, on: screen)
        panel.setFrame(target, display: true)
        panel.orderFrontRegardless()
        return (panel.frame, screen)
    }

    func bringToFront() {
        panel.orderFrontRegardless()
    }

    func setState(_ newState: State) {
        let previousState = state
        state = newState
        switch newState {
        case .idle:
            stateLabel.stringValue = "Record a new video"
            timerLabel.stringValue = "00:00:00"
            showStartAction(title: "Start", toolTip: "Start recording")
        case .permissionRequired:
            stateLabel.stringValue = "Allow screen access"
            showStartAction(title: "Allow", toolTip: "Allow screen recording")
        case .permissionSettings:
            stateLabel.stringValue = "Enable in Mac Settings"
            showStartAction(title: "Settings", toolTip: "Open Screen Recording settings")
        case .privacySetupRequired:
            stateLabel.stringValue = "Enable private field masking"
            showStartAction(title: "Setup", toolTip: "Enable Accessibility for field masking")
        case .recording:
            stateLabel.stringValue = "Recording"
            let shouldSplit = hasAppeared && previousState != .recording && previousState != .paused
            showRecordingActions(paused: false, animated: shouldSplit)
        case .paused:
            stateLabel.stringValue = "Paused"
            showRecordingActions(paused: true, animated: false)
        case .processing:
            stateLabel.stringValue = "Saving recording"
            timerLabel.stringValue = "00:00:00"
            hideActions()
        case .ready:
            stateLabel.stringValue = "Record a new video"
            timerLabel.stringValue = "00:00:00"
            showStartAction(title: "Start", toolTip: "Start recording")
        }
        if hasAppeared { revealBriefly() }
    }

    func setElapsed(_ value: String) {
        timerLabel.stringValue = value
    }

    func setStartEnabled(_ enabled: Bool) {
        startButton.isEnabled = enabled
        startButton.toolTip = enabled ? "Start recording" : "Finishing the previous recording…"
        startButton.needsDisplay = true
    }

    private func configurePanel() {
        panel.level = .floating
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        panel.hidesOnDeactivate = false
        panel.isReleasedWhenClosed = false
        panel.hasShadow = false
        panel.backgroundColor = .clear
        panel.isOpaque = false
        panel.becomesKeyOnlyIfNeeded = true
        panel.minSize = NSSize(width: expandedWidth, height: panelHeight)
        panel.contentMinSize = NSSize(width: expandedWidth, height: panelHeight)
        panel.title = "AEVN recording controls"

        host.frame = NSRect(x: 0, y: 0, width: expandedWidth, height: panelHeight)
        host.wantsLayer = true
        host.layer?.masksToBounds = true
        host.layer?.backgroundColor = NSColor.clear.cgColor

        material.translatesAutoresizingMaskIntoConstraints = true
        material.frame = materialFrame(expanded: true)
        material.wantsLayer = true
        material.layer?.masksToBounds = true
        host.addSubview(material)
        controlsClip.frame = materialFrame(expanded: true)
        controlsClip.wantsLayer = true
        controlsClip.layer?.masksToBounds = true
        host.addSubview(controlsClip, positioned: .above, relativeTo: material)
        panel.contentView = host
    }

    private func configureContent() {
        toggleButton.translatesAutoresizingMaskIntoConstraints = true
        toggleButton.frame = toggleFrame(expanded: true)
        toggleButton.target = self
        toggleButton.action = #selector(togglePressed)
        toggleButton.isBordered = false
        toggleButton.wantsLayer = true
        toggleButton.title = ""
        toggleButton.toolTip = "Scroll or click to show recording controls"

        let arrowPath = CGMutablePath()
        arrowPath.move(to: CGPoint(x: 7.5, y: 17))
        arrowPath.addLine(to: CGPoint(x: 12.5, y: 22))
        arrowPath.addLine(to: CGPoint(x: 7.5, y: 27))
        arrowLayer.frame = CGRect(x: 0, y: 0, width: 22, height: 44)
        arrowLayer.path = arrowPath
        arrowLayer.fillColor = nil
        arrowLayer.strokeColor = NSColor.white.withAlphaComponent(0.82).cgColor
        arrowLayer.lineWidth = 2.25
        arrowLayer.lineCap = .round
        arrowLayer.lineJoin = .round
        arrowLayer.anchorPoint = CGPoint(x: 0.5, y: 0.5)
        arrowLayer.position = CGPoint(x: 11, y: 22)
        toggleButton.layer?.addSublayer(arrowLayer)

        timerLabel.translatesAutoresizingMaskIntoConstraints = true
        timerLabel.frame = NSRect(x: 24, y: 0, width: 82, height: panelHeight)
        timerLabel.setAccessibilityLabel("Recording timer")

        configureButton(startButton, title: "Start", action: #selector(startPressed))
        startButton.usesOpaqueStyle = true
        configureButton(pauseButton, title: "Pause", action: #selector(pausePressed))
        configureButton(stopButton, title: "Stop", action: #selector(stopPressed))

        actions.translatesAutoresizingMaskIntoConstraints = true
        actions.orientation = .horizontal
        actions.alignment = .centerY
        actions.spacing = 6
        actions.frame = startActionsFrame
        actions.autoresizingMask = []

        controlsClip.addSubview(toggleButton)
        controlsClip.addSubview(timerLabel)
        controlsClip.addSubview(actions)
        NSLayoutConstraint.activate([
            startButton.widthAnchor.constraint(equalToConstant: 56),
            pauseButton.widthAnchor.constraint(equalToConstant: 30),
            stopButton.widthAnchor.constraint(equalToConstant: 30),
            startButton.heightAnchor.constraint(equalToConstant: 26),
            pauseButton.heightAnchor.constraint(equalToConstant: 28),
            stopButton.heightAnchor.constraint(equalToConstant: 28),
        ])
        setArrow(expanded: true, animated: false)
    }

    private func installScrollNavigation() {
        localScrollMonitor = NSEvent.addLocalMonitorForEvents(matching: .scrollWheel) { [weak self] event in
            let deltaX = event.scrollingDeltaX
            let deltaY = event.scrollingDeltaY
            let pointer = NSEvent.mouseLocation
            Task { @MainActor in self?.handleScroll(deltaX: deltaX, deltaY: deltaY, pointer: pointer) }
            return event
        }
        globalScrollMonitor = NSEvent.addGlobalMonitorForEvents(matching: .scrollWheel) { [weak self] event in
            let deltaX = event.scrollingDeltaX
            let deltaY = event.scrollingDeltaY
            let pointer = NSEvent.mouseLocation
            Task { @MainActor in self?.handleScroll(deltaX: deltaX, deltaY: deltaY, pointer: pointer) }
        }
    }

    private func installScreenClickTracking() {
        let clickEvents: NSEvent.EventTypeMask = [.leftMouseDown, .rightMouseDown, .otherMouseDown]
        localClickMonitor = NSEvent.addLocalMonitorForEvents(matching: clickEvents) { [weak self] event in
            let pointer = NSEvent.mouseLocation
            Task { @MainActor in self?.moveToScreen(containing: pointer) }
            return event
        }
        globalClickMonitor = NSEvent.addGlobalMonitorForEvents(matching: clickEvents) { [weak self] _ in
            let pointer = NSEvent.mouseLocation
            Task { @MainActor in self?.moveToScreen(containing: pointer) }
        }
    }

    private func moveToScreen(containing pointer: NSPoint) {
        guard let screen = NSScreen.screens.first(where: { $0.frame.contains(pointer) })
            ?? NSScreen.main else { return }
        let screenNumberKey = NSDeviceDescriptionKey("NSScreenNumber")
        let currentNumber = activeScreen?.deviceDescription[screenNumberKey] as? NSNumber
        let targetNumber = screen.deviceDescription[screenNumberKey] as? NSNumber
        if currentNumber != nil, currentNumber == targetNumber { return }
        activeScreen = screen
        screenSlideAnimation?.invalidate()
        screenSlideAnimation = nil
        let target = targetFrame(expanded: isExpanded, on: screen)
        guard hasAppeared, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else {
            panel.setFrame(target, display: true)
            panel.orderFrontRegardless()
            return
        }
        let travel = isExpanded ? expandedWidth : collapsedWidth
        let startX = target.minX - travel
        panel.setFrame(NSRect(x: startX, y: target.minY, width: target.width, height: target.height), display: true)
        panel.orderFrontRegardless()
        let startedAt = ProcessInfo.processInfo.systemUptime
        let duration = 0.28
        screenSlideAnimation = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] timer in
            Task { @MainActor [weak self] in
                guard let self else { timer.invalidate(); return }
                let progress = min(1, (ProcessInfo.processInfo.systemUptime - startedAt) / duration)
                let eased = 1 - pow(1 - progress, 3)
                let x = startX + travel * eased
                self.panel.setFrame(NSRect(x: x, y: target.minY, width: target.width, height: target.height), display: true)
                if progress >= 1 {
                    timer.invalidate()
                    self.screenSlideAnimation = nil
                }
            }
        }
    }

    private func handleScroll(deltaX: CGFloat, deltaY: CGFloat, pointer: NSPoint) {
        guard panel.frame.insetBy(dx: -8, dy: -8).contains(pointer) else { return }
        let movement = abs(deltaX) > abs(deltaY) ? deltaX : deltaY
        guard abs(movement) > 0.4 else { return }
        let now = Date()
        guard now.timeIntervalSince(lastScrollToggle) > 0.45 else { return }
        lastScrollToggle = now
        setExpanded(!isExpanded, animated: true)
    }

    private func revealBriefly() {
        setExpanded(true, animated: true)
    }

    private func setExpanded(_ expanded: Bool, animated: Bool) {
        guard isExpanded != expanded else { return }
        isExpanded = expanded
        let screen = NSScreen.screens.first(where: { $0.frame.contains(NSEvent.mouseLocation) })
            ?? activeScreen
            ?? NSScreen.main
        guard let screen else { return }
        activeScreen = screen
        let target = targetFrame(expanded: expanded, on: screen)
        let materialTarget = materialFrame(expanded: expanded)
        let toggleTarget = toggleFrame(expanded: expanded)
        host.interactiveWidth = expanded ? expandedWidth : collapsedWidth
        let shouldAnimate = animated && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        setArrow(expanded: expanded, animated: shouldAnimate)
        widthAnimation?.invalidate()
        widthAnimation = nil
        guard shouldAnimate else {
            toggleButton.frame = toggleTarget
            material.frame = materialTarget
            controlsClip.frame = materialTarget
            panel.setFrame(target, display: true)
            return
        }
        panel.setFrame(target, display: true)
        toggleButton.frame = toggleTarget
        let fromWidth = material.frame.width
        let start = ProcessInfo.processInfo.systemUptime
        let duration = 0.38
        widthAnimation = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] timer in
            Task { @MainActor [weak self] in
                guard let self else { timer.invalidate(); return }
                let progress = min(1, (ProcessInfo.processInfo.systemUptime - start) / duration)
                let eased = 1 - pow(1 - progress, 3)
                let width = fromWidth + (materialTarget.width - fromWidth) * eased
                self.material.frame = NSRect(x: 0, y: 0, width: width, height: self.panelHeight)
                self.controlsClip.frame = NSRect(x: 0, y: 0, width: width, height: self.panelHeight)
                self.material.needsLayout = true
                self.material.layoutSubtreeIfNeeded()
                if progress >= 1 {
                    timer.invalidate()
                    self.widthAnimation = nil
                }
            }
        }
    }

    private func configureButton(_ button: NSButton, title: String, action: Selector) {
        button.translatesAutoresizingMaskIntoConstraints = false
        button.target = self
        button.action = action
        button.isBordered = false
        button.controlSize = .small
        button.font = NSFont.systemFont(ofSize: 11, weight: .semibold)
        button.alignment = .center
        button.imageScaling = .scaleProportionallyDown
        button.wantsLayer = true
        button.layer?.cornerRadius = 8
        setActionTitle(button, title)
    }

    private func showStartAction(title: String, toolTip: String) {
        actions.frame = startActionsFrame
        startButton.isHidden = false
        pauseButton.isHidden = true
        stopButton.isHidden = true
        setActionTitle(startButton, title)
        startButton.toolTip = toolTip
    }

    private func showRecordingActions(paused: Bool, animated: Bool) {
        actions.frame = recordingActionsFrame
        startButton.isHidden = true
        pauseButton.isHidden = false
        stopButton.isHidden = false
        setActionIcon(
            pauseButton,
            symbol: paused ? "play.fill" : "pause.fill",
            accessibilityLabel: paused ? "Resume recording" : "Pause recording",
            toolTip: paused ? "Resume" : "Pause"
        )
        setActionIcon(
            stopButton,
            symbol: "stop.fill",
            accessibilityLabel: "Stop recording",
            toolTip: "Stop"
        )
        actions.layoutSubtreeIfNeeded()
        if animated && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion { animateStartSplit() }
    }

    private func hideActions() {
        startButton.isHidden = true
        pauseButton.isHidden = true
        stopButton.isHidden = true
    }

    private func animateStartSplit() {
        guard let materialLayer = material.layer else { return }

        let ghost = CALayer()
        ghost.frame = startActionsFrame
        ghost.backgroundColor = actionColor.cgColor
        ghost.cornerRadius = 9

        let title = CATextLayer()
        title.string = "Start"
        title.alignmentMode = .center
        title.fontSize = 11
        title.font = NSFont.systemFont(ofSize: 11, weight: .semibold)
        title.foregroundColor = NSColor.white.cgColor
        title.contentsScale = panel.backingScaleFactor
        title.frame = CGRect(x: 0, y: 6, width: startActionsFrame.width, height: 15)
        ghost.addSublayer(title)
        materialLayer.addSublayer(ghost)

        let pinch = CABasicAnimation(keyPath: "transform.scale.x")
        pinch.fromValue = 1
        pinch.toValue = 0.12
        let fade = CABasicAnimation(keyPath: "opacity")
        fade.fromValue = 1
        fade.toValue = 0
        let collapse = CAAnimationGroup()
        collapse.animations = [pinch, fade]
        collapse.duration = 0.18
        collapse.timingFunction = CAMediaTimingFunction(name: .easeIn)
        ghost.opacity = 0
        ghost.add(collapse, forKey: "aevn-start-cut")

        for (button, offset) in [(pauseButton, CGFloat(18)), (stopButton, CGFloat(-18))] {
            guard let layer = button.layer else { continue }
            let move = CABasicAnimation(keyPath: "transform.translation.x")
            move.fromValue = offset
            move.toValue = 0
            let appear = CABasicAnimation(keyPath: "opacity")
            appear.fromValue = 0
            appear.toValue = 1
            let split = CAAnimationGroup()
            split.animations = [move, appear]
            split.beginTime = CACurrentMediaTime() + 0.08
            split.duration = 0.24
            split.fillMode = .backwards
            split.timingFunction = CAMediaTimingFunction(name: .easeOut)
            layer.opacity = 1
            layer.add(split, forKey: "aevn-control-split")
        }

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.34) {
            ghost.removeFromSuperlayer()
        }
    }

    @objc private func togglePressed() {
        positionOnActiveScreen()
        if !isExpanded {
            expansionSound?.stop()
            expansionSound?.play()
        }
        setExpanded(!isExpanded, animated: true)
    }

    @objc private func startPressed() { onStart?() }
    @objc private func pausePressed() { onPauseResume?() }
    @objc private func stopPressed() { onStop?() }

    private func setArrow(expanded: Bool, animated: Bool) {
        let target = expanded ? CGFloat.pi : 0
        if animated {
            let rotation = CABasicAnimation(keyPath: "transform.rotation.z")
            rotation.fromValue = arrowLayer.presentation()?.value(forKeyPath: "transform.rotation.z")
                ?? arrowLayer.value(forKeyPath: "transform.rotation.z")
                ?? 0
            rotation.toValue = target
            rotation.duration = 0.28
            rotation.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
            arrowLayer.add(rotation, forKey: "aevn-arrow-turn")
        }
        arrowLayer.setValue(target, forKeyPath: "transform.rotation.z")
    }

    private func setActionTitle(_ button: NSButton, _ title: String) {
        button.image = nil
        button.imagePosition = .noImage
        button.attributedTitle = NSAttributedString(
            string: title,
            attributes: [
                .foregroundColor: NSColor.white,
                .font: NSFont.systemFont(ofSize: 11, weight: .semibold),
            ]
        )
        button.setAccessibilityLabel(title)
    }

    private func setActionIcon(
        _ button: NSButton,
        symbol: String,
        accessibilityLabel: String,
        toolTip: String
    ) {
        button.attributedTitle = NSAttributedString(string: "")
        let configuration = NSImage.SymbolConfiguration(pointSize: 11, weight: .bold)
        button.image = NSImage(systemSymbolName: symbol, accessibilityDescription: accessibilityLabel)?
            .withSymbolConfiguration(configuration)
        button.imagePosition = .imageOnly
        button.contentTintColor = .white
        button.toolTip = toolTip
        button.setAccessibilityLabel(accessibilityLabel)
    }

    private func targetFrame(expanded: Bool, on screen: NSScreen) -> NSRect {
        let visible = screen.visibleFrame
        return NSRect(
            x: visible.minX,
            y: visible.midY - panelHeight / 2,
            width: expandedWidth,
            height: panelHeight
        )
    }

    private func materialFrame(expanded: Bool) -> NSRect {
        NSRect(
            x: 0,
            y: 0,
            width: expanded ? expandedWidth : collapsedWidth,
            height: panelHeight
        )
    }

    private func toggleFrame(expanded: Bool) -> NSRect {
        NSRect(
            x: 0,
            y: 0,
            width: collapsedWidth,
            height: panelHeight
        )
    }

}
