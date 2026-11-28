import Foundation

/// The stranger's prompt and answer, as plain values. No Firebase here, so tests can check it.
/// Mirrors buildPrompt / parseGuess in src/attack.ts. Keep the wording identical to the web app.

struct Reasoning: Codable, Hashable, Sendable {
    var clue: String
    var inference: String
}

/// The stranger's raw answer. `guessLat`/`guessLng` are INTERNAL ONLY: the engine uses them once to
/// measure the distance against the photo's GPS, then drops them. They are never shown or stored.
struct StrangerGuess: Sendable {
    var precision: Precision
    var radiusMeters: Double
    var guessLat: Double?
    var guessLng: Double?
    var placeName: String
    var reasoning: [Reasoning]
}

/// Everything that leaves the phone for one stranger test. Built from clue type + text ONLY:
/// it has no field for an image, a region, EXIF or a location, and no way to get one.
struct StrangerRequest: Sendable, Equatable {
    let prompt: String
    let model: String
    let grounding: Grounding
    let thinking: String

    init(clues: [Clue], model: String = StrangerConfig.model, grounding: Grounding = .none) {
        // Whoever calls this: Vision fallback lines that don't look like a location, and anything that looks like
        // coordinates printed in the photo, never get into the prompt.
        self.prompt = StrangerPrompt.build(StrangerRequest.outgoing(clues), jsonInstructions: grounding != .none)
        self.model = model
        self.grounding = grounding
        self.thinking = "LOW"
    }
}

extension StrangerRequest {
    /// The lines that leave the phone, in order: the sendable clues, one line per thing said (mirrors
    /// `dedupeLines(sendableClues(all))` in src/app/engine.ts).
    static func outgoing(_ clues: [Clue]) -> [Clue] { Tell.dedupeLines(sendable(clues)) }
    static func dedupeLines(_ clues: [Clue]) -> [Clue] { Tell.dedupeLines(clues) }

    /// The clues that may leave the phone, in order, before de-duplication. Mirrors sendableClues in src/attack.ts.
    static func sendable(_ clues: [Clue]) -> [Clue] {
        let sendable = clues.filter(\.isSendable)
        let keep = sendable.filter { !CoordinateGuard.looksLikeCoordinates($0.text) }
        // A pair can also be split across clues, alone or inside words ("Bus stop 49.22" + "Platform 17.66"), in any
        // order. Count coordinate-like numbers across ALL outgoing clues: two or more, or one next to a coordinate
        // already held back, and every clue carrying one stays on the phone.
        let carriers = keep.filter { !CoordinateGuard.coordNumbers($0.text).isEmpty }
        let total = carriers.reduce(0) { $0 + CoordinateGuard.coordNumbers($1.text).count }
        let hold = total >= 2 || (total >= 1 && keep.count < sendable.count)
        return hold ? keep.filter { c in !carriers.contains(c) } : keep
    }

    /// Clues held back because they spell out a location (coordinates, or a split pair). Never "safe" while any remain.
    /// (Vision fallback text that isn't a location is "not sent" too, but it isn't a location, so it isn't counted here.)
    static func withheldCoordinates(_ clues: [Clue]) -> [Clue] {
        let out = Set(sendable(clues))
        return clues.filter { $0.isSendable && !out.contains($0) }
    }

}

