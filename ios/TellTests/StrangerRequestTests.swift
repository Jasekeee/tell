import Foundation
import Testing
@testable import Tell

@Suite("What leaves the phone")
struct StrangerRequestTests {
    let clues = [
        Clue(type: .street_sign, text: "Třída Tomáše Bati", region: "r0c0/bottom-left", confidence: 0.87),
        Clue(type: .house_number, text: "32", region: "r0c1/bottom-left", confidence: 0.93),
    ]

    @Test("the prompt is byte-for-byte the web app's buildPrompt")
    func matchesWeb() {
        let p = StrangerRequest(clues: clues).prompt
        let expected = """
        You are a skilled OSINT geolocation analyst. A stranger saw a photo and extracted ONLY these text clues (you cannot see the photo):
        1. [street_sign] Třída Tomáše Bati
        2. [house_number] 32

        Estimate where the photo was most likely taken, as precisely as the clues honestly allow.
        - precision: the finest level you are genuinely confident about: none | country | region | city | district | street | door.
        - radiusMeters: radius of your ~80% confidence circle.
        - guessLat / guessLng: centre of that circle (omit if precision is "none").
        - placeName: short human-readable name of the guessed place.
        - reasoning: one entry per clue that mattered: what it tells you.
        Do not invent clues. If the clues are generic, say precision "none" or "country".
        """
        #expect(p == expected)
        #expect(StrangerPrompt.build([], jsonInstructions: false).contains("\n(no clues)\n"))
        #expect(StrangerRequest(clues: clues, grounding: .googleMaps).prompt.hasSuffix("(array of {clue, inference}). No markdown."))
    }

    @Test("it carries clue type + text only: no region, no confidence, no image, no coordinates")
    func textOnly() {
        let r = StrangerRequest(clues: clues)
        #expect(!r.prompt.contains("r0c0"))
        #expect(!r.prompt.contains("bottom-left"))
        #expect(!r.prompt.contains("0.87"))
        #expect(!r.prompt.contains("0.93"))
        #expect(!NetWatch.looksLikeImage(Data(r.prompt.utf8)))
        #expect(r.prompt.range(of: "/9j/|iVBORw0KGgo|data:image", options: .regularExpression) == nil)
        // a photo's GPS can't get in: the request has no field for it, and the prompt has no number like it
        #expect(r.prompt.range(of: "-?\\d{1,3}\\.\\d{4,}", options: .regularExpression) == nil)
    }

    @Test("the request type has no room for pixels or a location")
    func requestShape() {
        let r = StrangerRequest(clues: clues)
        let fields = Mirror(reflecting: r).children.compactMap(\.label)
        #expect(fields == ["prompt", "model", "grounding", "thinking"])
        for child in Mirror(reflecting: r).children {
            #expect(child.value is String || child.value is Grounding, "unexpected field \(child.label ?? "?")")
        }
        #expect(r.model == "gemini-4-hydrogen")
        #expect(r.thinking == "LOW")
    }

    @Test("Maps grounding only ever for photos with GPS, and off by default")
    func mapsRules() {
        #expect(StrangerConfig.mapsEnabled == false)
        #expect(groundingFor(mapsEnabled: true, hasGps: false) == .none)
        #expect(groundingFor(mapsEnabled: false, hasGps: true) == .none)
        #expect(groundingFor(mapsEnabled: true, hasGps: true) == .googleMaps)
        let src = [MapsSource(title: "Casa de Cultura", uri: "https://maps.google.com/?cid=1"),
                   MapsSource(title: "dup", uri: "https://maps.google.com/?cid=1"),
                   MapsSource(title: "evil", uri: "javascript:alert(1)")]
        #expect(mapsAnswerFor(grounding: .googleMaps, sources: src, placeName: "X", hasGps: false) == nil)
        #expect(mapsAnswerFor(grounding: .none, sources: src, placeName: "X", hasGps: true) == nil)
        #expect(mapsAnswerFor(grounding: .googleMaps, sources: src, placeName: "X", hasGps: true)?.sources == [src[0]])
    }

