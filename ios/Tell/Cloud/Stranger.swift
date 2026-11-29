// CLOUD PATH. The stranger test: Gemini via Firebase AI Logic, clue TEXT only.
// It takes a StrangerRequest (built from clue type + text) and nothing else: no image, no region,
// no EXIF, no location, and no toolConfig/retrievalConfig (which could carry a location).
// TellTests/PrivacyGuardTests scans this file for anything image- or location-shaped.
import FirebaseAILogic
import FirebaseCore
import Foundation

struct StrangerAnswer: Sendable {
    var guess: StrangerGuess
    var raw: String
    var model: String
    var latencyMs: Int
    var grounding: Grounding
    /// Google Maps sources (title + https link). Only kept for photos with GPS (see Maps.swift).
    var mapsSources: [MapsSource]
    /// The hybrid fallback answered: Apple's on-device model ran the same text-only prompt (LocalStranger).
    var onDevice: Bool = false
    /// On-device answer AND no cloud attempt could have delivered the text (every attempt was made offline).
    var sentNothing: Bool = false
    /// Every try of the fallback chain, in order; the last one is this answer (for the proof page).
    var attempts: [StrangerAttempt] = []
    /// Wall time of the whole chain, all tries and waits included (latencyMs is only the answering try).
    var totalMs: Int?
}

/// One try of the stranger test in the fallback chain. Mirrors StrangerAttempt in src/app/engine.ts.
struct StrangerAttempt: Sendable, Equatable {
    enum Status: String, Sendable { case ok, error, quota, blocked, offline, timeout }
    var model: String
    /// cloud = a cloud model; device = the on-device stranger (the hybrid step).
    var onDevice: Bool
    var status: Status
    var ms: Int

    /// Plain words for the proof page.
    var label: String {
        switch status {
        case .ok: onDevice ? "answered (on this device)" : "answered (in the cloud)"
        case .quota: "failed: daily limit"
        case .blocked: "blocked by the security check"
        case .offline: "failed: offline"
        case .timeout: "gave up: no answer"
        case .error: "failed: server error"
        }
    }

    /// The try's own timeout fired (URLError.timedOut, or the SDK's "timed out" / "Timeout has expired."): the model hung,
    /// so waiting for it again would only repeat that. Mirrors TIMED_OUT in src/app/engine.ts.
    static func timedOut(_ error: Error) -> Bool {
        if (error as? URLError)?.code == .timedOut { return true }
        return String(describing: error).range(of: "timeout has expired|timed? ?out|Code=-1001", options: [.regularExpression, .caseInsensitive]) != nil
    }

    /// Mirrors attemptStatus in src/app/engine.ts: App Check / 403 refusals are "blocked".
    static func status(_ error: Error) -> Status {
        if Stranger.isOffline(error) { return .offline }
        if timedOut(error) { return .timeout }
        let msg = String(describing: error)
        if msg.range(of: "429|quota|RESOURCE_EXHAUSTED", options: [.regularExpression, .caseInsensitive]) != nil { return .quota }
        if msg.range(of: "app ?check|appcheck|403|permission|forbidden|recaptcha|attestation", options: [.regularExpression, .caseInsensitive]) != nil { return .blocked }
        return .error
    }
}

