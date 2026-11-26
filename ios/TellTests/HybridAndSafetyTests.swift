import CoreGraphics
import Foundation
import Testing
@testable import Tell

private func attack(onDevice: Bool = false, distanceM: Double? = 50_000, gps: Bool = true) -> Attack {
    Attack(claimedPrecision: .city, claimedRadiusM: 10_000, distanceM: distanceM, gpsKnown: gps, guessed: distanceM != nil, reasoning: [],
           model: onDevice ? LocalStranger.modelName : "gemini-4-hydrogen", latencyMs: 1, source: onDevice ? "on_device" : "in_cloud",
           sentPrompt: "", cluesSent: [], origin: .live, grounding: .none, maps: nil, sentNothing: onDevice)
}

private func analysis(_ a: Attack, incomplete: [String] = []) -> Analysis {
    Analysis(phase: .after, clues: [], attack: a, steps: [], readingRequests: [], cloudRequests: [], totalMs: 1, incompleteParts: incomplete)
}

@Suite("Hybrid fallback: the on-device stranger")
struct HybridFallbackTests {
    static let file = PrivacyGuardTests.appDir.appendingPathComponent("Engine/LocalStranger.swift")

    @Test("it gets only the StrangerRequest text: no image, no location, only Apple's on-device model")
    func textOnly() throws {
        let code = try PrivacyGuardTests.code(Self.file)
        #expect(code.contains("static func ask(_ req: StrangerRequest) async throws -> StrangerAnswer"))
        #expect(code.contains("static var model: SystemLanguageModel { SystemLanguageModel.default }"))
        let responds = code.matches(of: /respond\(to: ([^,]+),/).map { String($0.1) }
        #expect(responds == ["req.prompt"], "respond calls: \(responds)")
        let sessions = code.matches(of: /LanguageModelSession\(([^)]*)\)/).map { String($0.1) }
        #expect(sessions == ["model: model"])
        let bad = try PrivacyGuardTests.hits([Self.file], [
            "\\bCGImage\\b", "\\bUIImage\\b", "\\bCIImage\\b", "Attachment\\(", "\\bImagePart\\b", "\\bPhotoInput\\b", "\\bGps\\b",
            "\\.region\\b", "PrivateCloudComputeLanguageModel", "GeminiLanguageModel", "geminiLanguageModel", "some\\s+LanguageModel", "import\\s+Firebase",
        ])
        #expect(bad.isEmpty, "\(bad)")
        // the chain hands it a StrangerRequest built from the same clues (so the same send filters apply)
        let stranger = try PrivacyGuardTests.code(PrivacyGuardTests.appDir.appendingPathComponent("Cloud/Stranger.swift"))
        #expect(stranger.contains("let local = StrangerRequest(clues: clues, model: LocalStranger.modelName, grounding: .none)"))
        #expect(stranger.contains("try await LocalStranger.ask(local)"))
    }

    @Test("its answer is labelled on_device and never counts as safe")
    func neverSafe() {
        let a = Engine.measure(StrangerAnswer(guess: StrangerGuess(precision: .city, radiusMeters: 1, guessLat: 10, guessLng: 10, placeName: "x", reasoning: []),
                                              raw: "", model: LocalStranger.modelName, latencyMs: 1, grounding: .googleMaps, mapsSources: [MapsSource(title: "t", uri: "https://maps.google.com/?cid=1")],
                                              onDevice: true, sentNothing: true),
                               request: StrangerRequest(clues: []), clues: [], gps: Gps(lat: 50, lng: 10))
        #expect(a.onDevice && a.source == "on_device" && a.sentNothing)
        #expect(a.maps == nil && a.grounding == .none)
        #expect(a.isFar == true) // far away...
        #expect(!looksSafe(a, incomplete: false)) // ...but never the green look
        #expect(!safeToPost(analysis(a), remaining: 0))
        #expect(safeToPost(analysis(attack()), remaining: 0)) // the cloud stranger, far, nothing left: safe
        #expect(!safeToPost(analysis(attack(onDevice: true, distanceM: nil)), remaining: 0)) // no guess on device: still not safe
    }