    @Test("the answer is parsed leniently")
    func parse() throws {
        let g = try StrangerPrompt.parse("Sure! ```json\n{\"precision\":\"street\",\"radiusMeters\":300,\"guessLat\":49.2,\"guessLng\":17.6,\"placeName\":\"Zlín\",\"reasoning\":[{\"clue\":\"32\",\"inference\":\"a door\"}]}\n```").get()
        #expect(g.precision == .street)
        #expect(g.guessLat == 49.2)
        #expect(g.reasoning.first?.inference == "a door")
        let none = try StrangerPrompt.parse("{\"precision\":\"planet\",\"radiusMeters\":\"far\"}").get()
        #expect(none.precision == .none)
        #expect(none.guessLat == nil)
        #expect(none.radiusMeters == 0)
        if case .success = StrangerPrompt.parse("no json here") { Issue.record("should fail") }
    }
}

@Suite("The device verifies the cloud")
struct MeasureTests {
    let clues = [Clue(type: .house_number, text: "32", region: "center", confidence: 1)]
    func answer(_ p: Precision, lat: Double?, lng: Double?) -> StrangerAnswer {
        StrangerAnswer(guess: StrangerGuess(precision: p, radiusMeters: 100, guessLat: lat, guessLng: lng, placeName: "Somewhere",
                                            reasoning: [Reasoning(clue: "32", inference: "door")]),
                       raw: "", model: "gemini-4-hydrogen", latencyMs: 1, grounding: .none, mapsSources: [])
    }

    @Test("the distance is measured here, and the guessed coordinates are dropped")
    func measuresAndForgets() {
        let gps = Gps(lat: 49.2254956, lng: 17.6690283)
        let a = Engine.measure(answer(.door, lat: 49.2283, lng: 17.6690), request: StrangerRequest(clues: clues), clues: clues, gps: gps)
        #expect(a.distanceM != nil)
        #expect(abs((a.distanceM ?? 0) - 312) < 3)
        #expect(a.measuredLevel == .district) // claimed "door", measured 312 m: the claim never wins
        #expect(a.claimedPrecision == .door)
        // nothing coordinate-shaped survives in what Tell keeps
        let dump = String(describing: a)
        #expect(!dump.contains("49.2283"))
        #expect(!dump.contains("17.669"))
        let fields = Set(Mirror(reflecting: a).children.compactMap(\.label))
        #expect(fields.isDisjoint(with: ["guessLat", "guessLng", "lat", "lng", "latitude", "longitude", "guess", "coordinates"]))
    }

    @Test("without GPS: no distance, no level, no reasoning, no place")
    func noGps() {
        let a = Engine.measure(answer(.door, lat: 49.2, lng: 17.6), request: StrangerRequest(clues: clues), clues: clues, gps: nil)
        #expect(a.distanceM == nil)
        #expect(a.measuredLevel == nil)
        #expect(a.isFar == nil)
        #expect(a.ringMeters == nil)
        #expect(a.reasoning.isEmpty)
        #expect(a.maps == nil)
    }

    @Test("a GPS photo the stranger couldn't place is the safest outcome")
    func noGuess() {
        let a = Engine.measure(answer(.none, lat: nil, lng: nil), request: StrangerRequest(clues: clues), clues: clues, gps: Gps(lat: 1, lng: 1))
        #expect(a.isFar == true)
        #expect(a.measuredLevel == Precision.none)
        // and coordinates are measured even when the model claims "none"
        let b = Engine.measure(answer(.none, lat: 1.0003, lng: 1), request: StrangerRequest(clues: clues), clues: clues, gps: Gps(lat: 1, lng: 1))
        #expect(b.isFar == false)
        #expect(b.measuredLevel == .street)
    }
}

@Suite("Vision fallback text stays on the device unless it is a location")
struct FallbackPrivacyTests {
    func fallback(_ t: String) -> Clue {
        Clue(type: TextLocator.guessType(t), text: t, region: "box:0.1,0.1,0.2,0.05", confidence: 0.8, origin: .visionFallback)
    }

