import CoreGraphics
import Foundation
import Testing
@testable import Tell

/// The hide bug (Nov 28): "Hide" could cover nearly the whole photo. Cause on iOS: clues without a Vision box fell back to
/// the model's 3x3 cell (1/9 of the photo) dilated by 1-2 grid cells (about a third of the photo each), Vision boxes were
/// snapped OUT to the 12x12 grid, every clue group was bounding-boxed (`fillBox`), and a short clue's Vision box was the
/// union of every matching line anywhere in the photo. Now each area is the clue's own box plus a little padding.
@Suite("Hide areas")
struct HideAreaTests {
    // Recorded reads (DevFixtures.json: the Nov 25 Nano read of e02, the hand-written door stand-in)
    static let doorFull = [Clue(type: .house_number, text: "27", region: "center", confidence: 0.95),
                           Clue(type: .school_crest, text: "St Aldwyn's Primary", region: "center", confidence: 0.9),
                           Clue(type: .architecture, text: "Red brick terraced house, teal panelled door", region: "center", confidence: 0.9)]
    static let doorTiles = [Clue(type: .house_number, text: "27", region: "r0c0/bottom-right", confidence: 1),
                            Clue(type: .street_sign, text: "LARKSPUR LANE", region: "r0c1/right", confidence: 1),
                            Clue(type: .school_crest, text: "St Aldwyn's Primary", region: "r1c0/top-right", confidence: 0.9),
                            Clue(type: .vegetation, text: "Potted round box shrub", region: "r1c0/bottom-left", confidence: 0.8)]
    static let zlinFull = [Clue(type: .shop_sign, text: "Třída Tomáše Bati Zlín-město", region: "center", confidence: 1)]
    static let zlinTiles = [Clue(type: .street_sign, text: "Trída Tomáše Bati", region: "r0c0/bottom-left", confidence: 1),
                            Clue(type: .house_number, text: "32", region: "r0c1/bottom-left", confidence: 1),
                            Clue(type: .street_sign, text: "Zlín-město", region: "r1c0/top", confidence: 0.9)]

    static func load(_ s: Sample) throws -> CGImage {
        let url = try #require(s.url)
        return try #require(ImagePrep.uprightImage(try Data(contentsOf: url)))
    }

    /// The same steps as the engine: Vision on the photo (on device), place the clues, merge, what the screens show.
    static func defaultMask(_ sample: Sample, _ full: [Clue], _ tiles: [Clue]) async throws -> (HideMask, [ShownClue]) {
        let scan = await TextLocator.scan(try load(sample))
        let shown = shownClues(mergeClues([TextLocator.place(full, scan), TextLocator.place(tiles, scan)]))
        return (defaultHideMask(shown), shown)
    }

    @Test("the default hidden area is under 25% of the photo on both samples, and covers each placed clue")
    func samplesUnder25() async throws {
        for (sample, full, tiles) in [(Samples.door, Self.doorFull, Self.doorTiles), (Samples.zlin, Self.zlinFull, Self.zlinTiles)] {
            let (mask, shown) = try await Self.defaultMask(sample, full, tiles)
            #expect(mask.fraction > 0.01 && mask.fraction < 0.25, "\(sample.id): \(mask.fraction)")
            for c in shown where c.n != nil && c.fit == .exact {
                let text = try #require(c.members.compactMap { Grid.exactBox($0.region) }.first)
                #expect(HideMask.coverage(of: text, by: mask.rects) > 0.98, "\(sample.id) \(c.text) not covered")
            }
        }
    }

    @Test("Zlín: the street sign snaps to its plate, and the house number plate keeps its street line")
    func zlinSnaps() async throws {
        let (mask, shown) = try await Self.defaultMask(Samples.zlin, Self.zlinFull, Self.zlinTiles)
        let sign = try #require(shown.first { $0.type == .street_sign || $0.type == .shop_sign })
        #expect(sign.fit == .exact)
        // the blue plate is x 0.11-0.50, y 0.38-0.58 of the photo
        let a = try #require(sign.hideAreas.first)
        #expect(a.minX < 0.12 && a.maxX > 0.49 && a.minY < 0.39 && a.maxY > 0.57 && a.width < 0.5 && a.height < 0.27, "\(a)")
        let num = try #require(shown.first { $0.text == "32" })
        #expect(num.fit == .exact)
        // "32" and "REVOLUČNÍ" under it are on one small yellow plate (y 0.34-0.40)
        #expect(num.hideAreas.contains { $0.minY < 0.345 && $0.maxY > 0.40 && $0.width < 0.1 })
        #expect(mask.fraction < 0.15)
    }