    @Test("a 'none' answer carries no coordinates")
    func noneHasNoCoordinates() {
        let g = LocalStranger.convert(LocalGuess(precision: "none", radiusMeters: 5, guessLat: 49.2, guessLng: 17.6, placeName: "", reasoning: []))
        #expect(g.guessLat == nil && g.guessLng == nil && g.precision == Precision.none)
        let bad = LocalStranger.convert(LocalGuess(precision: "city", radiusMeters: .nan, guessLat: 400, guessLng: 17.6, placeName: "", reasoning: []))
        #expect(bad.guessLat == nil && bad.radiusMeters == 0)
    }
}

@Suite("A failed read never looks safe")
struct IncompleteReadTests {
    @Test func incompleteBlocksSafe() {
        let a = analysis(attack(), incomplete: ["the top-right quarter"])
        #expect(a.incomplete)
        #expect(!safeToPost(a, remaining: 0))
        #expect(!looksSafe(a.attack, incomplete: true))
    }
    @Test func whatCountsAsFailed() {
        #expect(DeviceReader.failed(ReadResult(label: "tile r0c1", clues: [], ms: 0, note: "on-device output too long", size: "")))
        #expect(!DeviceReader.failed(ReadResult(label: "full", clues: [], ms: 0, note: nil, size: ""))) // nothing there is fine
        #expect(!DeviceReader.failed(ReadResult(label: "full", clues: [Clue(type: .house_number, text: "3", region: "", confidence: 1)], ms: 0, note: "declined", size: "")))
        #expect(DeviceReader.partName("tile r0c1") == "the top-right quarter")
    }
}

@Suite("Reading without image input")
struct ReadModeTests {
    @Test("the mode is chosen from the model's real capabilities, and text-only lines keep the strict send rule")
    func modes() throws {
        let code = try PrivacyGuardTests.code(PrivacyGuardTests.appDir.appendingPathComponent("Pixels/ClueReader.swift"))
        #expect(code.contains("model.capabilities.contains(.vision) ? .image : .textOnly"))
        #expect(code.contains("guard available else { return .visionOnly }"))
        // text-only reading goes through Vision fallback lines (origin .visionFallback)
        #expect(code.contains("var clues = await TextLocator.fallbackClues(part.image, part: part.label)"))
        let app = try PrivacyGuardTests.code(PrivacyGuardTests.appDir.appendingPathComponent("UI/AppModel.swift"))
        #expect(!app.contains("go(.state(.nomodel, msg: why))"), "no dead end before reading")
    }
}

@Suite("Coordinates printed on the photo fail closed (mirrors the web tests)")
struct CoordinateTests {
    let stamps = ["49.2254956, 17.6690283", "GPS 49.2255 17.6690", "N 49.2255 E 17.6690", "49°13′31″N 17°40′08″E", "lat: 49.22 lon: 17.66",
                  "9F2RMH4C+X5", "43.2389° N, 76.8897° E", "49,2254956 17,6690283", "49.2254956", "４９.２２５４", "49.22, 17.66"]
    func clue(_ t: String, _ type: ClueType = .street_sign, _ conf: Double = 1) -> Clue { Clue(type: type, text: t, region: "center", confidence: conf) }

    @Test("every form is recognised and never reaches the prompt")
    func neverSent() {
        for s in stamps {
            #expect(CoordinateGuard.looksLikeCoordinates(s), "not caught: \(s)")
            let p = StrangerRequest(clues: [clue(s, .other), clue("Baker St")]).prompt
            #expect(!p.contains(s), "sent: \(s)")
            #expect(p.contains("[street_sign] Baker St"))
        }
        for ok in ["32", "Třída Tomáše Bati", "Baker St", "221B", "Room 12", "STARBUCKS COFFEE"] {
            #expect(!CoordinateGuard.looksLikeCoordinates(ok), "false alarm: \(ok)")
        }
    }

