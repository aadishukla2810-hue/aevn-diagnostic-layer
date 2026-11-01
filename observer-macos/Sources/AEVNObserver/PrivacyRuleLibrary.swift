import Foundation

// This is the executable, offline subset of docs/sensitive-content-detection-catalog.md.
// The same value rules protect capture OCR and the encoded-video audit.
struct PrivacyRuleMatch {
    let ruleID: String
    let range: NSRange
}

enum PrivacyRuleLibrary {
    private struct CompiledValueRule {
        let id: String
        let expression: NSRegularExpression
        let group: Int
        let validator: String
    }

    private static let fieldRules: [NSRegularExpression] = PrivacyRuleDefinitions.fieldRules.map { rule in
        try! NSRegularExpression(pattern: rule.pattern, options: [.caseInsensitive])
    }
    private static let valueRules: [CompiledValueRule] = PrivacyRuleDefinitions.valueRules.map { rule in
        let options: NSRegularExpression.Options = rule.ignoreCase ? [.caseInsensitive] : []
        return CompiledValueRule(id: rule.id,
                                 expression: try! NSRegularExpression(pattern: rule.pattern, options: options),
                                 group: rule.group, validator: rule.validator)
    }

    static func hasFieldLabel(_ text: String) -> Bool {
        let normalized = text.replacingOccurrences(of: "([a-z])([A-Z])", with: "$1 $2",
                                                    options: .regularExpression)
            .replacingOccurrences(of: "_", with: " ")
        let range = NSRange(normalized.startIndex..<normalized.endIndex, in: normalized)
        return fieldRules.contains { $0.firstMatch(in: normalized, range: range) != nil }
    }