    @Test("the worst case from the bug report: many clues known only by whole-photo cells hide nothing by default")
    func coarseCellsAreNotAutoHidden() {
        let clues = ["top-left", "top-right", "center", "left", "bottom-right"].enumerated().map { i, r in
            Clue(type: [.house_number, .street_sign, .shop_sign, .landmark, .license_plate][i], text: ["14b", "Mill Road", "Rossi Pizzeria", "Clock tower", "AB 123 CD"][i], region: r, confidence: 1)
        }
        let shown = shownClues(clues)
        #expect(shown.filter { $0.n != nil }.count == 5)
        #expect(shown.allSatisfy { $0.n == nil || ($0.fit == .none && $0.hideAreas.isEmpty && $0.roughArea != nil) })
        #expect(defaultHideMask(shown).isEmpty)
        // before the fix, these defaults covered most of the photo:
        #expect(OldGrid.fraction(clues) > 0.6)
    }

    @Test("closer-look cells are small rough areas, never dilated across the photo")
    func tileCellsAreSmall() {
        let clues = (0..<4).map { i in Clue(type: .shop_sign, text: ["Rossi Pizzeria", "Mill Pharmacy", "Kebab King", "Corner Books"][i], region: "r\(i / 2)c\(i % 2)/center", confidence: 1) }
        let shown = shownClues(clues)
        #expect(shown.filter { $0.n != nil }.allSatisfy { $0.fit == .rough && $0.hideAreas.count == 1 })
        let f = defaultHideMask(shown).fraction
        #expect(f > 0.15 && f < 0.22, "\(f)")   // 4 cells of 1/36 each, plus 18% padding on each side
        #expect(OldGrid.fraction(clues) > f * 2)
    }

    @Test("each area is the clue's own box plus about 18% padding (and a small text margin), nothing more")
    func padding() throws {
        let b = CGRect(x: 0.4, y: 0.4, width: 0.2, height: 0.08)
        let a = try #require(HideBox.area(Grid.regionString("box", b)).rect)
        #expect(a.contains(b))
        #expect(a.width / b.width >= 1.18 && a.width / b.width < 1.3)
        #expect(a.height / b.height >= 1.18 && a.height / b.height < 1.5)
        // a snapped plate gets only a thin rim
        let p = try #require(HideBox.area(Grid.regionString("sign", b)).rect)
        #expect(p.width / b.width < 1.1)
        // a group of two readings of the same sign: two boxes, not their bounding box
        let far = [Clue(type: .shop_sign, text: "Corner Bakery", region: "box:0.05,0.05,0.1,0.04", confidence: 1),
                   Clue(type: .shop_sign, text: "CORNER BAKERY", region: "box:0.8,0.85,0.1,0.04", confidence: 0.9)]
        let s = shownClues(far).filter { $0.n != nil }
        #expect(s.count == 1 && s[0].hideAreas.count == 2)
        #expect(defaultHideMask(s).fraction < 0.03)
    }

