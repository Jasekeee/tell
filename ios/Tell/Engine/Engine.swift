/// The Tell pipeline. Mirrors src/app/engine.ts.
///
///   whole photo (on device) ──► stranger test #1 (cloud, clue TEXT only) ─┐
///            └──► 4 closer looks (on device, at the same time) ────────────┤
///                       new strong clues? ──yes──► stranger test #2 ──────┴─► result
///
/// Privacy invariants enforced here:
/// - Pixels only ever go to ClueReader (Apple's on-device SystemLanguageModel).
/// - The cloud gets StrangerRequest(clues:): type + text. Never the image, a region, EXIF or coordinates.
/// - The stranger's guessed coordinates are used once, here, to measure the distance against the
///   photo's own GPS, then dropped. They are never stored in state or rendered.
import CoreGraphics
import Foundation

enum StepStatus: String, Sendable { case waiting, running, done, skipped, error }

struct Step: Identifiable, Sendable {
    enum ID: String, Sendable { case full, tiles, attack1, attack2 }
    let id: ID
    var what: String
    let whereRan: Where
    var status: StepStatus = .waiting
    /// "on_device" / "in_cloud", or "stand-in" / "recorded" in DEBUG dev modes.
    var source: String?
    var model: String?
    var ms: Int?
    var note: String?
    /// Extra fact for the proof page (e.g. a part read by Vision because Apple's model declined it).
    var detail: String?
    var progress: (done: Int, total: Int)?
    /// A stranger step: every try of its own fallback chain, in order (kept per step, so a re-test never hides the
    /// first test's tries on the proof page).
    var attempts: [StrangerAttempt] = []

    enum Where: Sendable { case device, cloud }
}

struct Attack: Sendable {
    /// The stranger's OWN claim. Never drives the UI: shown only on the proof page as "the stranger thought…".
    var claimedPrecision: Precision
    var claimedRadiusM: Double
    /// Measured ON THIS DEVICE: distance between the stranger's guess and the photo's GPS. nil without GPS.
    var distanceM: Double?
    var gpsKnown: Bool
    /// The stranger gave coordinates at all.
    var guessed: Bool
    /// Only kept for photos with GPS (likely the user's own).
    var reasoning: [Reasoning]
    var model: String
    var latencyMs: Int
    var source: String
    /// Exactly the text that left the phone.
    var sentPrompt: String
    var cluesSent: [Clue]
    var origin: Origin
    var grounding: Grounding
    var maps: MapsAnswer?
    /// The on-device stranger answered and no cloud attempt could have delivered the text.
    var sentNothing: Bool = false
    /// The stranger was not asked at all, and why. Nothing was sent (source "none").
    var skipped: Skip? = nil

    enum Skip: String, Sendable {
        /// The photo has no location data: the device couldn't measure a guess, and the stranger's own claim is never
        /// shown as the result, so the call would buy nothing. Nothing leaves the device.
        case noGps = "no_gps"
        /// Hiding left no line of text to send.
        case nothingToSend = "nothing_to_send"
    }

    /// Every try of the stranger's fallback chain (live calls only) and the chain's wall time.
    var attempts: [StrangerAttempt] = []
    var totalMs: Int?

    static let noGpsNote = "No location data, so nothing was sent and nothing could be measured"
    static let nothingToSendNote = "Nothing readable was left, so nothing was sent"

    enum Origin: Sendable { case live, recorded, synthetic }

    /// The hybrid fallback answered (Apple's on-device model ran the text-only stranger prompt). A weaker test.
    var onDevice: Bool { source == "on_device" }
}

struct Analysis: Sendable {
    var phase: Phase
    var clues: [Clue]
    var attack: Attack
    var steps: [Step]
    /// Requests seen by the request monitor while the photo was being read (should be 0).
    var readingRequests: [ObservedRequest]
    /// The stranger test's own requests.
    var cloudRequests: [ObservedRequest]
    var totalMs: Int
    /// Parts of the photo the device could not read (no clues and a note: too long, declined with no text, an error).
    /// A failed read must never look safe.
    var incompleteParts: [String] = []
    var incomplete: Bool { !incompleteParts.isEmpty }
    /// Clues kept off the cloud because they spell out a location (printed coordinates). Never safe while any remain.
    var withheld: Int = 0

