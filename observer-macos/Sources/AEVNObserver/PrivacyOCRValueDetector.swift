import CoreGraphics
import Foundation
import Vision

// Vision can split one visual line into several observations. Match each
// observation and short, adjacent runs on the same line; return only geometry.
enum PrivacyOCRValueDetector {
    struct Detected {
        let ruleID: String
        let box: CGRect // Vision-normalized, bottom-left origin
    }

    private struct Segment {
        let text: String
        let box: CGRect
        let candidate: VNRecognizedText
    }

    // Account pickers and native autofill menus sit outside the page DOM.
    // Mask only the visible address text, including in those menus, rather
    // than covering the surrounding browser window.
    private static let emailPattern = try! NSRegularExpression(
        pattern: #"(?i)(?<![a-z0-9._%+\-])[a-z0-9._%+\-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}(?![a-z0-9.-])"#
    )

    private static func emailMatches(in text: String) -> [NSRange] {
        emailPattern.matches(in: text, range: NSRange(text.startIndex..<text.endIndex, in: text))
            .map(\.range)
    }

    // A reveal control is part of the captured pixels, so its position is
    // synchronized with the frame even when AX/DOM geometry is one frame late
    // during a move or resize. The compact field directly above it is masked
    // regardless of the password's characters or whether OCR can read them.
    static func passwordRevealRegions(_ lines: [(text: String, box: CGRect)]) -> [CGRect] {
        lines.compactMap { text, label in
            let normalized = text.trimmingCharacters(in: .whitespacesAndNewlines)
                .lowercased().replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            guard normalized.range(of: #"^(?:show|hide|reveal|conceal) (?:the )?(?:password|passphrase|pin)$"#,
                                   options: .regularExpression) != nil else { return nil }
            let region = CGRect(x: label.minX - 0.035,
                                y: label.maxY + 0.003,
                                width: max(0.25, label.width * 4.2),
                                height: max(0.065, label.height * 4.8))
                .intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
            return region.isNull || region.isEmpty ? nil : region
        }
    }