    @Test("never more than the chosen clues: unticking one shows exactly its areas, an overlapping clue stays hidden")
    @MainActor func onlyChosen() {
        let clues = [Clue(type: .house_number, text: "27", region: "box:0.40,0.40,0.06,0.07", confidence: 1),
                     Clue(type: .street_sign, text: "Larkspur Lane", region: "box:0.43,0.44,0.2,0.04", confidence: 1),
                     Clue(type: .landmark, text: "Old Town Hall", region: "top-left", confidence: 1)]
        let shown = shownClues(clues).filter { $0.n != nil }
        let m = AppModel()
        m.hidden = defaultHideMask(shown)
        #expect(Set(m.hidden.clues.keys) == Set(shown.filter { $0.fit != .none }.map(\.id)))
        let num = shown.first { $0.text == "27" }!, street = shown.first { $0.text == "Larkspur Lane" }!, hall = shown.first { $0.text == "Old Town Hall" }!
        m.toggle(num)
        #expect(!m.isHidden(num) && m.isHidden(street))
        #expect(m.hidden.rects == street.hideAreas)
        // the rough one is hidden only if the user ticks it, and then only its own cell
        #expect(!m.isHidden(hall))
        m.toggle(hall)
        #expect(m.hidden.clues[hall.id] == [hall.roughArea!])
        // undo steps back one change at a time
        m.undo()
        #expect(!m.isHidden(hall))
        m.undo()
        #expect(m.isHidden(num))
        #expect(m.undoStack.isEmpty)
    }

    @Test("brushing paints cells; one stroke is one undo step")
    @MainActor func brushAndUndo() {
        let m = AppModel()
        m.brushBegan()
        for i in [0, 1, 2, 14] { m.brush(i, paint: true) }
        m.brushEnded()
        #expect(m.hidden.cells == [0, 1, 2, 14])
        #expect(m.hidden.patches.count == 1)   // touching cells are one "Hidden" patch
        m.brushBegan(); m.brush(1, paint: false); m.brushEnded()
        #expect(m.hidden.cells == [0, 2, 14])
        m.undo()
        #expect(m.hidden.cells == [0, 1, 2, 14])
        m.undo()
        #expect(m.hidden.isEmpty)
    }

    @Test("Hide more is bounded: two steps at most, never past 15% of the photo for one clue")
    func hideMoreBounded() throws {
        let small = [CGRect(x: 0.4, y: 0.4, width: 0.1, height: 0.05)]
        let s1 = try #require(HideBox.grown(small, step: 1)), s2 = try #require(HideBox.grown(small, step: 2))
        #expect(HideMask.coverage(of: Grid.unit, by: s1) > HideMask.coverage(of: Grid.unit, by: small))
        #expect(HideMask.coverage(of: Grid.unit, by: s2) <= HideBox.maxClueShare)
        #expect(HideBox.grown(small, step: 3) == nil)
        let big = [CGRect(x: 0.1, y: 0.1, width: 0.4, height: 0.3)]
        #expect(HideBox.grown(big, step: 1) == nil)   // already 12%: growing would pass 15%
    }

    @Test("Hide more after a re-check grows only the clues still readable, and adds where Vision found them again")
    @MainActor func hideMoreFlow() {
        let before = [Clue(type: .house_number, text: "27", region: "box:0.40,0.40,0.06,0.07", confidence: 1),
                      Clue(type: .street_sign, text: "Larkspur Lane", region: "box:0.70,0.30,0.2,0.04", confidence: 1)]
        let afterClues = [Clue(type: .street_sign, text: "Larkspur Lane", region: "box:0.72,0.36,0.2,0.04", confidence: 1)]
        let m = AppModel()
        m.before = analysis(before)
        m.after = analysis(afterClues)
        m.openFix()
        let shown = m.shownBefore.filter { $0.n != nil }
        let num = shown.first { $0.text == "27" }!, street = shown.first { $0.text == "Larkspur Lane" }!
        let numAreas = m.hidden.clues[num.id]
        var last = m.hidden.fraction
        for _ in 0..<5 {
            m.hideMore()
            #expect(m.hidden.fraction >= last)
            last = m.hidden.fraction
        }
        #expect(m.hidden.clues[num.id] == numAreas)   // "27" was gone after the re-check: untouched
        #expect(m.growth[street.id] == HideBox.maxGrowSteps)
        #expect(HideMask.coverage(of: CGRect(x: 0.72, y: 0.36, width: 0.2, height: 0.04), by: m.hidden.rects) > 0.98)
        #expect(m.hidden.fraction < 0.1, "\(m.hidden.fraction)")
    }