    enum Phase: String, Sendable { case before, after }
}

struct PhotoInput: @unchecked Sendable {
    let upright: CGImage
    let gps: Gps?
    /// A bundled sample photo's id (its GPS is a public camera location), or nil for the user's photo.
    let sampleId: String?
    /// What is already painted grey in `upright` (after hiding), and the photo before hiding.
    /// Only the DEBUG stand-in reader looks at these (to decide which recorded clues are still "seen").
    var hiddenCells: Set<Int> = []
    var original: CGImage?
}

struct PipelineError: LocalizedError {
    var underlying: Error
    /// Clues already found on the device, so the user can still hide them.
    var clues: [Clue]
    var errorDescription: String? { underlying.localizedDescription }
}

// ---------- verdict helpers (device-measured only) ----------
extension Attack {
    /// The device-measured level, or nil when the photo has no GPS. Never the stranger's claim.
    var measuredLevel: Precision? { !gpsKnown ? nil : distanceM.map(levelOfMeters) ?? Precision.none }
    /// Far enough that the stranger can't get closer than a whole town. Only defined with GPS.
    var isFar: Bool? { !gpsKnown ? nil : distanceM.map { $0 >= TellSettings.safeDistanceM } ?? true }
    /// Where the circle goes: the measured distance, or the outer edge when there was no guess.
    var ringMeters: Double? { !gpsKnown ? nil : distanceM ?? 2_500_000 }
}

@MainActor
enum Engine {
    nonisolated static let deviceModelName = "Built-in on-device model"