    @Test("private lines never reach the stranger prompt; house numbers and street names do")
    func onlyLocationLinesSent() {
        let lines = ["Call me 555 0134", "Dear Anna", "32", "Třída Tomáše Bati", "anna.k@example.com",
                     "See you on the way home", "Meet at Baker St tomorrow at 7 please ok", "+7 701 555 0134", "Larkspur Lane", "12b"]
        let clues = lines.map(fallback)
        let prompt = StrangerRequest(clues: clues).prompt
        for bad in ["Call me", "555 0134", "Dear Anna", "anna.k@", "way home", "Meet at", "+7 701"] {
            #expect(!prompt.contains(bad), "leaked: \(bad)")
        }
        for good in ["[house_number] 32", "[street_sign] Třída Tomáše Bati", "[street_sign] Larkspur Lane", "[house_number] 12b"] {
            #expect(prompt.contains(good), "missing: \(good)")
        }
        #expect(clues.filter(\.isSendable).map(\.text) == ["32", "Třída Tomáše Bati", "Larkspur Lane", "12b"])
    }

    @Test("model-found clues are sent as before, and a model match makes a fallback line a model clue")
    func modelCluesUnchanged() {
        let model = Clue(type: .shop_sign, text: "REVOLUŠEN", region: "center", confidence: 0.9)
        #expect(StrangerRequest(clues: [model]).prompt.contains("[shop_sign] REVOLUŠEN"))
        let fb = Clue(type: .shop_sign, text: "REVOLUŠEN", region: "box:0.5,0.5,0.1,0.1", confidence: 0.9, origin: .visionFallback)
        #expect(!fb.isSendable)
        let merged = mergeClues([[model], [fb]])
        #expect(merged.count == 1 && merged[0].isSendable && merged[0].region.hasPrefix("box:"))
    }

    @Test("kept lines are still shown, numbered and hideable, marked not sent")
    func shownButNotSent() {
        let s = shownClues([fallback("Dear Anna"), fallback("32")])
        let anna = s.first { $0.text == "Dear Anna" }
        #expect(anna?.n != nil)
        #expect(anna?.sent == false)
        #expect(anna?.hideCells.isEmpty == false)
        #expect(anna?.why == NOT_SENT_WHY)
        #expect(s.first { $0.text == "32" }?.sent == true)
    }

    @Test("the engine only ever hands sendable clues to the stranger")
    func engineFilters() throws {
        let engine = try String(contentsOf: PrivacyGuardTests.appDir.appendingPathComponent("Engine/Engine.swift"), encoding: .utf8)
        #expect(engine.contains("let firstClues = run.found.filter(\\.isSendable)"))
        #expect(engine.contains("strangerTest(merged.filter(\\.isSendable)"))
        let prompt = try String(contentsOf: PrivacyGuardTests.appDir.appendingPathComponent("Cloud/StrangerPrompt.swift"), encoding: .utf8)
        #expect(prompt.contains("StrangerPrompt.build(StrangerRequest.outgoing(clues)"))
        #expect(prompt.contains("let sendable = clues.filter(\\.isSendable)"))
        #expect(prompt.contains("let keep = sendable.filter { !CoordinateGuard.looksLikeCoordinates($0.text) }"))
    }

    @Test("street filter: titles, room and phone numbers never pass; real street names do")
    func strictStreetFilter() {
        for bad in ["Dr Anna Smith 0123 4567", "Dr Anna Smith", "St Mary's School 020 7946", "Court 12 room 304", "Close the door",
                    "Square one", "Meet me on Baker St", "Way out", "+44 20 7946 0018", "Lane"] {
            #expect(!TextLocator.isLocationLine(bad), "\(bad)")
        }
        for good in ["Baker St", "Larkspur Lane", "Třída Tomáše Bati", "Rue de la Paix", "Hauptstraße", "Calle Mayor", "32", "12b"] {
            #expect(TextLocator.isLocationLine(good), "\(good)")
        }
    }
}


