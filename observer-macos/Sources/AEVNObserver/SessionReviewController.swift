import AppKit
import AVFoundation
import AVKit

@MainActor
final class SessionReviewController: NSWindowController {
    private let playerView = AVPlayerView()
    private let loadingLabel = NSTextField(labelWithString: "Preparing session…")
    private let privacyLabel = NSTextField(labelWithString: "")
    private var privacyObservations = [SafeScreenObservation]()
    private var videoStartOffsetSeconds = 0.0
    private var timeObserver: Any?

    init() {
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 960, height: 620),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "AEVN · Recording"
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = RecorderTheme.background
        window.center()
        super.init(window: window)
        buildView()
    }

    required init?(coder: NSCoder) { nil }

    func show(sessionDirectory: URL) {
        NSApp.activate(ignoringOtherApps: true)
        if let window { RecorderTheme.present(window, makeKey: true) }
        loadingLabel.stringValue = "Preparing session…"
        loadingLabel.isHidden = false
        if let timeObserver, let player = playerView.player { player.removeTimeObserver(timeObserver) }
        timeObserver = nil
        playerView.player = nil
        privacyObservations = []
        videoStartOffsetSeconds = 0
        privacyLabel.stringValue = ""
        if let data = try? Data(contentsOf: sessionDirectory.appendingPathComponent("manifest.json")),
           let manifest = try? JSONCoding.decoder.decode(SessionManifest.self, from: data),
           manifest.captureMode == "event_only" {
            loadingLabel.stringValue = "This session saved privacy-filtered activity events.\nNo screen recording was stored."
            return
        }
        Task {
            do {
                let playerItem = try await makePlayerItem(sessionDirectory: sessionDirectory)
                if let data = try? Data(contentsOf: sessionDirectory.appendingPathComponent("manifest.json")),
                   let manifest = try? JSONCoding.decoder.decode(SessionManifest.self, from: data) {
                    videoStartOffsetSeconds = manifest.videoStartOffsetSeconds ?? 0
                }
                privacyObservations = loadFrameReasons(from: sessionDirectory)
                privacyLabel.stringValue = privacyObservations.isEmpty
                    ? "Redaction reasons were not saved for this recording."
                    : "Privacy decisions are shown here as the video plays."
                let player = AVPlayer(playerItem: playerItem)
                playerView.player = player
                timeObserver = player.addPeriodicTimeObserver(
                    forInterval: CMTime(seconds: 0.5, preferredTimescale: 600), queue: .main
                ) { [weak self] time in
                    Task { @MainActor [weak self] in self?.showPrivacyReason(at: time.seconds) }
                }
                loadingLabel.isHidden = true
            } catch {
                loadingLabel.stringValue = "Could not open this session: \(error.localizedDescription)"
            }
        }
    }

    private func buildView() {
        guard let content = window?.contentView else { return }
        playerView.translatesAutoresizingMaskIntoConstraints = false
        playerView.controlsStyle = .floating
        playerView.videoGravity = .resizeAspect
        loadingLabel.translatesAutoresizingMaskIntoConstraints = false
        loadingLabel.font = NSFont.systemFont(ofSize: 14, weight: .medium)
        loadingLabel.textColor = .secondaryLabelColor
        loadingLabel.alignment = .center
        loadingLabel.maximumNumberOfLines = 3
        privacyLabel.translatesAutoresizingMaskIntoConstraints = false
        privacyLabel.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        privacyLabel.textColor = .secondaryLabelColor
        privacyLabel.lineBreakMode = .byTruncatingTail
        content.addSubview(playerView)
        content.addSubview(loadingLabel)
        content.addSubview(privacyLabel)
        NSLayoutConstraint.activate([
            playerView.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            playerView.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            playerView.topAnchor.constraint(equalTo: content.topAnchor),
            playerView.bottomAnchor.constraint(equalTo: privacyLabel.topAnchor, constant: -8),
            privacyLabel.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 18),
            privacyLabel.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -18),
            privacyLabel.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -10),
            privacyLabel.heightAnchor.constraint(equalToConstant: 17),
            loadingLabel.centerXAnchor.constraint(equalTo: content.centerXAnchor),
            loadingLabel.centerYAnchor.constraint(equalTo: content.centerYAnchor),
        ])
    }

    private func loadFrameReasons(from directory: URL) -> [SafeScreenObservation] {
        guard let data = try? Data(contentsOf: directory.appendingPathComponent("safe-observations.jsonl")),
              let text = String(data: data, encoding: .utf8) else { return [] }
        return text.split(separator: "\n").compactMap { line in
            try? JSONCoding.decoder.decode(SafeScreenObservation.self, from: Data(line.utf8))
        }.filter { $0.type == "frame_privacy" || $0.type == "capture_gap" }
    }

    private func showPrivacyReason(at seconds: Double) {
        guard !privacyObservations.isEmpty else { return }
        let sessionSeconds = seconds + videoStartOffsetSeconds
        let near = privacyObservations.filter {
            $0.sessionOffsetSeconds <= sessionSeconds + 0.25 &&
                $0.sessionOffsetSeconds >= sessionSeconds - 1.5
        }
        guard !near.isEmpty else {
            privacyLabel.stringValue = "No frame decision recorded at this point."
            return
        }
        let latestOffset = near.map(\.sessionOffsetSeconds).max() ?? 0
        let latest = near.filter { abs($0.sessionOffsetSeconds - latestOffset) < 0.03 }
        let reasons = Set(latest.compactMap(\.privacyReason))
        if latest.contains(where: { $0.captureSource == "held_frame" }) {
            privacyLabel.stringValue = "Live frame withheld · showing the last safe image."
            return
        }
        if latest.contains(where: { $0.type == "capture_gap" }) {
            privacyLabel.stringValue = "Capture gap · the previous safe image stays on screen."
            return
        }
        if reasons.contains("no_safe_frame_yet") {
            privacyLabel.stringValue = "Waiting for the first frame that passes the privacy check."
            return
        }
        if reasons.contains("sensitive_field") || reasons.contains("ocr_secret_text") ||
            reasons.contains("browser_masked_region") {
            privacyLabel.stringValue = "Sensitive region hidden before this frame was saved."
        } else if reasons.contains("excluded_app_window") {
            privacyLabel.stringValue = "Sensitive app window hidden before this frame was saved."
        } else if reasons.contains("unmatched_window") || reasons.contains("empty_accessibility_tree") ||
                    reasons.contains("unavailable_accessibility_tree") || reasons.contains("inspection_limit") {
            privacyLabel.stringValue = "Window hidden because its contents could not be inspected safely."
        } else if reasons.contains("foreground_changed") {
            privacyLabel.stringValue = "Frame withheld while switching apps or displays."
        } else if reasons.contains("accessibility_unavailable") || reasons.contains("inspection_failed") {
            privacyLabel.stringValue = "Frame withheld because the privacy check was unavailable."
        } else if reasons.contains("opaque_canvas") {
            privacyLabel.stringValue = "Opaque app region hidden because its contents could not be inspected."
        } else if reasons.contains("browser_tab_only") {
            privacyLabel.stringValue = "Browser page only · tabs and address bar omitted."
        } else if reasons.contains("recording_start_placeholder") || reasons.contains("recording_end_placeholder") {
            privacyLabel.stringValue = "Blank frame marks the start or end of the recording."
        } else {
            privacyLabel.stringValue = "No privacy region hidden in this frame."
        }
    }

    private func makePlayerItem(sessionDirectory: URL) async throws -> AVPlayerItem {
        let manifestURL = sessionDirectory.appendingPathComponent("manifest.json")
        let manifest = try JSONCoding.decoder.decode(
            SessionManifest.self,
            from: Data(contentsOf: manifestURL)
        )
        if manifest.captureMode == "redacted_video" {
            guard manifest.status == "complete", manifest.privacyReviewedAt != nil,
                  manifest.videoChunks == ["protected-recording.mov"] else {
                throw NSError(domain: "AEVNObserver", code: 42, userInfo: [
                    NSLocalizedDescriptionKey: "This video is unavailable until privacy review completes"
                ])
            }
        }
        let composition = AVMutableComposition()
        guard let destinationTrack = composition.addMutableTrack(
            withMediaType: .video,
            preferredTrackID: kCMPersistentTrackID_Invalid
        ) else {
            throw NSError(domain: "AEVNObserver", code: 40, userInfo: [
                NSLocalizedDescriptionKey: "Could not create the session timeline"
            ])
        }

        var insertionTime = CMTime.zero
        for chunkName in manifest.videoChunks {
            let asset = AVURLAsset(url: sessionDirectory.appendingPathComponent(chunkName))
            let duration = try await asset.load(.duration)
            guard duration.seconds > 0,
                  let sourceTrack = try await asset.loadTracks(withMediaType: .video).first else { continue }
            try destinationTrack.insertTimeRange(
                CMTimeRange(start: .zero, duration: duration),
                of: sourceTrack,
                at: insertionTime
            )
            insertionTime = insertionTime + duration
        }
        guard insertionTime.seconds > 0 else {
            throw NSError(domain: "AEVNObserver", code: 41, userInfo: [
                NSLocalizedDescriptionKey: "No recorded video was found"
            ])
        }
        return AVPlayerItem(asset: composition)
    }
}