/// Coordinates printed in a photo (a GPS overlay, a map screenshot, a survey marker) would hand the stranger the
/// answer and defeat "the cloud never gets your location". They FAIL CLOSED: never sent, and always a strong clue
/// (isStrong), so a photo with its position printed on it can never be called safe. Mirrors src/attack.ts.
enum CoordinateGuard {
    /// Index of the bare pair pattern in `patterns`: the only one that skips valid clock ranges.
    static let pairIndex = 1
    static let patterns: [(String, Bool)] = [  // (regex, case-insensitive)
        ("-?\\d{1,3}\\.\\d{4,}", false),                                            // one precise decimal: 49.2254956
        ("-?\\d{1,3}\\.\\d{2,}\\s*°?\\s*(?:[,;/\\s–—]|\\s-\\s|-(?=\\d))\\s*-?\\d{1,3}\\.\\d{2,}", false), // a pair: 49.22, 17.66 · 12.34-56.78
        ("\\b\\d{1,3}(\\.\\d+)?\\s*°?\\s*[NSEW]\\b|\\b[NSEW]\\s*\\d{1,3}\\.\\d{2,}", true),   // 49.2254 N, N 49.2254
        ("\\d{1,3}\\s*°\\s*\\d{1,2}\\s*['′’]", false),                              // 49°13′
        ("\\b(lat|lon|lng|latitude|longitude|gps)\\b\\s*[:=]?\\s*-?\\d", true),        // lat: 49.2
        ("\\b[23456789CFGHJMPQRVWX]{4,8}\\+[23456789CFGHJMPQRVWX]{2,3}\\b", true),       // plus code 9F2RMH4C+X5
    ]

    /// Same characters for look-alikes (NFKC: full-width digits, ″ etc.).
    static func nfkc(_ t: String) -> String { t.precomposedStringWithCompatibilityMapping }

    /// Flagged if the text matches as written OR with decimal commas read as dots. Both readings, because a comma can be
    /// the decimal mark ("49,2254 17,6690") or the separator between the two numbers ("49.225,17.669").
    static func looksLikeCoordinates(_ text: String) -> Bool {
        // Checked on the text as written: prices are NOT removed ("€49.22 17.66" must still read as a pair; a real price
        // list can't match, the currency sign breaks the pair pattern). Valid clock ranges are skipped ONLY for the bare
        // pair pattern; every labelled pattern (lat/lon/gps, N/S/E/W, degrees, plus codes) sees the full text.
        let raw = nfkc(text)
        let pairText = stripHours(raw)
        func dot(_ t: String) -> String { t.replacing(/(\d),(\d)/) { "\($0.output.1).\($0.output.2)" } }
        return patterns.enumerated().contains { i, pc in
            let (p, ci) = pc
            let t = i == pairIndex ? pairText : raw
            let o: String.CompareOptions = ci ? [.regularExpression, .caseInsensitive] : .regularExpression
            return t.range(of: p, options: o) != nil || dot(t).range(of: p, options: o) != nil
        }
    }

    /// Prices and opening hours are not coordinates, but only when they really look like them: a price has exactly two
    /// decimals next to a currency; hours are a range of valid clock times (h ≤ 24, min ≤ 59). Mirrors src/attack.ts.
    /// (Residual: a 2-decimal pair that is also a valid clock range, e.g. "12.34–13.45", reads as hours.)
    static let price = "[€$£¥₸₽₴]\\s*\\d+[.,]\\d{2}(?!\\d)|\\d+[.,]\\d{2}(?!\\d)\\s*(?:[€$£¥₸₽₴]|kč|czk|eur|usd|тг|руб|zł)(?!\\p{L})"

    static func stripHours(_ t: String) -> String {
        t.replacing(/\b(\d{1,2})[.:](\d{2})\s*[–—-]\s*(\d{1,2})[.:](\d{2})(?!\d)/) { m in
            let ok = (Int(m.output.1) ?? 99) <= 24 && (Int(m.output.2) ?? 99) <= 59 && (Int(m.output.3) ?? 99) <= 24 && (Int(m.output.4) ?? 99) <= 59
            return ok ? " " : String(m.output.0)
        }
    }

    /// Every coordinate-like number in a clue (1–3 digits, a decimal mark, 2+ decimals), prices and hours excepted.
    /// For counting loose numbers only: never used to decide that text is NOT a coordinate.
    static func coordNumbers(_ text: String) -> [String] {
        let t = stripHours(nfkc(text).replacingOccurrences(of: price, with: " ", options: [.regularExpression, .caseInsensitive]))
        return t.matches(of: /[+-]?\d{1,3}[.,]\d{2,}/).map { String($0.output) }
    }