    @MainActor func analysis(_ clues: [Clue]) -> Analysis {
        let a = Attack(claimedPrecision: .street, claimedRadiusM: 500, distanceM: 300, gpsKnown: true, guessed: true, reasoning: [], model: "m",
                       latencyMs: 0, source: "in_cloud", sentPrompt: "", cluesSent: clues, origin: .synthetic, grounding: .none, maps: nil)
        return Analysis(phase: .before, clues: clues, attack: a, steps: [], readingRequests: [], cloudRequests: [], totalMs: 0)
    }

    @Test("a short clue's box is one compact line, never stretched across the photo by a second match")
    func compactMatch() throws {
        let lines = [TextLocator.Line(text: "32", box: CGRect(x: 0.82, y: 0.34, width: 0.05, height: 0.04)),
                     TextLocator.Line(text: "Bus 32", box: CGRect(x: 0.02, y: 0.90, width: 0.10, height: 0.04)),
                     TextLocator.Line(text: "REVOLUČNÍ", box: CGRect(x: 0.815, y: 0.385, width: 0.05, height: 0.015))]
        let m = try #require(TextLocator.match(for: Clue(type: .house_number, text: "32", region: "", confidence: 1), in: lines))
        #expect(m.box == lines[0].box)
        // the street line printed under it on the same plate joins the block; the bus sign doesn't
        let block = TextLocator.signBlock(m.box, lines)
        #expect(block.maxY > 0.399 && block.maxX < 0.9 && block.minY > 0.3)
    }

    @Test("a partial match is marked rough, and plates only snap when they are sign-sized")
    func partialAndPlates() throws {
        let lines = [TextLocator.Line(text: "PRIMARY", box: CGRect(x: 0.394, y: 0.69, width: 0.086, height: 0.023))]
        let clue = Clue(type: .school_crest, text: "St Aldwyn's Primary", region: "center", confidence: 1)
        let m = try #require(TextLocator.match(for: clue, in: lines))
        #expect(m.coverage < 0.6)
        // no plate: a rough "part:" box; with the crest panel around it: snapped to the panel
        #expect(TextLocator.place([clue], TextLocator.Scan(lines: lines))[0].region.hasPrefix("part:"))
        let panel = CGRect(x: 0.366, y: 0.574, width: 0.154, height: 0.155), door = CGRect(x: 0.28, y: 0.05, width: 0.34, height: 0.63)
        let placed = TextLocator.place([clue], TextLocator.Scan(lines: lines, plates: [door, panel]))[0]
        #expect(placed.region.hasPrefix("sign:"))
        let r = try #require(Grid.exactBox(placed.region))
        #expect(abs(r.minX - panel.minX) < 0.001 && abs(r.height - panel.height) < 0.001)
    }

    @Test("rendered areas are flat grey inside, untouched outside")
    func renderRects() throws {
        let ctx = CGContext(data: nil, width: 200, height: 100, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        ctx.setFillColor(CGColor(srgbRed: 1, green: 0, blue: 0, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: 200, height: 100))
        var mask = HideMask()
        mask.clues["s0"] = [CGRect(x: 0.5, y: 0.5, width: 0.2, height: 0.2)]
        let out = try #require(Hide.render(ctx.makeImage()!, mask: mask))
        #expect(HideTests().pixel(out, 120, 60) == (0x5f, 0x63, 0x61) || abs(HideTests().pixel(out, 120, 60).0 - 0x5f) <= 2)
        #expect(HideTests().pixel(out, 60, 20).0 > 240)
        #expect(HideTests().pixel(out, 150, 60).0 > 240)
    }
}

/// The pre-fix defaults (12x12 grid, dilated, bounding-boxed), kept only to show the regression in numbers.
enum OldGrid {
    static func fraction(_ clues: [Clue]) -> Double {
        var all = Set<Int>()
        for c in clues where isStrong(c) {
            let wide: Set<ClueType> = [.street_sign, .shop_sign, .license_plate]
            let d = Grid.dilate(Grid.clueCells(c.region), 1, wide.contains(c.type) ? 2 : 1)
            guard let b = Grid.box(d) else { continue }
            all.formUnion(Grid.cells(in: b))
        }
        return Double(all.count) / Double(Grid.size * Grid.size)
    }
}