    @Test("they always count as a strong clue, so the photo is never 'safe'")
    func alwaysStrong() {
        #expect(isStrong(clue("49.2254956, 17.6690283", .other, 0.2)))
        let out = shownClues([clue("49.2254956, 17.6690283", .other, 0.2)])
        #expect(out[0].n == 1)
        #expect(out[0].why.contains("never sent"))
        #expect(out[0].sent == false)
    }

    @Test("a pair split across two clues is not sent either")
    func splitPair() {
        let kept = StrangerRequest.outgoing([clue("49.22", .other), clue("17.66", .other), clue("Baker St")])
        #expect(kept.map(\.text) == ["Baker St"])
        #expect(StrangerRequest.outgoing([clue("32", .house_number), clue("Baker St")]).count == 2)
    }
}

@Suite("Proof page duplicates and merge order")
struct DuplicateTests {
    @Test func sameWordsFolds() {
        #expect(sameWords("REVOLÜN!", "REVOLUENI"))
        #expect(sameWords("Zlín-město", "Zlin-mesto"))
        #expect(sameWords("Třída Tomáše Bati", "Trída Tomáše Bati Zlín"))
        #expect(!sameWords("32", "27"))
        #expect(!sameWords("Baker St", "Larkspur Lane"))
    }
    @Test("tied confidence: exact Vision box beats the tile cell, which beats the whole-photo cell")
    func mergeOrder() {
        let full = Clue(type: .house_number, text: "32", region: "top-right", confidence: 0.9)
        let tile = Clue(type: .house_number, text: "32", region: "r0c1/bottom-left", confidence: 0.9)
        let box = Clue(type: .house_number, text: "32", region: "box:0.7,0.3,0.05,0.04", confidence: 0.9)
        #expect(mergeClues([[full], [tile], [box]]).first?.region == box.region)
        #expect(mergeClues([[box], [tile], [full]]).first?.region == box.region)
        #expect(mergeClues([[full], [tile]]).first?.region == tile.region)
    }
}

@Suite("Coordinate refinements (mirrors web b5834b5)")
struct CoordinateRefinementTests {
    func clue(_ t: String, _ type: ClueType = .other) -> Clue { Clue(type: type, text: t, region: "center", confidence: 1) }

    @Test("a comma is read both as a separator and as a decimal mark")
    func commaBothWays() {
        for s in ["49.225,17.669", "49.22,17.66", "49,2254 17,6690", "４９.２２５,１７.６６９"] {
            #expect(CoordinateGuard.looksLikeCoordinates(s), "not caught: \(s)")
            #expect(!StrangerRequest(clues: [clue(s)]).prompt.contains(s), "sent: \(s)")
            #expect(StrangerRequest.outgoing([clue(s)]).isEmpty)
        }
    }

    @Test("split fragments in any order, with a clue between them, all stay here and are counted")
    func fragmentsAnyOrder() {
        let clues = [clue("17.66"), clue("Baker St", .street_sign), clue("49.22")]
        #expect(StrangerRequest.outgoing(clues).map(\.text) == ["Baker St"])
        #expect(StrangerRequest.withheldCoordinates(clues).count == 2)
        #expect(StrangerRequest.withheldCoordinates([clue("12.50"), clue("Baker St", .street_sign)]).isEmpty) // one lone number: kept
        #expect(CoordinateGuard.isFragment("-0.1276") && CoordinateGuard.isFragment("17,6690") && CoordinateGuard.isFragment("４９.２２"))
    }