    static func isStandaloneFieldLabel(_ text: String) -> Bool {
        let label = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: ":*=.-–— \t"))
        guard !label.isEmpty, label.count <= 36 else { return false }
        let range = NSRange(label.startIndex..<label.endIndex, in: label)
        return fieldRules.contains { $0.firstMatch(in: label, range: range)?.range == range }
    }

    static func matches(in text: String) -> [PrivacyRuleMatch] {
        let fullRange = NSRange(text.startIndex..<text.endIndex, in: text)
        var results: [PrivacyRuleMatch] = []
        for rule in valueRules {
            for match in rule.expression.matches(in: text, range: fullRange) {
                let candidate = match.range(at: rule.group)
                guard candidate.location != NSNotFound,
                      let safeRange = validatedRange(candidate, in: text, kind: rule.validator) else { continue }
                results.append(PrivacyRuleMatch(ruleID: rule.id, range: safeRange))
            }
        }
        return results
    }

    static func hasDirectSecret(_ text: String) -> Bool { !matches(in: text).isEmpty }

    private static func validatedRange(_ range: NSRange, in text: String, kind: String) -> NSRange? {
        guard let swiftRange = Range(range, in: text) else { return nil }
        let value = String(text[swiftRange])
        switch kind {
        case "none": return range
        case "payment-card":
            let digits = value.filter { $0.isASCII && $0.isNumber }.compactMap(\.wholeNumberValue)
            guard (13...19).contains(digits.count), knownCardPrefix(digits), passesLuhn(digits) else { return nil }
            return range
        case "payment-card-labelled":
            // A value explicitly identified as a card number still needs hiding
            // when it is an incomplete or intentionally invalid test number.
            let digits = value.filter { $0.isASCII && $0.isNumber }
            return (13...19).contains(digits.count) ? range : nil
        case "aadhaar-labelled":
            // Labels distinguish an Aadhaar number from an arbitrary twelve-
            // digit order ID. Fake/invalid test numbers still need protection.
            let digits = value.filter { $0.isASCII && $0.isNumber }
            return digits.count == 12 ? range : nil
        case "phone-labelled":
            // International numbers vary in grouping and country code. Limit
            // this broad rule to an explicitly labelled phone value.
            let digits = value.filter { $0.isASCII && $0.isNumber }
            return (7...15).contains(digits.count) && Set(digits).count > 1 ? range : nil
        case "us-ssn":
            let digits = value.filter(\.isNumber)
            guard digits.count == 9,
                  let area = Int(digits.prefix(3)), area != 0, area != 666, area < 900,
                  digits.dropFirst(3).prefix(2) != "00", digits.suffix(4) != "0000" else { return nil }
            return range
        case "iban": return verifiedIBANRange(range, value: value)
        default: return nil
        }
    }

    private static func knownCardPrefix(_ d: [Int]) -> Bool {
        let first2 = d[0] * 10 + d[1]
        let first4 = first2 * 100 + d[2] * 10 + d[3]
        return d[0] == 4 || (51...55).contains(first2) || (2221...2720).contains(first4) ||
               [34, 37, 65].contains(first2) || first4 == 6011 || (644...649).contains(first4 / 10) ||
               (3528...3589).contains(first4)
    }

    private static func passesLuhn(_ digits: [Int]) -> Bool {
        var total = 0
        for (offset, digit) in digits.reversed().enumerated() {
            let doubled = offset.isMultiple(of: 2) ? digit : digit * 2
            total += doubled > 9 ? doubled - 9 : doubled
        }
        return total.isMultiple(of: 10)
    }

    private static let ibanLengths: [String: Int] = [
        "AT": 20, "BE": 16, "CH": 21, "DE": 22, "DK": 18, "ES": 24, "FI": 18,
        "FR": 27, "GB": 22, "GR": 27, "IE": 22, "IL": 23, "IT": 27, "LU": 20,
        "NL": 18, "NO": 15, "PL": 28, "PT": 25, "SA": 24, "SE": 24, "TR": 26, "AE": 23
    ]

    private static func verifiedIBANRange(_ range: NSRange, value: String) -> NSRange? {
        let upper = value.uppercased()
        guard upper.count >= 4 else { return nil }
        let country = String(upper.prefix(2))
        guard let expected = ibanLengths[country] else { return nil }
        var compact = ""
        var consumedUTF16 = 0
        for character in upper {
            consumedUTF16 += String(character).utf16.count
            if character == " " || character == "\t" { continue }
            compact.append(character)
            if compact.count == expected { break }
        }
        guard compact.count == expected,
              compact.prefix(2).allSatisfy({ $0.isASCII && $0.isLetter }),
              compact.dropFirst(2).prefix(2).allSatisfy({ $0.isASCII && $0.isNumber }) else { return nil }
        let rearranged = String(compact.dropFirst(4)) + String(compact.prefix(4))
        var remainder = 0
        for character in rearranged {
            if let digit = character.wholeNumberValue, character.isASCII {
                remainder = (remainder * 10 + digit) % 97
            } else if let ascii = character.asciiValue, ascii >= 65 && ascii <= 90 {
                let twoDigits = Int(ascii - 65) + 10
                remainder = (remainder * 100 + twoDigits) % 97
            } else { return nil }
        }
        return remainder == 1 ? NSRange(location: range.location, length: consumedUTF16) : nil
    }

    static func selfTest() throws {
        for fixture in PrivacyRuleDefinitions.testFixtures {
            guard matches(in: fixture.line).contains(where: { match in
                guard match.ruleID == fixture.id,
                      let span = Range(match.range, in: fixture.line) else { return false }
                return fixture.line[span] == fixture.value
            }) else {
                throw NSError(domain: "AEVNPrivacyRules", code: 3,
                              userInfo: [NSLocalizedDescriptionKey: "Privacy fixture failed: \(fixture.id)"])
            }
        }
        let positive = [
            "Password: exampleSecret123!", "Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456",
            "github_pat_abcdefghijklmnopqrstuvwxyz123456", "glpat-abcdefghijklmnopqrstuvwxyz123456",
            "4111 1111 1111 1111", "Card number- 1234 1234 5678 5432",
            "API Key - syntheticValue123", "IBAN GB82 WEST 1234 5698 7654 32",
            "SSN: 123-45-6789", "Verification code - 123456",
            "Aadhaar no. - 1234 5678 9012", "Mobile number - +91 98765 43210",
            "postgres://reader:examplePassword99@db.example.test/main"
        ]
        let negative = [
            "How password fields work", "API key documentation", "Invoice #4821 approved",
            "4111 1111 1111 1112", "Card number- 1234", "IBAN GB82 WEST 1234 5698 7654 33",
            "SSN: 000-00-0000", "customer@example.com", "account number of orders: 1288",
            "Aadhaar no. - 1234", "Mobile number - 1234"
        ]
        guard positive.allSatisfy(hasDirectSecret), negative.allSatisfy({ !hasDirectSecret($0) }),
              hasFieldLabel("apiKey"), hasFieldLabel("Bank account"),
              isStandaloneFieldLabel("Aadhaar no. -"), isStandaloneFieldLabel("Mobile number -"),
              !hasFieldLabel("secretary_name"), !hasFieldLabel("invoice status") else {
            throw NSError(domain: "AEVNPrivacyRules", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "Privacy rule positive/negative fixture failed"])
        }
        let example = "Reference 4821 · Password: exampleSecret123! · Approved"
        guard let found = matches(in: example).first,
              let span = Range(found.range, in: example),
              example[span] == "exampleSecret123!" else {
            throw NSError(domain: "AEVNPrivacyRules", code: 2,
                          userInfo: [NSLocalizedDescriptionKey: "Secret match did not locate only its value"])
        }
    }
}