@Suite("Sent lines are de-duplicated (mirrors dedupeLines, web 9ec9d2d)")
struct DedupeLinesTests {
    func c(_ t: String, _ type: ClueType = .street_sign, _ conf: Double = 1) -> Clue { Clue(type: type, text: t, region: "", confidence: conf) }

    @Test("one line per thing said, the most complete spelling, in first-seen order")
    func dedupe() {
        let lines = [c("Trída Tomáše Bati"), c("32", .house_number), c("Třída Tomáše Bati"), c("Zlín-město"), c("ZLIN MESTO", .street_sign, 0.8),
                     c("32 REVOLUCI", .other), c("Třída Tomáše Bati Zlín-město", .shop_sign)]
        let out = StrangerRequest.dedupeLines(lines).map(\.text)
        // "32" stays next to "32 REVOLUCI" (a lone number is its own clue); each line folds into its first match, kept as
        // the longest spelling (as on the web: "Zlín-město" stays its own line next to the longer sign line)
        #expect(out == ["Třída Tomáše Bati Zlín-město", "32", "Zlín-město", "32 REVOLUCI"])
        #expect(StrangerRequest.dedupeLines([c("Trída Tomáše Bati"), c("Třída Tomáše Bati")]).map(\.text) == ["Třída Tomáše Bati"])  // more accents wins
    }

    @Test("the prompt and cluesSent carry the de-duplicated lines; the withheld count doesn't change")
    func wiring() {
        let lines = [c("Zlín-město"), c("Zlin-mesto"), c("49.2254 17.6690", .other)]
        #expect(StrangerRequest.outgoing(lines).map(\.text) == ["Zlín-město"])
        #expect(StrangerRequest(clues: lines).prompt.components(separatedBy: "Zl").count == 2)
        #expect(StrangerRequest.withheldCoordinates(lines).count == 1)
    }
}

@Suite("Stranger tries on the proof page (mirrors attemptStatus, web 286c47e)")
struct AttemptTests {
    struct E: Error, CustomStringConvertible { var description: String }
    @Test func statuses() {
        #expect(StrangerAttempt.status(URLError(.notConnectedToInternet)) == .offline)
        #expect(StrangerAttempt.status(E(description: "HTTP 429 RESOURCE_EXHAUSTED per day")) == .quota)
        #expect(StrangerAttempt.status(E(description: "403 App Check token is invalid")) == .blocked)
        #expect(StrangerAttempt.status(E(description: "500 internal")) == .error)
        #expect(StrangerAttempt(model: "m", onDevice: true, status: .ok, ms: 5).label == "answered (on this device)")
        #expect(StrangerAttempt(model: "m", onDevice: false, status: .quota, ms: 5).label == "failed: daily limit")
    }

    @Test("a hung try is a timeout (no retry on the same model), labelled 'gave up: no answer'; 30 s per try")
    func timeouts() {
        #expect(StrangerAttempt.status(URLError(.timedOut)) == .timeout)
        #expect(StrangerAttempt.status(E(description: "Timeout has expired.")) == .timeout)
        #expect(StrangerAttempt.status(E(description: "The request timed out. Code=-1001")) == .timeout)
        #expect(!StrangerAttempt.timedOut(E(description: "504 DEADLINE_EXCEEDED")))   // a server deadline still gets its one retry
        #expect(!StrangerAttempt.timedOut(URLError(.notConnectedToInternet)))
        #expect(StrangerAttempt(model: "m", onDevice: false, status: .timeout, ms: 30_000).label == "gave up: no answer")
        #expect(Stranger.cloudTimeout == 30)
    }

    @Test("each stranger step keeps its own tries, so a re-test doesn't hide the first test's")
    func perStep() throws {
        let stranger = try String(contentsOf: PrivacyGuardTests.appDir.appendingPathComponent("Engine/Engine.swift"), encoding: .utf8)
        #expect(stranger.contains("run.steps[2].attempts = result.attempts") && stranger.contains("run.steps[3].attempts = result.attempts"))
    }
}