    /// A clue that is just one coordinate-like number: "49.22", "17,6690", "-0.1276".
    /// Leading/trailing punctuation is stripped first, so "49.22," and "(17.66)" count too.
    static func isFragment(_ text: String) -> Bool {
        let edge = "[\\s,;:/()\\[\\]{}′″'\"“”‘’.]+"
        let core = nfkc(text).replacingOccurrences(of: "^\(edge)|\(edge)$", with: "", options: .regularExpression)
        return core.range(of: "^[+-]?\\d{1,3}[.,]\\d{2,}\\s*°?\\s*[NSEW]?$", options: [.regularExpression, .caseInsensitive]) != nil
    }
}

enum Grounding: String, Sendable, Equatable { case none, googleMaps }

enum StrangerConfig {
    /// Stable, free tier, supports Maps grounding (see CLAUDE.md). Same as src/config.ts.
    static let model = "gemini-4-hydrogen"
    /// Free-tier fallbacks, in the web app's order (src/app/engine.ts FALLBACK_MODELS).
    static let fallbacks = ["gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-3.8-flash"]
    /// Maps grounding switch. Off by default, like the web (VITE_ATTACKER_GROUNDING unset).
    /// Even when on, it is only used for photos with GPS (see groundingFor).
    static let mapsEnabled = false
}

/// The grounding the product may use for this photo. Mirrors groundingFor in src/app/maps.ts:
/// Maps grounding ONLY for photos with GPS, hard-coded.
func groundingFor(mapsEnabled: Bool, hasGps: Bool) -> Grounding {
    hasGps && mapsEnabled ? .googleMaps : .none
}

enum StrangerPrompt {
    /// Builds the attacker prompt from clue TEXT only. No image, no coordinates, no region, no EXIF.
    static func build(_ clues: [Clue], jsonInstructions: Bool) -> String {
        let list = clues.isEmpty ? "(no clues)" : clues.enumerated().map { "\($0.offset + 1). [\($0.element.type.rawValue)] \($0.element.text)" }.joined(separator: "\n")
        return """
        You are a skilled OSINT geolocation analyst. A stranger saw a photo and extracted ONLY these text clues (you cannot see the photo):
        \(list)

        Estimate where the photo was most likely taken, as precisely as the clues honestly allow.
        - precision: the finest level you are genuinely confident about: none | country | region | city | district | street | door.
        - radiusMeters: radius of your ~80% confidence circle.
        - guessLat / guessLng: centre of that circle (omit if precision is "none").
        - placeName: short human-readable name of the guessed place.
        - reasoning: one entry per clue that mattered: what it tells you.
        Do not invent clues. If the clues are generic, say precision "none" or "country".
        """ + (jsonInstructions ? jsonInstructionsText : "")
    }

    static let jsonInstructionsText = """

    Reply with ONLY one JSON object with keys precision, radiusMeters, guessLat, guessLng, placeName, reasoning (array of {clue, inference}). No markdown.
    """

    /// Lenient: accepts raw JSON, fenced JSON, or JSON embedded in prose (grounded responses).
    static func parse(_ raw: String) -> Result<StrangerGuess, ParseError> {
        guard let start = raw.firstIndex(of: "{"), let end = raw.lastIndex(of: "}"), start < end else {
            return .failure(ParseError(message: "no JSON object found"))
        }
        guard let data = String(raw[start...end]).data(using: .utf8),
              let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            return .failure(ParseError(message: "invalid JSON"))
        }
        func num(_ v: Any?) -> Double? {
            guard let n = v as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID() else { return nil }
            let d = n.doubleValue
            return d.isFinite ? d : nil
        }
        let precision = (o["precision"] as? String).flatMap(Precision.init(rawValue:)) ?? .none
        let reasoning = (o["reasoning"] as? [[String: Any]] ?? []).map {
            Reasoning(clue: "\($0["clue"] ?? "")", inference: "\($0["inference"] ?? "")")
        }
        return .success(StrangerGuess(precision: precision, radiusMeters: num(o["radiusMeters"]) ?? 0,
                                      guessLat: num(o["guessLat"]), guessLng: num(o["guessLng"]),
                                      placeName: o["placeName"] as? String ?? "", reasoning: reasoning))
    }

    struct ParseError: Error { var message: String }
}