    /// The whole check. `onUpdate` streams step progress and clues found so far.
    /// `reader` is only ever replaced by tests (it is still a device reader: pixels never leave the phone).
    static func analyze(_ input: PhotoInput, phase: Analysis.Phase, reader: DeviceReader? = nil,
                        onUpdate: @escaping @MainActor ([Step], [Clue]) -> Void) async throws -> Analysis {
        let T0 = Date()
        let logStart = NetWatch.shared.count
        let run = RunState()
        run.steps = [
            Step(id: .full, what: "Reading the whole photo", whereRan: .device),
            Step(id: .tiles, what: "Looking closer at 4 parts", whereRan: .device),
            Step(id: .attack1, what: "Stranger test", whereRan: .cloud),
            Step(id: .attack2, what: "Stranger test with the closer look", whereRan: .cloud),
        ]
        var deviceWindows: [(Date, Date)] = []
        var cloudWindows: [(Date, Date)] = []
        let emit = { onUpdate(run.steps, run.found) }
        let reader = reader ?? DeviceReader.current

        // 1. whole photo, on device (plus Vision's exact text boxes, also on device, to place the clues)
        run.steps[0].status = .running
        emit()
        let d0 = Date()
        async let textScan = TextLocator.scan(input.upright)
        var full = try await reader.read(.full, input)
        let scan = await textScan
        let lines = scan.lines
        full.clues = TextLocator.place(full.clues, scan)
        deviceWindows.append((d0, Date()))
        run.found = mergeClues([full.clues])
        run.steps[0].status = .done
        run.steps[0].source = reader.source
        run.steps[0].model = reader.modelName + (lines.isEmpty || ClueReader.mode != .image ? "" : " + on-device text boxes")
        run.steps[0].detail = full.note ?? ClueReader.modeDetail
        var incompleteParts = full.incomplete
        run.steps[0].ms = full.ms
        run.steps[0].note = plural(full.clues.count, "clue") + (full.incomplete.isEmpty ? "" : "; this pass couldn’t be read completely")
        emit()

        // 2. stranger test #1 starts now, while 3. the closer look runs on the device
        let firstClues = run.found.filter(\.isSendable)
        run.steps[2].status = .running
        run.steps[2].note = plural(firstClues.count, "line") + " of text"
        emit()
        let c0 = Date()
        let a1Task = Task { try await strangerTest(firstClues, input: input, which: .full, phase: phase) }

        run.steps[1].status = .running
        run.steps[1].progress = (0, 4)
        emit()
        var tileClues: [Clue] = []
        var tilesError: Error?
        let t0 = Date()
        do {
            var tiles = try await reader.readTiles(input) { part, done, total in
                run.found = mergeClues([run.found, TextLocator.place(part, scan)])
                run.steps[1].progress = (done, total)
                onUpdate(run.steps, run.found)
            }
            tiles.clues = TextLocator.place(tiles.clues, scan)
            tileClues = tiles.clues
            run.steps[1].status = .done
            run.steps[1].source = reader.source
            run.steps[1].model = reader.modelName
            run.steps[1].detail = tiles.note ?? ClueReader.modeDetail
            incompleteParts += tiles.incomplete
            run.steps[1].ms = tiles.ms
            run.steps[1].note = plural(tiles.clues.count, "clue") + (tiles.incomplete.isEmpty ? "" : "; \(tiles.incomplete.count) of 4 parts couldn’t be read")
        } catch {
            tilesError = error
            incompleteParts.append("the closer look at 4 parts")
            run.steps[1].status = .error
            run.steps[1].note = error.localizedDescription
        }
        deviceWindows.append((t0, Date()))
        emit()
        let merged = mergeClues([full.clues, tileClues])
        if let e = tilesError as? NoModelError { a1Task.cancel(); throw PipelineError(underlying: e, clues: merged) }

        var result: Attack
        do {
            result = try await a1Task.value
            run.steps[2].status = result.skipped == nil ? .done : .skipped
            run.steps[2].source = result.source
            run.steps[2].model = result.model
            run.steps[2].ms = result.totalMs ?? result.latencyMs   // the whole chain, not only the answering try
            run.steps[2].attempts = result.attempts
            if let why = result.skipped { run.steps[2].note = why == .noGps ? Attack.noGpsNote : Attack.nothingToSendNote }
            if result.skipped == nil { cloudWindows.append((c0, Date())) }
        } catch {
            run.steps[2].status = .error
            run.steps[2].note = error.localizedDescription
            emit()
            throw PipelineError(underlying: error, clues: merged)
        }
        emit()

        // 4. re-test only if the closer look found strong clues the first pass didn't have
        let fresh = merged.filter { $0.isSendable && isStrong($0) && isNewClue($0, full.clues) }
        if result.skipped == .noGps {
            run.steps[3].status = .skipped
            run.steps[3].note = Attack.noGpsNote
        } else if !fresh.isEmpty && TellSettings.retestOnNewClues {
            run.steps[3].what = "Stranger test with \(plural(fresh.count, "new clue"))"
            run.steps[3].status = .running
            run.steps[3].note = plural(merged.count, "line") + " of text"
            emit()
            let c1 = Date()
            do {
                result = try await strangerTest(merged.filter(\.isSendable), input: input, which: .merged, phase: phase)
                run.steps[3].status = .done
                run.steps[3].source = result.source
                run.steps[3].model = result.model
                run.steps[3].ms = result.totalMs ?? result.latencyMs
                run.steps[3].attempts = result.attempts
                cloudWindows.append((c1, Date()))
            } catch {
                run.steps[3].status = .error
                run.steps[3].note = error.localizedDescription
                emit()
                throw PipelineError(underlying: error, clues: merged)
            }
        } else {
            run.steps[3].status = .skipped
            run.steps[3].note = "The closer look found nothing new"
        }
        emit()

        // proof: classify every request the monitor saw during this run
        let reqs = NetWatch.shared.since(logStart)
        let inAny = { (t: Date, ws: [(Date, Date)]) in ws.contains { t >= $0.0.addingTimeInterval(-0.005) && t <= $0.1.addingTimeInterval(0.005) } }
        let cloud = reqs.filter { inAny($0.time, cloudWindows) && NetWatch.isStrangerHost($0.host) }
        let reading = reqs.filter { r in inAny(r.time, deviceWindows) && !cloud.contains { $0.id == r.id } }
        return Analysis(phase: phase, clues: merged, attack: result, steps: run.steps, readingRequests: reading,
                        cloudRequests: cloud, totalMs: Int(Date().timeIntervalSince(T0) * 1000), incompleteParts: incompleteParts,
                        withheld: StrangerRequest.withheldCoordinates(merged).count)
    }

