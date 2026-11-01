import AppKit
import ApplicationServices
import CoreGraphics
import Foundation

@MainActor
enum RecorderApplication {
    private static var controller: RecorderAppController?

    static func run() async {
        let application = NSApplication.shared
        let appController = RecorderAppController()
        controller = appController
        application.delegate = appController
        application.setActivationPolicy(.accessory)
        application.appearance = NSAppearance(named: .darkAqua)
        appController.registerURLHandler()
        application.run()
    }
}

@MainActor
final class RecorderAppController: NSObject, NSApplicationDelegate {
    private let pendingPermissionAutoStartKey = "pendingPermissionAutoStart"
    // Distinct from the old Settings-only flag: a real system request must run
    // once so macOS registers this app in Screen & System Audio Recording.
    private let hasRequestedScreenCaptureAccessKey = "hasRequestedNativeScreenCapturePrompt"
    private let hasSeenRecorderTutorialKey = "hasSeenRecorderTutorial"
    private let sessionsRoot = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("AEVN-Sessions", isDirectory: true)
    private let supportRoot = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/AEVN Recorder", isDirectory: true)

    private lazy var controlFile = supportRoot.appendingPathComponent("recording.stop")
    private lazy var pauseFile = supportRoot.appendingPathComponent("recording.pause")
    private lazy var statusFile = supportRoot.appendingPathComponent("active-session.txt")
    private lazy var appStateFile = supportRoot.appendingPathComponent("recorder-state.json")

    private var window: NSWindow!
    private var permissionValue: NSTextField!
    private var statusLabel: NSTextField!
    private var timerLabel: NSTextField!
    private var primaryButton: NSButton!
    private var pauseButton: NSButton!
    private var settingsButton: NSButton!
    private var resultsButton: NSButton!
    private var statusItem: NSStatusItem!
    private var menuRecordItem: NSMenuItem!
    private var menuPauseItem: NSMenuItem!
    private var menuStopItem: NSMenuItem!
    private var floatingControls: FloatingRecorderPanel!
    private var recorderTutorial: RecorderTutorialController?
    private var reviewController: SessionReviewController?
    private var permissionPoller: Timer?
    private var retentionPoller: Timer?
    private var elapsedTimer: Timer?
    private var startedAt: Date?
    private var pausedAt: Date?
    private var accumulatedPausedSeconds: TimeInterval = 0
    private var recordingTask: Task<Void, Never>?
    private var latestSession: URL?
    private var pendingURLs: [URL] = []
    private var permissionWasRequested = false
    private var lastAccessibilityAccess = false
    private var isRecording = false
    private var captureReady = false
    private var captureGeneration = UUID()
    private var isPaused = false
    private var manuallyPaused = false
    private var automaticPauseReason: CapturePauseReason?
    private var isStopping = false
    private var privacySuppressed = false
    private var hasLaunched = false

    func registerURLHandler() {
        NSAppleEventManager.shared().setEventHandler(
            self,
            andSelector: #selector(handleGetURLEvent(_:withReplyEvent:)),
            forEventClass: AEEventClass(kInternetEventClass),
            andEventID: AEEventID(kAEGetURL)
        )
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        launch()
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        if hasLaunched {
            checkPermission()
            _ = try? SessionRetention.pruneCompletedEventSessions(in: sessionsRoot)
        }
    }

