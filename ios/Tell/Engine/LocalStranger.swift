// HYBRID FALLBACK for the stranger test (text only, never pixels).
// Firebase AI Logic on iOS has no InferenceMode / PREFER_IN_CLOUD switch, so Tell does the hybrid step itself:
// when the cloud stranger can't answer (offline, daily limit, App Check refused), the SAME StrangerRequest prompt
// runs on Apple's on-device model. Its input is `req.prompt` and nothing else: no image, no region, no location.
// The result is labelled on_device everywhere and never counts as "safe" (it knows far less than the cloud).
// TellTests/PrivacyGuardTests scans this file: no image types, no cloud models, prompt = req.prompt only.
import Foundation
import FoundationModels

@Generable(description: "Where the photo was most likely taken, judged from the text clues alone")
nonisolated struct LocalGuess {
    @Guide(description: "The finest level you are genuinely confident about", .anyOf(["none", "country", "region", "city", "district", "street", "door"]))
    var precision: String
    @Guide(description: "Radius of your ~80% confidence circle, in metres")
    var radiusMeters: Double
    @Guide(description: "Latitude of the centre of that circle; omit if precision is none")
    var guessLat: Double?
    @Guide(description: "Longitude of the centre of that circle; omit if precision is none")
    var guessLng: Double?
    @Guide(description: "Short human-readable name of the guessed place")
    var placeName: String
    @Guide(description: "One entry per clue that mattered", .maximumCount(8))
    var reasoning: [LocalReason]
}

@Generable nonisolated struct LocalReason {
    var clue: String
    var inference: String
}

nonisolated enum LocalStranger {
    /// Apple's on-device model only. The explicit type is the point: no cloud model fits here.
    static var model: SystemLanguageModel { SystemLanguageModel.default }
    static var modelName: String { "Apple Foundation Models (on device)" }
    static var isAvailable: Bool { model.availability == .available }

    /// Runs the stranger on this device with exactly the request's text.
    static func ask(_ req: StrangerRequest) async throws -> StrangerAnswer {
        let t0 = Date()
        let session = LanguageModelSession(model: model)
        let r = try await session.respond(to: req.prompt, generating: LocalGuess.self, options: GenerationOptions(samplingMode: .greedy))
        return StrangerAnswer(guess: convert(r.content), raw: "", model: modelName,
                              latencyMs: Int(Date().timeIntervalSince(t0) * 1000), grounding: .none, mapsSources: [], onDevice: true)
    }

    static func convert(_ g: LocalGuess) -> StrangerGuess {
        let finite = { (v: Double?) -> Double? in v.flatMap { $0.isFinite && abs($0) <= 180 ? $0 : nil } }
        let precision = Precision(rawValue: g.precision) ?? .none
        // "none" means no guess, whatever numbers came with it
        let lat = precision == .none ? nil : finite(g.guessLat), lng = precision == .none ? nil : finite(g.guessLng)
        return StrangerGuess(precision: precision, radiusMeters: g.radiusMeters.isFinite ? max(0, g.radiusMeters) : 0,
                             guessLat: lat.flatMap { abs($0) <= 90 ? $0 : nil }, guessLng: lng, placeName: g.placeName,
                             reasoning: g.reasoning.map { Reasoning(clue: $0.clue, inference: $0.inference) })
    }
}