    enum Which { case full, merged }

    private static func strangerTest(_ clues: [Clue], input: PhotoInput, which: Which, phase: Analysis.Phase) async throws -> Attack {
        // no location data: nothing to measure the guess against, so the stranger isn't asked and nothing leaves the device
        if input.gps == nil { return skippedAttack(gps: nil, .noGps) }
        // nothing readable left (after hiding): don't spend a (daily-limited) call on "(no clues)"
        if StrangerRequest.outgoing(clues).isEmpty { return skippedAttack(gps: input.gps, .nothingToSend) }
        #if DEBUG
        if DevFlags.recordedStranger { return try await DevRecorded.attack(clues, input: input, which: which, phase: phase) }
        #endif
        return try await liveAttack(clues, gps: input.gps)
    }

    /// No stranger asked, nothing sent. Mirrors skippedAttack in src/app/engine.ts. With GPS and nothing to send, there
    /// is no guess, so the device-measured result is "no guess" (that is how a fully hidden photo reaches "Safe to post").
    nonisolated static func skippedAttack(gps: Gps?, _ why: Attack.Skip) -> Attack {
        Attack(claimedPrecision: .none, claimedRadiusM: 0, distanceM: nil, gpsKnown: gps != nil, guessed: false, reasoning: [],
               model: why == .noGps ? "none (no location data)" : "none (nothing to send)", latencyMs: 0, source: "none",
               sentPrompt: "", cluesSent: [], origin: .live, grounding: .none, maps: nil, sentNothing: true, skipped: why)
    }

    /// The real stranger test. Measures the distance on the device, then forgets the guessed coordinates.
    static func liveAttack(_ clues: [Clue], gps: Gps?) async throws -> Attack {
        // Maps grounding only for photos with GPS: grounded answers must show their sources, and those
        // point at the stranger's guess (anti-doxxing for other people's photos).
        let grounding = groundingFor(mapsEnabled: StrangerConfig.mapsEnabled, hasGps: gps != nil)
        let (req, ans) = try await Stranger.askWithFallback(clues: clues, grounding: grounding)
        return measure(ans, request: req, clues: clues, gps: gps)
    }

    /// Turns the stranger's answer into what Tell keeps: the device-measured distance, never the coordinates.
    nonisolated static func measure(_ ans: StrangerAnswer, request: StrangerRequest, clues: [Clue], gps: Gps?) -> Attack {
        let g = ans.guess
        var distanceM: Double?
        if let gps, let lat = g.guessLat, let lng = g.guessLng {
            distanceM = haversineMeters(gps, Gps(lat: lat, lng: lng)).rounded()
        }
        // From here on the guessed coordinates are gone: only the distance and the level remain.
        return Attack(
            claimedPrecision: g.precision,
            claimedRadiusM: g.radiusMeters,
            distanceM: distanceM,
            gpsKnown: gps != nil,
            guessed: g.guessLat != nil && g.guessLng != nil,
            reasoning: gps != nil ? g.reasoning : [],
            model: ans.model,
            latencyMs: ans.latencyMs,
            source: ans.onDevice ? "on_device" : "in_cloud",
            sentPrompt: request.prompt,
            cluesSent: StrangerRequest.outgoing(clues),
            origin: .live,
            grounding: ans.onDevice ? .none : ans.grounding,
            maps: ans.onDevice ? nil : mapsAnswerFor(grounding: ans.grounding, sources: ans.mapsSources, placeName: g.placeName, hasGps: gps != nil),
            sentNothing: ans.onDevice && ans.sentNothing,
            attempts: ans.attempts,
            totalMs: ans.totalMs
        )
    }
}

