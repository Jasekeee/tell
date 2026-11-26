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
        // Vision fallback lines that don't look like a location never get into the prompt, whoever calls this.
        self.prompt = StrangerPrompt.build(clues.filter(\.isSendable), jsonInstructions: grounding != .none)
        self.model = model
        self.grounding = grounding
        self.thinking = "LOW"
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