    private static func isFieldLabel(_ text: String) -> Bool {
        if PrivacyRuleLibrary.isStandaloneFieldLabel(text) { return true }
        // A prior mask, clipping or OCR can remove the last glyph of a label.
        // Accept a narrowly truncated credential word only with the same
        // adjacency checks as a complete label. Never fuzzy-match prose.
        let normalized = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ":-–—"))
        return ["password", "passphrase", "passcode"].contains { label in
            normalized.count >= 6 && normalized.count < label.count &&
                label.count - normalized.count <= 2 && label.hasPrefix(normalized)
        }
    }

    private static func isFieldValue(_ text: String) -> Bool {
        let value = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard value.count >= 3, !isFieldLabel(value) else { return false }
        // Help links and explanatory sentences are not the value of a field.
        if value.range(of: #"(?i)^(?:forgot|show|hide|reveal|conceal|reset|change|save|enter|type|confirm|re-enter)\b.*(?:password|passphrase|passcode|pin)"#,
                       options: .regularExpression) != nil { return false }
        if value.contains(" ") && (value.hasSuffix(".") || value.hasSuffix("?") || value.contains(": ")) {
            return false
        }
        return true
    }

    // The independent video audit must notice an arbitrary revealed value,
    // rather than relying on token-shaped strings. The label by itself is not
    // an audit failure; only readable text inside its field is.
    static func exposedPasswordValues(_ lines: [(text: String, box: CGRect)]) -> [Detected] {
        let regions = passwordRevealRegions(lines)
        return lines.compactMap { text, box in
            let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard trimmed.count >= 3,
                  !isFieldLabel(trimmed),
                  regions.contains(where: { region in
                      let overlap = region.intersection(box)
                      return !overlap.isNull && overlap.width * overlap.height >=
                          box.width * box.height * 0.5
                  }) else { return nil }
            return Detected(ruleID: "P03.revealed-password", box: box)
        }
    }

    // Match an actual value adjacent to a field label in the same raster.
    // This covers arbitrary strings that have no recognizable token prefix,
    // including a revealed password in an app with no Show button.
    // Never guess a rectangle beside a standalone label: on a stacked form
    // that clips the label without hiding its value. AX/DOM protect controls
    // whose contents are unreadable; OCR uses the current value's geometry.
    static func labelledFieldValues(_ lines: [(text: String, box: CGRect)]) -> [Detected] {
        let credentialPrompt = #"(?i)^(?:enter|type|confirm|re-enter)(?: your| the| a)? (?:current |new )?(?:password|passphrase|pin|security code)$"#
        var found = [Detected]()
        for (text, label) in lines {
            let isCredentialPrompt = text.trimmingCharacters(in: .whitespacesAndNewlines)
                .range(of: credentialPrompt, options: .regularExpression) != nil
            guard isFieldLabel(text) || isCredentialPrompt else { continue }
            let values = lines.filter { entry in
                let (candidate, box) = entry
                guard box != label,
                      isFieldValue(candidate) else { return false }
                let onRight =
                    abs(box.midY - label.midY) <= max(label.height, box.height) * 0.6 &&
                    box.minX >= label.maxX && box.minX - label.maxX < 0.15
                let below = label.minY >= box.maxY &&
                    // Scale with both text lines. A fixed normalized gap
                    // missed ordinary input padding at some font sizes.
                    label.minY - box.maxY < max(label.height, box.height) * 2.0 &&
                    abs(box.minX - label.minX) < 0.08
                return onRight || below
            }.sorted {
                abs($0.box.midY - label.midY) + abs($0.box.minX - label.maxX) <
                abs($1.box.midY - label.midY) + abs($1.box.minX - label.maxX)
            }
            if let value = values.first {
                found.append(Detected(ruleID: "P04.labelled-field-value", box: value.box))
            }
        }
        return found
    }

    // The macOS passkey/autofill chooser is outside the web page and often
    // renders account rows too small for OCR. Its standard sign-in context and
    // credential label identify the compact menu. Never expand this to the
    // whole login form or browser window.
    static func credentialPickerBox(_ lines: [(text: String, box: CGRect)]) -> CGRect? {
        guard lines.contains(where: {
            let value = $0.text.lowercased()
            return value.contains("sign in") || value.contains("choose an account")
        }) else { return nil }
        let emails = lines.filter { !emailMatches(in: $0.text).isEmpty }
        let hints = lines.filter {
            let value = $0.text.lowercased()
            return value.contains("passkey") || value.contains("apple passwords") ||
                value.contains("manage passwords")
        }
        guard let hint = hints.first(where: { candidate in
            emails.contains(where: { email in
                abs(email.box.midY - candidate.box.midY) < 0.18 &&
                abs(email.box.minX - candidate.box.minX) < 0.15
            })
        }) else { return nil }
        let nearby = (emails + hints).filter {
            abs($0.box.midY - hint.box.midY) < 0.2 &&
            abs($0.box.minX - hint.box.minX) < 0.15
        }
        let cluster = nearby.reduce(hint.box) { $0.union($1.box) }
        let menu = CGRect(x: cluster.minX - 0.025,
                          y: cluster.minY - 0.30,
                          width: cluster.width + 0.065,
                          height: cluster.height + 0.38)
            .intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
        guard !menu.isNull, menu.width * menu.height < 0.13 else { return nil }
        return menu
    }

    static func detect(_ observations: [VNRecognizedTextObservation]) -> [Detected] {
        let segments = observations.compactMap { observation -> Segment? in
            guard let candidate = observation.topCandidates(1).first else { return nil }
            return Segment(text: candidate.string, box: observation.boundingBox,
                           candidate: candidate)
        }
        var found: [Detected] = []
        for segment in segments {
            for match in PrivacyRuleLibrary.matches(in: segment.text) {
                found.append(Detected(ruleID: match.ruleID,
                                      box: preciseBox(match.range, in: segment) ?? segment.box))
            }
            for range in emailMatches(in: segment.text) {
                found.append(Detected(ruleID: "P01.email-address",
                                      box: preciseBox(range, in: segment) ?? segment.box))
            }
        }
        if let menu = credentialPickerBox(segments.map { ($0.text, $0.box) }) {
            found.append(Detected(ruleID: "P02.credential-suggestions", box: menu))
        }
        found.append(contentsOf: exposedPasswordValues(segments.map { ($0.text, $0.box) }))
        found.append(contentsOf: labelledFieldValues(segments.map { ($0.text, $0.box) }))

        var rows: [[Segment]] = []
        for segment in segments.sorted(by: { $0.box.midY > $1.box.midY }) {
            if let index = rows.firstIndex(where: { row in
                guard let first = row.first else { return false }
                return abs(first.box.midY - segment.box.midY) <=
                    max(first.box.height, segment.box.height) * 0.65
            }) {
                rows[index].append(segment)
            } else {
                rows.append([segment])
            }
        }
        for row in rows {
            let sorted = row.sorted { $0.box.minX < $1.box.minX }
            var run: [Segment] = []
            func flush() {
                guard run.count > 1 else { run.removeAll(); return }
                let joined = run.map(\.text).joined(separator: " ")
                let matches = PrivacyRuleLibrary.matches(in: joined)
                let spans = matches.map { ($0.ruleID, $0.range) } +
                    emailMatches(in: joined).map { ("P01.email-address", $0) }
                for (ruleID, range) in spans {
                    var offset = 0
                    for segment in run {
                        let length = (segment.text as NSString).length
                        let start = max(range.location, offset)
                        let end = min(range.location + range.length, offset + length)
                        if end > start {
                            let local = NSRange(location: start - offset, length: end - start)
                            found.append(Detected(ruleID: ruleID,
                                                  box: preciseBox(local, in: segment) ?? segment.box))
                        }
                        offset += length + 1
                    }
                }
                run.removeAll()
            }
            for segment in sorted {
                if let previous = run.last, segment.box.minX - previous.box.maxX > 0.06 {
                    flush()
                }
                run.append(segment)
            }
            flush()
        }
        return found
    }

    private static func preciseBox(_ range: NSRange, in segment: Segment) -> CGRect? {
        guard let span = Range(range, in: segment.text),
              let precise = try? segment.candidate.boundingBox(for: span) else { return nil }
        return precise.boundingBox
    }
}