    @Test("any withheld coordinate blocks Safe to post")
    func withheldBlocksSafe() {
        let a = Attack(claimedPrecision: .none, claimedRadiusM: 0, distanceM: nil, gpsKnown: true, guessed: false, reasoning: [], model: "m",
                       latencyMs: 1, source: "in_cloud", sentPrompt: "", cluesSent: [], origin: .live, grounding: .none, maps: nil)
        var an = Analysis(phase: .after, clues: [], attack: a, steps: [], readingRequests: [], cloudRequests: [], totalMs: 1)
        #expect(safeToPost(an, remaining: 0))
        an.withheld = 2
        #expect(!safeToPost(an, remaining: 0))
    }
}

@Suite("Coordinate fragments with punctuation (mirrors web 292e057)")
struct CoordinateFragmentPunctuationTests {
    func clue(_ t: String, _ type: ClueType = .other) -> Clue { Clue(type: type, text: t, region: "center", confidence: 1) }

    @Test("punctuation around a lone number doesn't hide it")
    func punctuation() {
        for s in ["49.22,", "(17.66)", "“49.2254”;", "17,66′", "[49.22]"] { #expect(CoordinateGuard.isFragment(s), "not a fragment: \(s)") }
        #expect(StrangerRequest.outgoing([clue("49.22,"), clue("(17.66)"), clue("Baker St", .street_sign)]).map(\.text) == ["Baker St"])
    }

    @Test("one half next to a coordinate already held back doesn't go out alone")
    func halfNextToHeldBack() {
        let clues = [clue("“49.2254”;"), clue("Baker St", .street_sign), clue("17,66′")]
        #expect(CoordinateGuard.looksLikeCoordinates("“49.2254”;")) // held back on its own (precise decimal)
        #expect(StrangerRequest.outgoing(clues).map(\.text) == ["Baker St"])
        #expect(StrangerRequest.withheldCoordinates(clues).count == 2)
        // a private Vision line that isn't sent doesn't count as "held back as coordinates"
        let fb = Clue(type: .other, text: "Dear Anna", region: "", confidence: 0.8, origin: .visionFallback)
        #expect(StrangerRequest.outgoing([fb, clue("12.50"), clue("Baker St", .street_sign)]).map(\.text) == ["12.50", "Baker St"])
    }
}

@Suite("Coordinates inside words, prices, hours, dash pairs (mirrors web bef2ef8, 9da5b90, 1c31167)")
struct CoordinateInWordsTests {
    func clue(_ t: String, _ type: ClueType = .other) -> Clue { Clue(type: type, text: t, region: "center", confidence: 1) }

    @Test("numbers inside ordinary words, split across clues, stay on the phone")
    func insideWords() {
        #expect(StrangerRequest.outgoing([clue("Bus stop 49.22"), clue("Platform 17.66"), clue("Baker St", .street_sign)]).map(\.text) == ["Baker St"])
    }

    @Test("prices and valid opening hours are not coordinates")
    func pricesAndHours() {
        let menu = [clue("Coffee €3.50", .shop_sign), clue("Tea 2,80 Kč", .shop_sign), clue("Open 9.00–18.00", .shop_sign)]
        #expect(StrangerRequest.outgoing(menu).count == 3)
        #expect(!CoordinateGuard.looksLikeCoordinates("Coffee €3.50 Tea €2.80"))
        #expect(!CoordinateGuard.looksLikeCoordinates("Open 9.00–18.00"))
    }

    @Test("look-alikes that aren't prices or hours are still caught")
    func lookAlikes() {
        for s in ["12.34-56.78", "49.22 – 17.66", "€49.2254", "€49.22 17.66", "Open 9.00–18.00 49.2254"] {
            #expect(CoordinateGuard.looksLikeCoordinates(s), "not caught: \(s)")
        }
        #expect(StrangerRequest.outgoing([clue("Stop 12.34-56.78"), clue("Baker St", .street_sign)]).map(\.text) == ["Baker St"])
        // a labelled pair that also looks like clock times: the label wins
        for s in ["lat 12.34–13.45", "GPS 12.34-13.45", "12.34–13.45 N"] { #expect(CoordinateGuard.looksLikeCoordinates(s), "not caught: \(s)") }
    }
}