    func launch() {
        guard !hasLaunched else { return }
        hasLaunched = true
        try? FileManager.default.createDirectory(at: supportRoot, withIntermediateDirectories: true,
                                                 attributes: [.posixPermissions: NSNumber(value: 0o700)])
        try? FileManager.default.createDirectory(at: sessionsRoot, withIntermediateDirectories: true,
                                                 attributes: [.posixPermissions: NSNumber(value: 0o700)])
        try? FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o700)], ofItemAtPath: supportRoot.path)
        try? FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o700)], ofItemAtPath: sessionsRoot.path)
        _ = try? SessionRetention.pruneCompletedEventSessions(in: sessionsRoot)
        let recoveryRoot = sessionsRoot
        Task.detached(priority: .utility) {
            await AEVNObserverCLI.recoverInterruptedSessions(in: recoveryRoot)
        }
        retentionPoller = Timer.scheduledTimer(withTimeInterval: 24 * 60 * 60, repeats: true) { [weak self] _ in
            guard let self else { return }
            _ = try? SessionRetention.pruneCompletedEventSessions(in: self.sessionsRoot)
        }
        if Bundle.main.bundleIdentifier == "io.aevn.recorder", let executable = Bundle.main.executableURL {
            try? BrowserActivityBridge.registerBrowserHosts(executableURL: executable)
        }
        buildWindow()
        buildMenuBarItem()
        buildFloatingControls()
        registerCaptureAvailabilityObservers()
        NotificationCenter.default.addObserver(
            forName: PrivacyCapturePolicy.stateChanged, object: nil, queue: .main
        ) { [weak self] notification in
            guard let suppressed = notification.userInfo?["suppressed"] as? Bool else { return }
            Task { @MainActor in self?.updatePrivacySuppression(suppressed) }
        }
        // Older builds stored a pending start here. Never honor it: permission
        // approval and process launch must not be recording commands.
        UserDefaults.standard.removeObject(forKey: pendingPermissionAutoStartKey)
        permissionWasRequested = UserDefaults.standard.bool(forKey: hasRequestedScreenCaptureAccessKey)
        refreshPermissionState()
        let screenAllowed = CGPreflightScreenCaptureAccess()
        writeAppState(
            status: screenAllowed ? (AXIsProcessTrusted() ? "idle" : "privacy_setup_required") : "permission_required",
            message: statusLabel.stringValue
        )
        floatingControls.show()
        permissionPoller = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            Task { @MainActor in
                guard let self, !self.isRecording, !self.isStopping else { return }
                let granted = CGPreflightScreenCaptureAccess()
                let fieldAccessChanged = granted && AXIsProcessTrusted() != self.lastAccessibilityAccess
                if granted != (self.permissionValue.stringValue == "✓ Allowed") || fieldAccessChanged {
                    self.refreshPermissionState()
                    self.writeAppState(
                        status: granted
                            ? (AXIsProcessTrusted() ? "idle" : "privacy_setup_required")
                            : "permission_required",
                        message: self.statusLabel.stringValue
                    )
                }
            }
        }
        if !UserDefaults.standard.bool(forKey: hasSeenRecorderTutorialKey) {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                self?.showRecorderTutorialIfNeeded()
            }
        }
        if !pendingURLs.isEmpty {
            let urls = pendingURLs
            pendingURLs.removeAll()
            DispatchQueue.main.async { [weak self] in self?.handle(urls: urls) }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    private func registerCaptureAvailabilityObservers() {
        let workspace = NSWorkspace.shared.notificationCenter
        workspace.addObserver(
            forName: NSWorkspace.willSleepNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.setAutomaticPauseReason(.displaySleep) }
        }
        workspace.addObserver(
            forName: NSWorkspace.screensDidSleepNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.setAutomaticPauseReason(.displaySleep) }
        }
        workspace.addObserver(
            forName: NSWorkspace.didWakeNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.refreshAutomaticPauseReason() }
        }
        workspace.addObserver(
            forName: NSWorkspace.screensDidWakeNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.refreshAutomaticPauseReason() }
        }
        NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.refreshAutomaticPauseReason() }
        }
    }

    private func showRecorderTutorialIfNeeded() {
        guard !UserDefaults.standard.bool(forKey: hasSeenRecorderTutorialKey),
              recorderTutorial == nil, CGPreflightScreenCaptureAccess(), AXIsProcessTrusted(),
              !isRecording,
              let target = floatingControls.showTutorialTarget() else { return }
        let tutorial = RecorderTutorialController()
        recorderTutorial = tutorial
        tutorial.show(spotlightFrame: target.frame, targetScreen: target.screen) { [weak self] in
            guard let self else { return }
            UserDefaults.standard.set(true, forKey: self.hasSeenRecorderTutorialKey)
            self.recorderTutorial = nil
            self.floatingControls.bringToFront()
        }
        floatingControls.bringToFront()
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        guard hasLaunched else {
            pendingURLs.append(contentsOf: urls)
            return
        }
        handle(urls: urls)
    }

    @objc private func handleGetURLEvent(
        _ event: NSAppleEventDescriptor,
        withReplyEvent replyEvent: NSAppleEventDescriptor
    ) {
        guard let value = event.paramDescriptor(forKeyword: AEKeyword(keyDirectObject))?.stringValue,
              let url = URL(string: value) else { return }
        if hasLaunched { handle(urls: [url]) }
        else { pendingURLs.append(url) }
    }

    private func handle(urls: [URL]) {
        guard let url = urls.first(where: { $0.scheme == "aevn-recorder" }) else { return }
        if url.host == "control" {
            let action = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.first(where: { $0.name == "action" })?.value
            switch action {
            case "pause":
                if isRecording && !isPaused { togglePause() }
            case "resume":
                if isRecording && isPaused { togglePause() }
            case "stop":
                stopRecording()
            case "start":
                if !isRecording { beginStartFlow(receivedURL: url.absoluteString) }
            case "show":
                showWindow()
                checkPermission()
            case "prepare":
                checkPermission()
            case "allow":
                // The website owns setup. Do not put a second recorder window
                // behind Apple's permission alert.
                window.orderOut(nil)
                requestPermission()
            case "check-permission":
                recheckAfterApproval()
            default:
                break
            }
            return
        }
        showWindow()
    }

    private func buildWindow() {
        let frame = NSRect(x: 0, y: 0, width: 560, height: 710)
        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable],
            backing: .buffered,
            defer: false
        )
        window.title = "AEVN Recorder"
        window.isReleasedWhenClosed = false
        window.appearance = NSAppearance(named: .darkAqua)
        window.center()
        window.backgroundColor = RecorderTheme.background

        let content = NSView(frame: frame)
        content.translatesAutoresizingMaskIntoConstraints = false
        window.contentView = content

        let brand = label("AEVN  /  RECORDER", size: 11, weight: .semibold, color: RecorderTheme.secondary)
        brand.font = NSFont.monospacedSystemFont(ofSize: 11, weight: .semibold)
        let title = label("Your work, in focus.", size: 30, weight: .medium)
        let copy = label(
            "Record at your pace. Local checks cover editable fields and known sensitive content before your video is saved.",
            size: 13,
            weight: .regular,
            color: .secondaryLabelColor
        )
        copy.maximumNumberOfLines = 3

        let permissionCard = card()
        let permissionTitle = label("Screen Recording", size: 13, weight: .semibold)
        let permissionCopy = label("Apple’s settings name includes audio; AEVN audio is off.", size: 11, weight: .regular, color: .secondaryLabelColor)
        permissionValue = label("Checking…", size: 11, weight: .semibold)
        permissionValue.alignment = .right
        [permissionTitle, permissionCopy, permissionValue].forEach { permissionCard.addSubview($0) }
        NSLayoutConstraint.activate([
            permissionTitle.leadingAnchor.constraint(equalTo: permissionCard.leadingAnchor, constant: 18),
            permissionTitle.topAnchor.constraint(equalTo: permissionCard.topAnchor, constant: 16),
            permissionCopy.leadingAnchor.constraint(equalTo: permissionTitle.leadingAnchor),
            permissionCopy.topAnchor.constraint(equalTo: permissionTitle.bottomAnchor, constant: 4),
            permissionValue.trailingAnchor.constraint(equalTo: permissionCard.trailingAnchor, constant: -18),
            permissionValue.centerYAnchor.constraint(equalTo: permissionCard.centerYAnchor),
            permissionValue.leadingAnchor.constraint(greaterThanOrEqualTo: permissionTitle.trailingAnchor, constant: 15),
            permissionCard.heightAnchor.constraint(equalToConstant: 72),
        ])

        let recordingCard = card()
        let activityTitle = label("CURRENT SESSION", size: 10, weight: .semibold, color: .secondaryLabelColor)
        activityTitle.font = NSFont.monospacedSystemFont(ofSize: 10, weight: .semibold)
        timerLabel = label("00:00:00", size: 36, weight: .bold)
        timerLabel.font = NSFont.monospacedDigitSystemFont(ofSize: 36, weight: .bold)
        timerLabel.alignment = .center
        statusLabel = label("Ready after one permission check.", size: 12, weight: .regular, color: .secondaryLabelColor)
        statusLabel.alignment = .center
        statusLabel.maximumNumberOfLines = 2
        [activityTitle, timerLabel, statusLabel].forEach { recordingCard.addSubview($0) }
        NSLayoutConstraint.activate([
            activityTitle.topAnchor.constraint(equalTo: recordingCard.topAnchor, constant: 19),
            activityTitle.centerXAnchor.constraint(equalTo: recordingCard.centerXAnchor),
            timerLabel.topAnchor.constraint(equalTo: activityTitle.bottomAnchor, constant: 15),
            timerLabel.centerXAnchor.constraint(equalTo: recordingCard.centerXAnchor),
            statusLabel.topAnchor.constraint(equalTo: timerLabel.bottomAnchor, constant: 11),
            statusLabel.leadingAnchor.constraint(equalTo: recordingCard.leadingAnchor, constant: 24),
            statusLabel.trailingAnchor.constraint(equalTo: recordingCard.trailingAnchor, constant: -24),
            recordingCard.heightAnchor.constraint(equalToConstant: 150),
        ])

        primaryButton = actionButton("Allow Screen Recording", target: self, action: #selector(primaryAction))
        pauseButton = secondaryButton("Pause recording", target: self, action: #selector(togglePause))
        pauseButton.isHidden = true
        settingsButton = secondaryButton("I allowed it · check again", target: self, action: #selector(recheckAfterApproval))
        resultsButton = secondaryButton("Review latest session", target: self, action: #selector(openLatestSession))
        resultsButton.isHidden = true

        let privacy = label("Private fields hidden · Protected local video · No microphone", size: 10, weight: .regular, color: .tertiaryLabelColor)
        privacy.alignment = .center

        let stack = NSStackView(views: [brand, title, copy, permissionCard, recordingCard, pauseButton, primaryButton, settingsButton, resultsButton, privacy])
        stack.translatesAutoresizingMaskIntoConstraints = false
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 15
        stack.setCustomSpacing(7, after: brand)
        stack.setCustomSpacing(8, after: title)
        stack.setCustomSpacing(24, after: copy)
        stack.setCustomSpacing(20, after: permissionCard)
        stack.setCustomSpacing(20, after: recordingCard)
        content.addSubview(stack)

        [brand, title, copy, permissionCard, recordingCard, pauseButton, primaryButton, settingsButton, resultsButton, privacy].forEach {
            $0.translatesAutoresizingMaskIntoConstraints = false
            $0.widthAnchor.constraint(equalTo: stack.widthAnchor).isActive = true
        }
        primaryButton.heightAnchor.constraint(equalToConstant: 46).isActive = true
        pauseButton.heightAnchor.constraint(equalToConstant: 40).isActive = true
        settingsButton.heightAnchor.constraint(equalToConstant: 40).isActive = true
        resultsButton.heightAnchor.constraint(equalToConstant: 40).isActive = true

        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 42),
            stack.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -42),
            stack.topAnchor.constraint(equalTo: content.topAnchor, constant: 38),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: content.bottomAnchor, constant: -30),
        ])
    }

    private func buildMenuBarItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.button?.title = "● AEVN"
        let menu = NSMenu()
        menu.addItem(withTitle: "Show AEVN Recorder", action: #selector(showWindow), keyEquivalent: "")
        menu.addItem(.separator())
        menuRecordItem = menu.addItem(withTitle: "Start Recording", action: #selector(startFromMenu), keyEquivalent: "")
        menuPauseItem = menu.addItem(withTitle: "Pause Recording", action: #selector(togglePause), keyEquivalent: "")
        menuStopItem = menu.addItem(withTitle: "Stop Recording", action: #selector(stopFromMenu), keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit AEVN Recorder", action: #selector(quitApplication), keyEquivalent: "q")
        menu.items.forEach { $0.target = self }
        statusItem.menu = menu
        updateMenu()
    }

    private func buildFloatingControls() {
        floatingControls = FloatingRecorderPanel()
        floatingControls.onStart = { [weak self] in
            self?.beginStartFlow()
        }
        floatingControls.onPauseResume = { [weak self] in self?.togglePause() }
        floatingControls.onStop = { [weak self] in self?.stopRecording() }
    }

    private func label(_ text: String, size: CGFloat, weight: NSFont.Weight, color: NSColor = .labelColor) -> NSTextField {
        let field = NSTextField(wrappingLabelWithString: text)
        field.translatesAutoresizingMaskIntoConstraints = false
        field.stringValue = text
        field.font = NSFont.systemFont(ofSize: size, weight: weight)
        field.textColor = color
        field.isSelectable = false
        return field
    }

    private func card() -> NSView {
        let view = NSView()
        view.translatesAutoresizingMaskIntoConstraints = false
        view.wantsLayer = true
        view.layer?.backgroundColor = RecorderTheme.surface.cgColor
        view.layer?.borderColor = RecorderTheme.border.cgColor
        view.layer?.borderWidth = 1
        view.layer?.cornerRadius = 12
        return view
    }

    private func actionButton(_ title: String, target: AnyObject, action: Selector) -> NSButton {
        let button = LiquidActionButton(title: title, target: target, action: action)
        button.isBordered = false
        button.translatesAutoresizingMaskIntoConstraints = false
        button.bezelStyle = .rounded
        button.controlSize = .large
        button.font = NSFont.systemFont(ofSize: 13, weight: .semibold)
        button.contentTintColor = .white
        button.wantsLayer = true
        button.layer?.shadowColor = NSColor.black.cgColor
        button.layer?.shadowOpacity = 0.3
        button.layer?.shadowRadius = 6
        button.layer?.shadowOffset = NSSize(width: 0, height: -4)
        button.layer?.cornerRadius = 11
        button.attributedTitle = primaryButtonTitle(title)
        return button
    }

    private func primaryButtonTitle(_ title: String) -> NSAttributedString {
        NSAttributedString(string: title, attributes: [
            .foregroundColor: NSColor.white,
            .font: NSFont.systemFont(ofSize: 13, weight: .semibold),
        ])
    }

    private func setPrimaryTitle(_ title: String) {
        primaryButton.attributedTitle = primaryButtonTitle(title)
    }

    private func secondaryButton(_ title: String, target: AnyObject, action: Selector) -> NSButton {
        let button = LiquidActionButton(title: title, target: target, action: action)
        button.isBordered = false
        button.translatesAutoresizingMaskIntoConstraints = false
        button.bezelStyle = .rounded
        button.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        return button
    }

    private func refreshPermissionState() {
        let granted = CGPreflightScreenCaptureAccess()
        let fieldsAllowed = AXIsProcessTrusted()
        lastAccessibilityAccess = fieldsAllowed
        permissionValue.stringValue = granted ? "✓ Allowed" : "Action required"
        permissionValue.textColor = granted
            ? RecorderTheme.success
            : RecorderTheme.secondary
        settingsButton.isHidden = granted || !permissionWasRequested
        settingsButton.title = "I allowed it · check again"
        if !isRecording && !isStopping {
            floatingControls?.setState(granted ? (fieldsAllowed ? .idle : .privacySetupRequired) : (permissionWasRequested ? .permissionSettings : .permissionRequired))
            setPrimaryTitle(granted
                ? (fieldsAllowed ? "Start recording" : "Enable private field masking")
                : (permissionWasRequested ? "Open Apple Settings" : "Allow Screen Recording"))
            primaryButton.isEnabled = true
            statusLabel.stringValue = granted
                ? (fieldsAllowed
                    ? "All set. Press Start when you want to record."
                    : "One-time Accessibility access is needed to hide text fields before saving video.")
                : (permissionWasRequested
                    ? "Enable AEVN Recorder in Mac Settings, then return here."
                    : "Apple requires one Screen Recording approval before the first session.")
        }
        if !isRecording { pauseButton.isHidden = true }
        menuRecordItem?.isEnabled = granted && AXIsProcessTrusted() && !isRecording && !isStopping
        menuRecordItem?.isHidden = !granted
        if granted && fieldsAllowed { showRecorderTutorialIfNeeded() }
    }

    @objc private func primaryAction() {
        if isRecording { stopRecording() }
        else { beginStartFlow() }
    }

    private func beginStartFlow(receivedURL: String? = nil) {
        guard !isRecording, !isStopping else { return }
        if CGPreflightScreenCaptureAccess() {
            guard AXIsProcessTrusted() else {
                let options = ["AXTrustedCheckOptionPrompt": true] as CFDictionary
                _ = AXIsProcessTrustedWithOptions(options)
                showWindow()
                statusLabel.stringValue = "Enable AEVN Recorder in Accessibility settings, then press Start again. No recording has begun."
                writeAppState(status: "privacy_setup_required", message: statusLabel.stringValue)
                return
            }
            startRecording()
            return
        }
        requestPermission(receivedURL: receivedURL)
    }

    private func requestPermission(receivedURL: String? = nil) {
        guard !isRecording, !isStopping else { return }
        if CGPreflightScreenCaptureAccess() { checkPermission(); return }
        if !permissionWasRequested {
            permissionWasRequested = true
            UserDefaults.standard.set(true, forKey: hasRequestedScreenCaptureAccessKey)
            // Only an explicit Allow click invokes Apple's first-run prompt.
            // Opening Settings alone does not register an unlisted app.
            let granted = CGRequestScreenCaptureAccess()
            refreshPermissionState()
            if granted {
                checkPermission()
            } else {
                statusLabel.stringValue = "In Apple's prompt, open System Settings and enable AEVN Recorder. Then check again."
                writeAppState(status: "permission_required", message: statusLabel.stringValue)
            }
        } else {
            openSettings()
        }
        if let receivedURL {
            writeAppState(status: "permission_required", message: statusLabel.stringValue, receivedURL: receivedURL)
        }
    }

    @objc private func openSettings() {
        permissionWasRequested = true
        UserDefaults.standard.set(true, forKey: hasRequestedScreenCaptureAccessKey)
        floatingControls?.setState(.permissionSettings)
        setPrimaryTitle("Open Apple Settings")
        settingsButton.isHidden = false
        statusLabel.stringValue = "Turn on AEVN Recorder in Mac Settings. If missing, add it with +."
        writeAppState(status: "permission_required", message: statusLabel.stringValue)
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture") {
            if !NSWorkspace.shared.open(url) {
                NSWorkspace.shared.open(URL(fileURLWithPath: "/System/Applications/System Settings.app"))
            }
        }
    }

    @objc private func checkPermission() {
        guard !isRecording, !isStopping else { return }
        let granted = CGPreflightScreenCaptureAccess()
        refreshPermissionState()
        if granted {
            writeAppState(status: AXIsProcessTrusted() ? "idle" : "privacy_setup_required",
                          message: statusLabel.stringValue)
        } else {
            statusLabel.stringValue = "Access is not active yet. Enable AEVN Recorder in Mac Settings, then check again."
            writeAppState(status: "permission_required", message: statusLabel.stringValue)
        }
    }

    @objc private func recheckAfterApproval() {
        if CGPreflightScreenCaptureAccess() {
            checkPermission()
            return
        }
        // macOS may not make newly granted capture access available to this
        // process until it exits. Reopen only to recheck; never resume capture.
        statusLabel.stringValue = "Checking Mac access and reopening the recorder…"
        writeAppState(status: "permission_required", message: statusLabel.stringValue)
        let relaunch = Process()
        relaunch.executableURL = URL(fileURLWithPath: "/bin/sh")
        relaunch.arguments = [
            "-c", "sleep 2; exec /usr/bin/open -a \"$1\"",
            "aevn-permission-check", Bundle.main.bundlePath,
        ]
        do {
            try relaunch.run()
            NSApp.terminate(nil)
        } catch {
            statusLabel.stringValue = "Could not reopen the recorder. Please quit and open AEVN Recorder again."
            writeAppState(status: "permission_required", message: statusLabel.stringValue)
        }
    }

    private func startRecording() {
        guard !isRecording, !isStopping, CGPreflightScreenCaptureAccess(), AXIsProcessTrusted() else { return }
        recorderTutorial?.dismiss()
        isRecording = true
        captureReady = false
        let captureToken = UUID()
        captureGeneration = captureToken
        isStopping = false
        isPaused = false
        privacySuppressed = false
        manuallyPaused = false
        automaticPauseReason = CaptureAvailability.automaticPauseReason
        latestSession = nil
        startedAt = nil
        pausedAt = nil
        accumulatedPausedSeconds = 0
        try? FileManager.default.removeItem(at: controlFile)
        try? FileManager.default.removeItem(at: pauseFile)
        try? FileManager.default.removeItem(at: statusFile)
        setPrimaryTitle("Stop and save")
        primaryButton.isEnabled = true
        settingsButton.isHidden = true
        resultsButton.isHidden = true
        pauseButton.isHidden = false
        pauseButton.isEnabled = true
        pauseButton.title = "Pause recording"
        statusLabel.stringValue = "Preparing protected capture. The timer starts when frames are being saved."
        writeAppState(status: "starting", message: statusLabel.stringValue)
        statusItem.button?.title = "◌ AEVN"
        statusItem.button?.contentTintColor = nil
        floatingControls.setElapsed("00:00:00")
        floatingControls.setState(.recording)
        floatingControls.show(animated: false)
        updateMenu()
        elapsedTimer?.invalidate()
        elapsedTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.updateElapsed() }
        }

        reconcilePauseState()

        let options = CLIOptions(
            durationSeconds: nil,
            outputRoot: sessionsRoot,
            framesPerSecond: RecordedVideoFormat.framesPerSecond,
            averageBitrate: RecordedVideoFormat.averageBitrate,
            chunkDurationSeconds: 300,
            controlFile: controlFile,
            pauseFile: pauseFile,
            statusFile: statusFile
        )
        recordingTask = Task {
            do {
                try await AEVNObserverCLI.record(options, onCaptureReady: { [weak self] in
                    Task { @MainActor in self?.markCaptureReady(captureToken) }
                })
                recordingTask = nil
                isRecording = false
                isPaused = false
                privacySuppressed = false
                manuallyPaused = false
                automaticPauseReason = nil
                isStopping = false
                elapsedTimer?.invalidate()
                elapsedTimer = nil
                startedAt = nil
                primaryButton.isEnabled = true
                setPrimaryTitle("Start another recording")
                pauseButton.isHidden = true
                let path = try String(contentsOf: statusFile, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
                let session = URL(fileURLWithPath: path, isDirectory: true)
                let manifest = (try? Data(contentsOf: session.appendingPathComponent("manifest.json")))
                    .flatMap { try? JSONCoding.decoder.decode(SessionManifest.self, from: $0) }
                let mostlyHidden = (manifest?.reviewedVideoFrames ?? 0) > 3 &&
                    Double((manifest?.blackVideoFrames ?? 0) + (manifest?.heldVideoFrames ?? 0)) /
                    Double(manifest?.reviewedVideoFrames ?? 1) > 0.5
                statusLabel.stringValue = mostlyHidden
                    ? "Saved, but many frames could not be refreshed safely. Review the capture gaps before sharing."
                    : "Protected recording saved. Review it before sharing."
                writeAppState(status: "complete", message: statusLabel.stringValue, session: session)
                statusItem.button?.title = "● AEVN"
                statusItem.button?.contentTintColor = nil
                floatingControls.setState(.ready)
                floatingControls.setStartEnabled(true)
                updateMenu()
                latestSession = session
                resultsButton.isHidden = false
            } catch {
                recordingTask = nil
                isRecording = false
                isPaused = false
                privacySuppressed = false
                manuallyPaused = false
                automaticPauseReason = nil
                isStopping = false
                elapsedTimer?.invalidate()
                elapsedTimer = nil
                startedAt = nil
                primaryButton.isEnabled = true
                setPrimaryTitle(CGPreflightScreenCaptureAccess() ? "Try recording again" : "Allow Screen Recording")
                statusLabel.stringValue = "Recorder stopped: \(error.localizedDescription)"
                let failedPath = (try? String(contentsOf: statusFile, encoding: .utf8))?
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                let failedSession = failedPath.flatMap { path -> URL? in
                    guard !path.isEmpty else { return nil }
                    let url = URL(fileURLWithPath: path, isDirectory: true)
                    return FileManager.default.fileExists(atPath: url.appendingPathComponent("manifest.json").path)
                        ? url : nil
                }
                writeAppState(status: "error", message: statusLabel.stringValue,
                              session: failedSession)
                statusItem.button?.title = "● AEVN"
                statusItem.button?.contentTintColor = nil
                pauseButton.isHidden = true
                floatingControls.setState(.idle)
                floatingControls.setStartEnabled(true)
                refreshPermissionState()
                updateMenu()
            }
        }
    }

    private func stopRecording() {
        guard isRecording, !isStopping else { return }
        isStopping = true
        elapsedTimer?.invalidate()
        elapsedTimer = nil
        startedAt = nil
        timerLabel.stringValue = "00:00:00"
        primaryButton.isEnabled = false
        pauseButton.isEnabled = false
        setPrimaryTitle("Closing session…")
        statusLabel.stringValue = "Finishing the protected video and checking it locally."
        writeAppState(status: "stopping", message: statusLabel.stringValue)
        floatingControls.setState(.ready)
        floatingControls.setStartEnabled(false)
        try? "stop\n".write(to: controlFile, atomically: true, encoding: .utf8)
        updateMenu()
    }

    private func markCaptureReady(_ token: UUID) {
        guard captureGeneration == token, isRecording, !isStopping, !captureReady else { return }
        captureReady = true
        startedAt = Date()
        accumulatedPausedSeconds = 0
        if isPaused {
            pausedAt = startedAt
            presentPausedState()
            return
        }
        statusLabel.stringValue = "Checking frames locally before saving protected video."
        writeAppState(status: "recording", message: statusLabel.stringValue, startedAt: startedAt)
        statusItem.button?.title = "● AEVN REC"
        statusItem.button?.contentTintColor = .systemRed
        updateElapsed()
    }

    private func updatePrivacySuppression(_ suppressed: Bool) {
        privacySuppressed = suppressed
        guard isRecording, !isStopping, !isPaused, captureReady else { return }
        statusLabel.stringValue = suppressed
            ? "Private content hidden from the protected video."
            : "Checking frames locally before saving protected video."
        writeAppState(status: "recording", message: statusLabel.stringValue, startedAt: startedAt)
    }

    @objc private func togglePause() {
        guard isRecording, primaryButton.isEnabled else { return }
        guard automaticPauseReason == nil else {
            presentPausedState()
            return
        }
        manuallyPaused.toggle()
        reconcilePauseState()
    }

    private func setAutomaticPauseReason(_ reason: CapturePauseReason?) {
        guard automaticPauseReason != reason else { return }
        automaticPauseReason = reason
        reconcilePauseState()
    }

    private func refreshAutomaticPauseReason() {
        setAutomaticPauseReason(CaptureAvailability.automaticPauseReason)
    }

    private func reconcilePauseState() {
        guard isRecording, !isStopping else { return }
        let shouldPause = manuallyPaused || automaticPauseReason != nil
        if shouldPause == isPaused {
            if isPaused { presentPausedState() }
            return
        }

        isPaused = shouldPause
        if shouldPause {
            pausedAt = Date()
            let pauseValue = automaticPauseReason?.rawValue ?? "manual"
            try? "\(pauseValue)\n".write(to: pauseFile, atomically: true, encoding: .utf8)
            presentPausedState()
        } else {
            if let pausedAt { accumulatedPausedSeconds += Date().timeIntervalSince(pausedAt) }
            self.pausedAt = nil
            try? FileManager.default.removeItem(at: pauseFile)
            pauseButton.isEnabled = true
            pauseButton.title = "Pause recording"
            statusLabel.stringValue = privacySuppressed
                ? "Private content hidden from the protected video."
                : "Checking frames locally before saving protected video."
            if !captureReady { statusLabel.stringValue = "Preparing protected capture. The timer starts when frames are being saved." }
            writeAppState(status: captureReady ? "recording" : "starting", message: statusLabel.stringValue, startedAt: startedAt)
            statusItem.button?.title = captureReady ? "● AEVN REC" : "◌ AEVN"
            statusItem.button?.contentTintColor = captureReady ? .systemRed : nil
            floatingControls.setState(.recording)
        }
        updateElapsed()
        updateMenu()
    }

    private func presentPausedState() {
        let message = automaticPauseReason?.message ?? "Paused. No screen frames are being processed."
        pauseButton.isEnabled = automaticPauseReason == nil
        pauseButton.title = automaticPauseReason == nil ? "Resume recording" : "Waiting for display"
        statusLabel.stringValue = message
        writeAppState(status: "paused", message: message, startedAt: startedAt)
        statusItem.button?.title = "Ⅱ AEVN"
        statusItem.button?.contentTintColor = .systemOrange
        floatingControls.setState(.paused)
    }

    private func updateElapsed() {
        refreshAutomaticPauseReason()
        guard let startedAt else { return }
        let currentPause = pausedAt.map { Date().timeIntervalSince($0) } ?? 0
        let seconds = max(0, Int(Date().timeIntervalSince(startedAt) - accumulatedPausedSeconds - currentPause))
        let value = String(format: "%02d:%02d:%02d", seconds / 3600, (seconds % 3600) / 60, seconds % 60)
        timerLabel.stringValue = value
        floatingControls.setElapsed(value)
        if !isStopping { writeAppState(status: isPaused ? "paused" : "recording", message: statusLabel.stringValue, startedAt: startedAt) }
    }

    private func updateMenu() {
        let granted = CGPreflightScreenCaptureAccess()
        menuRecordItem?.isHidden = !granted
        menuRecordItem?.isEnabled = granted && AXIsProcessTrusted() && !isRecording && !isStopping
        menuPauseItem?.isEnabled = isRecording && primaryButton.isEnabled
        menuPauseItem?.title = isPaused ? "Resume Recording" : "Pause Recording"
        menuStopItem?.isEnabled = isRecording && !isStopping
    }

    @objc private func showWindow() {
        NSApp.activate(ignoringOtherApps: true)
        RecorderTheme.present(window, makeKey: true)
    }

    @objc private func startFromMenu() {
        showWindow()
        beginStartFlow()
    }

    @objc private func stopFromMenu() {
        showWindow()
        stopRecording()
    }

    @objc private func openLatestSession() {
        guard let latestSession else { return }
        if reviewController == nil { reviewController = SessionReviewController() }
        reviewController?.show(sessionDirectory: latestSession)
    }

    @objc private func quitApplication() {
        if isRecording { try? "stop\n".write(to: controlFile, atomically: true, encoding: .utf8) }
        NSApp.terminate(nil)
    }

    private func writeAppState(
        status: String,
        message: String,
        startedAt: Date? = nil,
        session: URL? = nil,
        receivedURL: String? = nil
    ) {
        var value: [String: Any] = [
            "status": status,
            "message": message,
            "permissionGranted": CGPreflightScreenCaptureAccess(),
            "permissionRequested": permissionWasRequested,
            "accessibilityGranted": AXIsProcessTrusted(),
            "elapsedSeconds": self.startedAt.map {
                max(0, Date().timeIntervalSince($0) - accumulatedPausedSeconds - (pausedAt.map { Date().timeIntervalSince($0) } ?? 0))
            } ?? 0,
            "captureMode": "redacted_video",
            "updatedAt": ISO8601DateFormatter().string(from: Date()),
        ]
        if let startedAt { value["startedAt"] = ISO8601DateFormatter().string(from: startedAt) }
        if let session {
            value["sessionPath"] = session.path
            value["sessionName"] = session.lastPathComponent
        }
        if receivedURL != nil { value["receivedURL"] = "redacted" }
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.prettyPrinted, .sortedKeys]) else { return }
        try? data.write(to: appStateFile, options: .atomic)
        try? FileManager.default.setAttributes([.posixPermissions: NSNumber(value: 0o600)], ofItemAtPath: appStateFile.path)
    }
}