/// Mutable state of one run, shared with the progress callbacks (all on the main actor).
@MainActor
final class RunState {
    var steps: [Step] = []
    var found: [Clue] = []
}

func plural(_ n: Int, _ one: String, _ many: String? = nil) -> String { "\(n) \(n == 1 ? one : (many ?? one + "s"))" }

// ---------- who reads the pixels ----------
/// The on-device reader. In Release this is ALWAYS Apple's on-device model. DEBUG builds may swap in
/// the loudly-bannered stand-in (recorded clues, no model at all) for Simulators without Apple Intelligence.
struct DeviceReader: Sendable {
    let source: String
    let modelName: String
    /// clues, time, a note about the read, and the parts that couldn't be read
    typealias Out = (clues: [Clue], ms: Int, note: String?, incomplete: [String])
    let readFull: @Sendable (PhotoInput) async throws -> Out
    let readTilesImpl: @Sendable (PhotoInput, @escaping @MainActor ([Clue], Int, Int) -> Void) async throws -> Out

    enum Pass { case full }
    func read(_ pass: Pass, _ input: PhotoInput) async throws -> Out { try await readFull(input) }
    func readTiles(_ input: PhotoInput, onPart: @escaping @MainActor ([Clue], Int, Int) -> Void) async throws -> Out {
        try await readTilesImpl(input, onPart)
    }

    static var current: DeviceReader {
        #if DEBUG
        if DevFlags.standInReader { return DevStandIn.reader }
        #endif
        return onDevice
    }

    /// On this device: Apple Foundation Models with the image, or (without image input) Vision text + a text-only pass.
    static var onDevice: DeviceReader {
        DeviceReader(
            source: "on_device",
            modelName: ClueReader.modeModelName,
            readFull: { input in
                let part = ImagePrep.fullImage(input.upright)
                let r = try await readPart(part)
                return (r.clues, r.ms, r.note, failed(r) ? [partName(part.label)] : [])
            },
            readTilesImpl: { input, onPart in
                let t0 = Date()
                let parts = ImagePrep.tiles2x2(input.upright)
                var all: [[Clue]] = []
                var note: String?
                var incomplete: [String] = []
                for (i, p) in parts.enumerated() {
                    let r = try await readPart(p) // sequential: one session at a time
                    all.append(r.clues)
                    if r.note != nil { note = r.note }
                    if failed(r) { incomplete.append(partName(p.label)) }
                    await onPart(r.clues, i + 1, parts.count)
                }
                return (mergeClues(all), Int(Date().timeIntervalSince(t0) * 1000), note, incomplete)
            }
        )
    }

    /// No clues AND a note (too long, declined with no readable text, an error) = this part wasn't really read.
    nonisolated static func failed(_ r: ReadResult) -> Bool { r.clues.isEmpty && r.note != nil }

    nonisolated static func partName(_ label: String) -> String {
        switch label {
        case "full": "the whole photo"
        case "tile r0c0": "the top-left quarter"
        case "tile r0c1": "the top-right quarter"
        case "tile r1c0": "the bottom-left quarter"
        case "tile r1c1": "the bottom-right quarter"
        default: label
        }
    }

    nonisolated static func readPart(_ p: ImagePart) async throws -> ReadResult {
        #if DEBUG
        if DevFlags.failPart && p.label == "tile r0c1" {
            return ReadResult(label: p.label, clues: [], ms: 0, note: "DEV: this part was made to fail on purpose", size: p.size)
        }
        #endif
        switch ClueReader.mode {
        case .image: return try await ClueReader.read(p)
        case .textOnly: return await ClueReader.readText(p, classify: true)
        case .visionOnly: return await ClueReader.readText(p, classify: false)
        }
    }
}
