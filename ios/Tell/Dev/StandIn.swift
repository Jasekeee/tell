// DEBUG ONLY. Excluded from Release builds twice: by EXCLUDED_SOURCE_FILE_NAMES in project.yml and by #if DEBUG.
// Like the web's ?device=mock and recorded results. Every use shows a loud banner on screen.
#if DEBUG
import Foundation

/// Launch arguments (Xcode scheme → Arguments, or `xcrun simctl launch … -standIn YES`).
enum DevFlags {
    private static var d: UserDefaults { .standard }
    /// Replace the on-device reader with recorded clues (for Simulators without Apple Intelligence).
    static var standInReader: Bool { d.bool(forKey: "standIn") }
    /// Replace the stranger test with recorded real results (no cloud call, no quota used).
    static var recordedStranger: Bool { d.bool(forKey: "recorded") }
    /// Behave as if there is no connection: no cloud request at all, so the on-device stranger answers.
    static var cloudOff: Bool { d.bool(forKey: "cloudOff") }
    /// Make the top-right quarter of the closer look fail (no clues + a note), to show the incomplete-read state.
    static var failPart: Bool { d.bool(forKey: "failPart") }
    /// Pretend the on-device model has no image input (like the Core model): Vision text + text-only classification.
    static var noVision: Bool { d.bool(forKey: "noVision") }
    /// Start straight away with a bundled sample: "door" or "e02".
    static var autoSample: String? { d.string(forKey: "devSample") }
    /// After the check, walk on to this screen: "fix", "after", "proof".
    static var goTo: String? { d.string(forKey: "devGoTo") }
    /// Open a state screen directly: nomodel, download, limit, offline, error.
    static var state: String? { d.string(forKey: "devState") }
    static var anyActive: Bool { standInReader || recordedStranger || cloudOff || failPart || noVision }
}

private struct FixtureAttack: Decodable, Sendable {
    var precision: String
    var radiusMeters: Double
    var distanceM: Double?
    var guessed: Bool?
    var latencyMs: Int
    var model: String?
}
private struct FixtureItem: Decodable, Sendable {
    struct Clues: Decodable, Sendable { var full: [Clue]; var tiles: [Clue] }
    struct Ms: Decodable, Sendable { var full: Int; var tiles: Int }
    var clues: Clues
    var extractMs: Ms
    var attackFull: FixtureAttack?
    var attackMerged: FixtureAttack?
    var afterHiding: FixtureAttack?
}
private struct FixtureFile: Decodable { var items: [String: FixtureItem] }

nonisolated enum DevFixtures {
    fileprivate static let items: [String: FixtureItem] = {
        guard let url = Bundle.main.url(forResource: "DevFixtures", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let f = try? JSONDecoder().decode(FixtureFile.self, from: data) else { return [:] }
        return f.items
    }()

    /// Which recorded photo this is: the sample id, or a match by pixel size (for the same file picked from Photos).
    static func id(for input: PhotoInput) -> String? {
        if let s = input.sampleId { return s }
        for s in Samples.all where s.pixelSize == (input.upright.width, input.upright.height) { return s.id }
        return nil
    }
}

enum DevStandIn {
    /// No model at all: replays recorded clues. Clues whose place is mostly hidden are "not seen",
    /// so hide-and-check-again behaves plausibly. Bannered on every screen.
    static let reader = DeviceReader(
        source: "stand-in",
        modelName: "DEV stand-in (recorded clues, no model)",
        readFull: { input in
            let fx = DevFixtures.id(for: input).flatMap { DevFixtures.items[$0] }
            let ms = fx?.extractMs.full ?? 1500
            try await Task.sleep(for: .milliseconds(ms))
            return (await visible(fx?.clues.full ?? [], input), ms, nil, [])
        },
        readTilesImpl: { input, onPart in
            let fx = DevFixtures.id(for: input).flatMap { DevFixtures.items[$0] }
            let total = fx?.extractMs.tiles ?? 4000
            let clues = await visible(fx?.clues.tiles ?? [], input)
            for i in 1...4 {
                try await Task.sleep(for: .milliseconds(total / 4))
                let prefix = "r\((i - 1) >> 1)c\((i - 1) & 1)/"
                await onPart(clues.filter { $0.region.hasPrefix(prefix) }, i, 4)
            }
            return (clues, total, nil, [])
        }
    )

    private static func visible(_ clues: [Clue], _ input: PhotoInput) async -> [Clue] {
        guard !input.hiddenMask.isEmpty else { return clues }
        // where each recorded clue really is: Vision on the photo before hiding (same as the real path), else its cell
        let scan = await TextLocator.scan(input.original ?? input.upright)
        return clues.filter { c in
            let placed = TextLocator.place([c], scan)[0]
            guard let r = Grid.rect(placed.region) else { return true }
            return HideMask.coverage(of: r, by: input.hiddenMask.rects) < 0.5
        }
    }
}

enum DevRecorded {
    /// Recorded real stranger results (Nov 25 eval). No cloud call. Bannered on screen.
    static func attack(_ clues: [Clue], input: PhotoInput, which: Engine.Which, phase: Analysis.Phase) async throws -> Attack {
        let fx = DevFixtures.id(for: input).flatMap { DevFixtures.items[$0] }
        let rec = phase == .before ? (which == .full ? fx?.attackFull : fx?.attackMerged) : fx?.afterHiding
        try await Task.sleep(for: .milliseconds(min(rec?.latencyMs ?? 1500, 2500)))
        let prompt = StrangerRequest(clues: clues).prompt
        if let rec {
            return Attack(claimedPrecision: Precision(rawValue: rec.precision) ?? .none, claimedRadiusM: rec.radiusMeters,
                          distanceM: input.gps != nil ? rec.distanceM : nil, gpsKnown: input.gps != nil, guessed: rec.guessed ?? true,
                          reasoning: [], model: rec.model ?? StrangerConfig.model, latencyMs: rec.latencyMs, source: "recorded",
                          sentPrompt: prompt, cluesSent: StrangerRequest.outgoing(clues), origin: .recorded, grounding: .none, maps: nil)
        }
        // No recorded result: obviously-labelled test data, never a number that could pass as real.
        let strong = clues.contains(where: isStrong)
        return Attack(claimedPrecision: strong ? .street : .city, claimedRadiusM: strong ? 500 : 15_000,
                      distanceM: input.gps != nil ? (strong ? 400 : 15_000) : nil, gpsKnown: input.gps != nil, guessed: true,
                      reasoning: [], model: "none (test data)", latencyMs: 0, source: "recorded",
                      sentPrompt: prompt, cluesSent: StrangerRequest.outgoing(clues), origin: .synthetic, grounding: .none, maps: nil)
    }
}
#endif
