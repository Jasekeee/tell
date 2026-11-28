import CoreGraphics
import Foundation
import Testing
@testable import Tell

/// Web round 5 (8caf126, 6656240, 74b1062): an unusable part makes the read incomplete in both phases; a photo without
/// GPS never asks the stranger (nothing sent, never "Safe to post"); hiding everything with GPS sends nothing and is safe.
/// These runs make no cloud call: every case below either has no GPS or has nothing to send.
@Suite("No location data, nothing to send, incomplete reads")
@MainActor
struct SkipAndIncompleteTests {
    static let image: CGImage = {
        let ctx = CGContext(data: nil, width: 64, height: 48, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        ctx.setFillColor(CGColor(srgbRed: 0.5, green: 0.5, blue: 0.5, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: 64, height: 48))
        return ctx.makeImage()!
    }()
    static let street = Clue(type: .street_sign, text: "Mill Road", region: "r0c0/top", confidence: 1)

    /// A device reader that replays clues and failed parts (like ClueReader's "output too long" / declined parts).
    static func reader(full: [Clue] = [], fullFailed: [String] = [], tiles: [Clue] = [], tilesFailed: [String] = [], tilesThrow: Bool = false) -> DeviceReader {
        DeviceReader(source: "on_device", modelName: "test reader",
                     readFull: { _ in (full, 1, fullFailed.isEmpty ? nil : "on-device output too long", fullFailed) },
                     readTilesImpl: { _, onPart in
                         if tilesThrow { throw ReaderError(message: "test: the closer look failed") }
                         await onPart(tiles, 4, 4)
                         return (tiles, 1, tilesFailed.isEmpty ? nil : "on-device output too long", tilesFailed)
                     })
    }

    func run(_ r: DeviceReader, gps: Gps?, phase: Analysis.Phase = .before) async throws -> Analysis {
        try await Engine.analyze(PhotoInput(upright: Self.image, gps: gps, sampleId: nil), phase: phase, reader: r) { _, _ in }
    }

    @Test("no GPS: the stranger is not asked, nothing is sent, the step says so, and it is never safe", arguments: [Analysis.Phase.before, .after])
    func noGps(phase: Analysis.Phase) async throws {
        let a = try await run(Self.reader(full: [Self.street]), gps: nil, phase: phase)
        #expect(a.attack.skipped == .noGps && a.attack.cluesSent.isEmpty && a.attack.sentPrompt.isEmpty && a.attack.source == "none")
        #expect(a.cloudRequests.isEmpty)
        let step = try #require(a.steps.first { $0.id == .attack1 })
        #expect(step.status == .skipped && step.note == Attack.noGpsNote)
        #expect(!safeToPost(a, remaining: 0))           // even with nothing strong left
        #expect(!looksSafe(a.attack, incomplete: false))
    }

    @Test("GPS and nothing left to send: no call, no guess, Safe to post (the demo climax)")
    func nothingToSendIsSafe() async throws {
        let a = try await run(Self.reader(), gps: Gps(lat: 49.2, lng: 17.6), phase: .after)
        #expect(a.attack.skipped == .nothingToSend && a.attack.cluesSent.isEmpty)
        #expect(a.attack.isFar == true)
        #expect(safeToPost(a, remaining: 0))
    }

    @Test("a part that couldn't be used makes the read incomplete, before and after hiding, and never safe",
          arguments: [Analysis.Phase.before, .after])
    func incompleteParts(phase: Analysis.Phase) async throws {
        let gps = Gps(lat: 49.2, lng: 17.6)
        let cases: [(DeviceReader, String)] = [
            (Self.reader(fullFailed: ["the whole photo"]), "the whole photo"),
            (Self.reader(tilesFailed: ["the top-right quarter"]), "the top-right quarter"),
            (Self.reader(tilesThrow: true), "the closer look at 4 parts"),
        ]
        for (r, part) in cases {
            let a = try await run(r, gps: gps, phase: phase)   // nothing readable: nothing to send, so no cloud call
            #expect(a.incomplete && a.incompleteParts.contains(part), "\(part)")
            #expect(!safeToPost(a, remaining: 0), "\(part)")
            #expect(!looksSafe(a.attack, incomplete: a.incomplete))
        }
        let full = try await run(Self.reader(fullFailed: ["the whole photo"]), gps: gps, phase: phase)
        #expect(full.steps.first { $0.id == .full }?.note?.contains("couldn’t be read completely") == true)
        let tile = try await run(Self.reader(tilesFailed: ["the top-right quarter"]), gps: gps, phase: phase)
        #expect(tile.steps.first { $0.id == .tiles }?.note?.contains("1 of 4 parts couldn’t be read") == true)
    }

    @Test("what counts as an unusable part: no clues and a note (output too long, declined with nothing readable)")
    func failedPart() {
        #expect(DeviceReader.failed(ReadResult(label: "full", clues: [], ms: 1, note: "on-device output too long", size: "")))
        #expect(!DeviceReader.failed(ReadResult(label: "full", clues: [], ms: 1, note: nil, size: "")))   // read fine, nothing there
        #expect(!DeviceReader.failed(ReadResult(label: "full", clues: [Self.street], ms: 1, note: ClueReader.declinedNote, size: "")))
    }

    @Test("shown types fit the text: number + words is a house number, a group shows its most specific type")
    func displayTypes() {
        #expect(displayType(Clue(type: .other, text: "32 REVOLUČNÍ", region: "", confidence: 1)) == .house_number)
        #expect(displayType(Clue(type: .landmark, text: "Rue du Port 205", region: "", confidence: 1)) == .house_number)
        #expect(displayType(Clue(type: .other, text: "Since 1932", region: "", confidence: 1)) == .other)
        #expect(isStrong(Clue(type: .other, text: "32 REVOLUCI", region: "r0c1/bottom-left", confidence: 1)))
        let s = shownClues([Clue(type: .shop_sign, text: "Třída Tomáše Bati Zlín-město", region: "center", confidence: 1),
                            Clue(type: .street_sign, text: "Zlín-město", region: "r1c0/top", confidence: 0.9)])
        #expect(s[0].type == .street_sign)
        #expect(whyFor(.street_sign, "Zlín-město") == "Names a street or an area that can be looked up")
        #expect(whyFor(.street_sign, "Mill Road") == "Names the street")
    }
}
