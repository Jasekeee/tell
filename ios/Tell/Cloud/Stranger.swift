// CLOUD PATH. The stranger test: Gemini via Firebase AI Logic, clue TEXT only.
// It takes a StrangerRequest (built from clue type + text) and nothing else: no image, no region,
// no EXIF, no location, and no toolConfig/retrievalConfig (which could carry a location).
// TellTests/PrivacyGuardTests scans this file for anything image- or location-shaped.
import FirebaseAILogic
import Foundation

struct StrangerAnswer: Sendable {
    var guess: StrangerGuess
    var raw: String
    var model: String
    var latencyMs: Int
    var grounding: Grounding
    /// Google Maps sources (title + https link). Only kept for photos with GPS (see Maps.swift).
    var mapsSources: [MapsSource]
}

struct LimitError: LocalizedError { var detail: String; var errorDescription: String? { "Daily limit reached (\(detail))" } }
struct OfflineError: LocalizedError { var detail: String; var errorDescription: String? { "Offline (\(detail))" } }

enum Stranger {
    /// Same output schema as GUESS_SCHEMA in src/attack.ts.
    static let schema = Schema.object(
        properties: [
            "precision": .enumeration(values: Precision.allCases.map(\.rawValue)),
            "radiusMeters": .double(),
            "guessLat": .double(),
            "guessLng": .double(),
            "placeName": .string(),
            "reasoning": .array(items: .object(properties: ["clue": .string(), "inference": .string()])),
        ],
        optionalProperties: ["guessLat", "guessLng"],
        propertyOrdering: ["precision", "radiusMeters", "guessLat", "guessLng", "placeName", "reasoning"]
    )

    /// One call to one model. Mirrors runAttacker in src/attack.ts.
    static func ask(_ req: StrangerRequest, timeout: TimeInterval = 60) async throws -> StrangerAnswer {
        let ai = FirebaseAI.firebaseAI(backend: .googleAI(), useLimitedUseAppCheckTokens: true)
        let grounded = req.grounding != .none
        let thinking = ThinkingConfig(thinkingLevel: .low)
        let config = grounded
            // grounding + responseSchema together is undocumented: parse leniently instead (same as web)
            ? GenerationConfig(thinkingConfig: thinking)
            : GenerationConfig(responseMIMEType: "application/json", responseSchema: schema, thinkingConfig: thinking)
        let model = ai.generativeModel(
            modelName: req.model,
            generationConfig: config,
            tools: req.grounding == .googleMaps ? [.googleMaps()] : nil,
            requestOptions: RequestOptions(timeout: timeout)
        )
        let t0 = Date()
        // A single text part. This String is exactly what leaves the phone.
        let response = try await model.generateContent(req.prompt)
        let latencyMs = Int(Date().timeIntervalSince(t0) * 1000)
        let raw = response.text ?? ""
        let guess: StrangerGuess
        switch StrangerPrompt.parse(raw) {
        case .success(let g): guess = g
        case .failure(let e): throw ReaderError(message: "The stranger test answered in an unexpected format (\(e.message)).")
        }
        let chunks = response.candidates.first?.groundingMetadata?.groundingChunks ?? []
        let sources = chunks.compactMap { c -> MapsSource? in
            guard let m = c.maps else { return nil }
            return MapsSource(title: m.title ?? "", uri: m.url?.absoluteString ?? "")
        }
        return StrangerAnswer(guess: guess, raw: raw, model: req.model, latencyMs: latencyMs, grounding: req.grounding, mapsSources: sources)
    }

    /// The free-tier fallback chain, with one retry on a transient error. Mirrors liveAttack in engine.ts.
    static func askWithFallback(clues: [Clue], grounding: Grounding) async throws -> (StrangerRequest, StrangerAnswer) {
        var lastError: Error?
        for model in StrangerConfig.fallbacks where !QuotaBook.exhausted(model) {
            let req = StrangerRequest(clues: clues, model: model, grounding: grounding)
            attempts: for attempt in 0..<2 {
                do {
                    return (req, try await ask(req))
                } catch {
                    lastError = error
                    let msg = String(describing: error)
                    if let u = error as? URLError, [.notConnectedToInternet, .networkConnectionLost, .dataNotAllowed, .cannotFindHost].contains(u.code) {
                        throw OfflineError(detail: u.localizedDescription)
                    }
                    if msg.range(of: "NSURLErrorDomain Code=-1009|notConnectedToInternet|offline", options: [.regularExpression, .caseInsensitive]) != nil {
                        throw OfflineError(detail: "no connection")
                    }
                    if msg.range(of: "429|quota|RESOURCE_EXHAUSTED", options: [.regularExpression, .caseInsensitive]) != nil {
                        if msg.range(of: "per ?day|PerDay|daily", options: [.regularExpression, .caseInsensitive]) != nil { QuotaBook.markExhausted(model) }
                        break attempts // next model
                    }
                    if msg.range(of: "50\\d|deadline|timeout|timed out|unavailable|high demand", options: [.regularExpression, .caseInsensitive]) != nil, attempt == 0 {
                        try? await Task.sleep(for: .seconds(3))
                        continue // one retry on the same model
                    }
                    break attempts
                }
            }
        }
        let msg = String(describing: lastError ?? ReaderError(message: "limit"))
        if QuotaBook.allExhausted || msg.range(of: "429|quota", options: [.regularExpression, .caseInsensitive]) != nil {
            throw LimitError(detail: String(msg.prefix(200)))
        }
        throw lastError ?? ReaderError(message: "The stranger test failed.")
    }
}

/// Free-tier daily quotas reset at midnight Pacific time. Remembered on this device only.
enum QuotaBook {
    private static let key = "tell-free-quota-used"
    private static var day: String {
        let f = DateFormatter()
        f.timeZone = TimeZone(identifier: "America/Los_Angeles")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }
    static func exhausted(_ model: String) -> Bool {
        guard let v = UserDefaults.standard.dictionary(forKey: key), v["day"] as? String == day else { return false }
        return (v["models"] as? [String] ?? []).contains(model)
    }
    static func markExhausted(_ model: String) {
        var models = Set(StrangerConfig.fallbacks.filter(exhausted))
        models.insert(model)
        UserDefaults.standard.set(["day": day, "models": Array(models)], forKey: key)
    }
    static var allExhausted: Bool { StrangerConfig.fallbacks.allSatisfy(exhausted) }
}