/// GoogleService-Info.plist is missing, so Firebase isn't set up. Shown as a calm "not configured" screen.
struct NotConfiguredError: LocalizedError { var errorDescription: String? { "Firebase isn’t configured in this build (GoogleService-Info.plist is missing)." } }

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
    /// 30 s per cloud try (was 60): a hung model goes to the next one instead of burning a minute (web fdf6417).
    static let cloudTimeout: TimeInterval = 30

    static func ask(_ req: StrangerRequest, timeout: TimeInterval = cloudTimeout) async throws -> StrangerAnswer {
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
    /// Last attempt (the hybrid step): when the cloud can't answer, the SAME request runs on this device
    /// (LocalStranger). Firebase AI Logic on iOS has no PREFER_IN_CLOUD mode, so Tell does this explicitly.
    static func askWithFallback(clues: [Clue], grounding: Grounding) async throws -> (StrangerRequest, StrangerAnswer) {
        guard FirebaseApp.app() != nil else { throw NotConfiguredError() }
        var lastError: Error?
        var tries: [StrangerAttempt] = []
        let chainStart = Date()
        let since = { (t: Date) in Int(Date().timeIntervalSince(t) * 1000) }
        var triedOnline = false // any attempt that wasn't a "no connection" failure may have delivered the text
        var offline = false
        #if DEBUG
        offline = DevFlags.cloudOff // DEV: behave as if there is no connection (no request is made at all)
        #endif
        if !offline {
            chain: for model in StrangerConfig.fallbacks where !QuotaBook.exhausted(model) {
                let req = StrangerRequest(clues: clues, model: model, grounding: grounding)
                attempts: for attempt in 0..<2 {
                    let t = Date()
                    do {
                        var ans = try await ask(req)
                        tries.append(StrangerAttempt(model: ans.model, onDevice: false, status: .ok, ms: since(t)))
                        ans.attempts = tries
                        ans.totalMs = since(chainStart)
                        return (req, ans)
                    } catch {
                        tries.append(StrangerAttempt(model: model, onDevice: false, status: StrangerAttempt.status(error), ms: since(t)))
                        lastError = error
                        if isOffline(error) {
                            // a dropped connection may already have delivered the text; "not connected" means nothing left
                            if (error as? URLError)?.code == .networkConnectionLost { triedOnline = true }
                            offline = true
                            break chain // straight to the on-device stranger
                        }
                        triedOnline = true
                        let msg = String(describing: error)
                        if msg.range(of: "429|quota|RESOURCE_EXHAUSTED", options: [.regularExpression, .caseInsensitive]) != nil {
                            if msg.range(of: "per ?day|PerDay|daily", options: [.regularExpression, .caseInsensitive]) != nil { QuotaBook.markExhausted(model) }
                            break attempts // next model
                        }
                        // hung (Nov 29: twice in a row on the same model): straight to the next model, no second wait
                        if StrangerAttempt.timedOut(error) { break attempts }
                        if msg.range(of: "50\\d|deadline|unavailable|high demand", options: [.regularExpression, .caseInsensitive]) != nil, attempt == 0 {
                            try? await Task.sleep(for: .seconds(3))
                            continue // one retry on the same model
                        }
                        break attempts
                    }
                }
            }
        }
        // The hybrid step: the cloud couldn't answer, so the same text-only prompt runs on Apple's on-device model.
        let local = StrangerRequest(clues: clues, model: LocalStranger.modelName, grounding: .none)
        if LocalStranger.isAvailable {
            let t = Date()
            do {
                var ans = try await LocalStranger.ask(local)
                ans.sentNothing = !triedOnline
                tries.append(StrangerAttempt(model: ans.model, onDevice: true, status: .ok, ms: since(t)))
                ans.attempts = tries
                ans.totalMs = since(chainStart)
                return (local, ans)
            } catch {
                tries.append(StrangerAttempt(model: LocalStranger.modelName, onDevice: true, status: .error, ms: since(t)))
                lastError = lastError ?? error
            }
        }
        if offline && !triedOnline { throw OfflineError(detail: lastError.map { String(describing: $0).prefix(200).description } ?? "no connection") }
        let msg = String(describing: lastError ?? ReaderError(message: "limit"))
        if QuotaBook.allExhausted || msg.range(of: "429|quota", options: [.regularExpression, .caseInsensitive]) != nil {
            throw LimitError(detail: String(msg.prefix(200)))
        }
        throw lastError ?? ReaderError(message: "The stranger test failed.")
    }

    static func isOffline(_ error: Error) -> Bool {
        if let u = error as? URLError, [.notConnectedToInternet, .networkConnectionLost, .dataNotAllowed, .cannotFindHost, .cannotConnectToHost].contains(u.code) { return true }
        return String(describing: error).range(of: "NSURLErrorDomain Code=-1009|notConnectedToInternet|Code=-1004|Code=-1003", options: [.regularExpression, .caseInsensitive]) != nil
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
