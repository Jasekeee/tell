import CoreGraphics
import Foundation
import Testing
@testable import Tell

/// docs/hide-spec.md golden cases. `hide-cases.json` is a copy of src/app/hide-cases.json (the web's generated cases);
/// iOS must produce the same numbers for every case in it. Re-copy it when the web regenerates the file.
@Suite("Hide spec: golden cases shared with the web")
struct HideSpecTests {
    struct Cases: Decodable {
        struct ReadBoxCase: Decodable { var region: String; var rect: [Int]?; var quality: String? }
        struct HideRectCase: Decodable { var read: [Int]; var step: Int; var rect: [Int] }
        struct BrushCase: Decodable { var row: Int; var col: Int; var size: Int; var rect: [Int] }
        struct Shown: Decodable, Equatable { var n: Int; var text: String; var type: String; var members: [String]; var reads: [[Int]]; var rough: [Int]?; var hideCells: Int; var areas: [[Int]] }
        struct Outline: Decodable, Equatable { var rect: [Int]; var nums: [Int]; var rough: Bool }
        struct Expect: Decodable, Equatable { var shown: [Shown]; var outlines: [Outline]; var lowRisk: [String]; var defaultHidden: Int; var hideMore: [Int] }
        struct PhotoCase: Decodable { var id: String; var clues: [Clue]; var expect: Expect }
        var grid: Int; var pad: Double; var step: Int; var maxSide: Int
        struct OutlineCase: Decodable { struct Out: Decodable, Equatable { var rect: [Int]; var nums: [Int] }; var name: String; var areas: [[Int]]; var outlines: [Out] }
        var readBox: [ReadBoxCase]; var hideRect: [HideRectCase]; var brushRect: [BrushCase]; var outlineCases: [OutlineCase]; var photos: [PhotoCase]
    }

    static let cases: Cases = {
        let url = Bundle.allBundles.lazy.compactMap { $0.url(forResource: "hide-cases", withExtension: "json") }.first
            ?? URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("hide-cases.json")
        return try! JSONDecoder().decode(Cases.self, from: Data(contentsOf: url))
    }()

    static func rect(_ a: [Int]) -> Grid.Rect { Grid.Rect(r0: a[0], c0: a[1], r1: a[2], c1: a[3]) }

    /// Same as expectFor in src/app/hide-cases.gen.test.ts.
    static func expectFor(_ clues: [Clue]) -> Cases.Expect {
        let shown = shownClues(clues).filter { $0.n != nil }
        let hidden = defaultHidden(shown)
        var h = hidden, more: [Int] = []
        for _ in 0..<3 { h = hideMoreCells(shownClues(clues), clues, h); more.append(h.count) }
        let g = CGFloat(Grid.size), cells = { (b: CGRect) in [b.minY, b.minX, b.maxY, b.maxX].map { Int(($0 * g).rounded()) } }
        return Cases.Expect(shown: shown.map { c in
            Cases.Shown(n: c.n!, text: c.text, type: c.type.rawValue, members: c.members.map(\.text), reads: c.reads.map(\.array), rough: c.rough?.array,
                        hideCells: c.hideCells.count,
                        areas: Grid.components(Set(c.hideCells)).compactMap(Grid.cellsRect).map(\.array).sorted { ($0[0], $0[1]) < ($1[0], $1[1]) })
        }, outlines: tagGroups(shownClues(clues)).map { Cases.Outline(rect: cells($0.box), nums: $0.nums, rough: $0.rough) },
           lowRisk: shownClues(clues).filter { $0.n == nil }.map(\.text), defaultHidden: hidden.count, hideMore: more)
    }

    @Test("the spec constants") func constants() {
        let mine: [Int] = [Grid.size, Grid.step, Grid.maxSide]
        #expect([Self.cases.grid, Self.cases.step, Self.cases.maxSide] == mine)
        #expect(Self.cases.pad == Grid.pad)
    }

    @Test("read boxes: every region string") func readBoxes() {
        #expect(Self.cases.readBox.count >= 49)
        for c in Self.cases.readBox {
            let b = Grid.readBox(c.region)
            #expect(b?.rect.array == c.rect, "\(c.region)")
            #expect(b?.quality.rawValue == c.quality, "\(c.region)")
        }
    }

    @Test("hide rects: padding, Hide-more steps, the cap and edge clipping") func hideRects() {
        for c in Self.cases.hideRect { #expect(Grid.hideRect(Self.rect(c.read), step: c.step).array == c.rect, "\(c.read) step \(c.step)") }
    }

    @Test("brush rects") func brushRects() {
        for c in Self.cases.brushRect { #expect(Grid.brushRect(c.row, c.col, c.size).array == c.rect) }
    }

    @Test("outline merging (display only): alike or mostly inside another")
    func outlineCases() {
        #expect(!Self.cases.outlineCases.isEmpty)
        for c in Self.cases.outlineCases {
            let shown = c.areas.enumerated().map { i, a in
                ShownClue(id: "s\(i)", n: i + 1, text: "clue \(i)", type: .shop_sign, members: [], reads: [Self.rect(a)], rough: nil,
                          hideCells: Grid.rectCells(Self.rect(a)), why: "")
            }
            let g = CGFloat(Grid.size)
            let got = tagGroups(shown).map { Cases.OutlineCase.Out(rect: [$0.box.minY, $0.box.minX, $0.box.maxY, $0.box.maxX].map { Int(($0 * g).rounded()) }, nums: $0.nums) }
            #expect(got == c.outlines, "\(c.name)")
        }
    }

    @Test("every photo: numbered clues, reads, areas, default hidden, three Hide-more presses")
    func photos() {
        #expect(Self.cases.photos.count >= 2)
        for p in Self.cases.photos {
            let got = Self.expectFor(p.clues)
            #expect(got.shown.count == p.expect.shown.count, "\(p.id) count")
            for (g, e) in zip(got.shown, p.expect.shown) { #expect(g == e, "\(p.id) #\(e.n)") }
            #expect(got.outlines == p.expect.outlines, "\(p.id) outlines")
            #expect(got.lowRisk == p.expect.lowRisk, "\(p.id) low risk")
            #expect(got.defaultHidden == p.expect.defaultHidden, "\(p.id) default")
            #expect(got.hideMore == p.expect.hideMore, "\(p.id) hide more")
        }
    }

    @Test("every real photo hides under 25% by default, and Hide more stays under half the photo, capped after two presses")
    func bounded() {
        for p in Self.cases.photos {
            let e = Self.expectFor(p.clues)
            #expect(Double(e.defaultHidden) / Double(Grid.size * Grid.size) < 0.25, "\(p.id)")
            #expect(e.hideMore[2] == e.hideMore[1], "\(p.id)")
            #expect(Double(e.hideMore[2]) / Double(Grid.size * Grid.size) < 0.5, "\(p.id)")
        }
    }
}

/// The iOS side of the hide bug (Nov 28): clues without a Vision box fell back to the model's 3x3 cell (1/9 of the photo)
/// dilated by 1-2 grid cells (about a third of the photo each), Vision boxes were snapped OUT to a 12x12 grid, every clue
/// group was bounding-boxed (`fillBox`), and a short clue's Vision box was the union of every matching line in the photo.
@Suite("Hide areas on this device (Vision boxes)")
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
    static func placed(_ sample: Sample, _ full: [Clue], _ tiles: [Clue]) async throws -> [Clue] {
        let scan = await TextLocator.scan(try load(sample))
        return mergeClues([TextLocator.place(full, scan), TextLocator.place(tiles, scan)])
    }

    static func frac(_ cells: Set<Int>) -> Double { Grid.fraction(cells) }

    @Test("with Vision boxes, the default hidden area is under 25% on both samples and covers each clue's text")
    func samplesUnder25() async throws {
        for (sample, full, tiles) in [(Samples.door, Self.doorFull, Self.doorTiles), (Samples.zlin, Self.zlinFull, Self.zlinTiles)] {
            let clues = try await Self.placed(sample, full, tiles)
            let shown = shownClues(clues)
            let hidden = defaultHidden(shown)
            #expect(Self.frac(hidden) > 0.01 && Self.frac(hidden) < 0.25, "\(sample.id): \(Self.frac(hidden))")
            for c in shown where c.n != nil {
                for m in c.members { if let b = Grid.exactBox(m.region) { #expect(Grid.coverage(of: b, by: hidden) == 1, "\(sample.id) \(c.text)") } }
            }
        }
    }

    @Test("Zlín: the street sign snaps to its blue plate, and the house-number plate keeps the street line printed under it")
    func zlinSnaps() async throws {
        let shown = shownClues(try await Self.placed(Samples.zlin, Self.zlinFull, Self.zlinTiles))
        let sign = try #require(shown.first { $0.type == .street_sign || $0.type == .shop_sign })
        // the blue plate is x 0.11-0.50, y 0.38-0.58 of the photo
        #expect(Grid.coverage(of: CGRect(x: 0.11, y: 0.385, width: 0.38, height: 0.19), by: Set(sign.hideCells)) == 1)
        let num = try #require(shown.first { $0.text == "32" })
        // "32" and "REVOLUČNÍ" under it are on one small yellow plate (x 0.82-0.87, y 0.34-0.40)
        #expect(Grid.coverage(of: CGRect(x: 0.82, y: 0.345, width: 0.045, height: 0.055), by: Set(num.hideCells)) == 1)
        #expect(Self.frac(Set(num.hideCells)) < 0.07)
        #expect(Self.frac(defaultHidden(shown)) < 0.25, "\(shown.filter { $0.n != nil }.map { "\($0.text) \($0.reads) \($0.cellReads)" })")
    }

    @Test("a sign read only on the whole photo still gets its plate from Vision (the web's 9d872dc gap doesn't exist here)")
    func coarseOnlySignFindsPlate() async throws {
        let clues = try await Self.placed(Samples.zlin, [Clue(type: .street_sign, text: "Třída Tomáše Bati", region: "center", confidence: 1)], [])
        let sign = try #require(shownClues(clues).first { $0.n != nil })
        #expect(sign.rough == nil && !sign.reads.isEmpty)
        #expect(Grid.coverage(of: CGRect(x: 0.11, y: 0.385, width: 0.38, height: 0.19), by: Set(sign.hideCells)) == 1)
    }

    @Test("the QA Zlín reads (golden zlin-qa2-C, zlin-qa-mobile): with Vision the sign and the 32 plate are fully hidden by default",
          arguments: ["zlin-qa2-C", "zlin-qa-mobile", "zlin-sample"])
    func qaReadsCovered(id: String) async throws {
        let p = try #require(HideSpecTests.cases.photos.first { $0.id == id })
        let scan = await TextLocator.scan(try Self.load(Samples.zlin))
        let hidden = defaultHidden(shownClues(TextLocator.place(p.clues, scan)))
        #expect(Grid.coverage(of: CGRect(x: 0.11, y: 0.385, width: 0.38, height: 0.19), by: hidden) == 1, "\(id) sign")
        #expect(Grid.coverage(of: CGRect(x: 0.82, y: 0.345, width: 0.045, height: 0.055), by: hidden) == 1, "\(id) 32 plate")
        #expect(Self.frac(hidden) < 0.3, "\(id) \(Self.frac(hidden))")
    }

    @Test("door: the stylised gold \"27\" is found by the fast text pass and gets a box on the door, not the whole door")
    func doorNumberExact() async throws {
        let shown = shownClues(try await Self.placed(Samples.door, Self.doorFull, Self.doorTiles))
        let n = try #require(shown.first { $0.text == "27" })
        #expect(n.members.contains { Grid.exactBox($0.region) != nil })
        // the number is at x 0.41-0.50, y 0.37-0.47 of the illustration
        #expect(Grid.coverage(of: CGRect(x: 0.415, y: 0.375, width: 0.08, height: 0.09), by: Set(n.hideCells)) == 1)
        #expect(Self.frac(Set(n.hideCells)) < 0.08)
        // and the school badge covers "St Aldwyn's" too, not only "PRIMARY"
        let school = try #require(shown.first { $0.type == .school_crest })
        #expect(Grid.coverage(of: CGRect(x: 0.385, y: 0.655, width: 0.1, height: 0.03), by: Set(school.hideCells)) == 1)
    }

    @Test("the worst case from the bug report: five clues known only by whole-photo cells stay within 25%")
    func coarseCellsWithinBudget() {
        let clues = ["top-left", "top-right", "center", "left", "bottom-right"].enumerated().map { i, r in
            Clue(type: [.house_number, .street_sign, .shop_sign, .landmark, .license_plate][i], text: ["14b", "Mill Road", "Rossi Pizzeria", "Clock tower", "AB 123 CD"][i], region: r, confidence: 1)
        }
        let shown = shownClues(clues).filter { $0.n != nil }
        #expect(shown.count == 5)
        // in display order, each gets its bare cell (no padding) while the total stays <= 25%: two of them; the rest are dashed
        let hidden = shown.filter { !$0.hideCells.isEmpty }
        #expect(hidden.count == 2)
        #expect(hidden.allSatisfy { Set($0.hideCells) == Set(Grid.rectCells($0.rough!)) })
        #expect(Self.frac(defaultHidden(shown)) <= 0.25)
        let groups = tagGroups(shown)
        #expect(groups.filter { $0.rough }.count == 3 && groups.filter { !$0.rough }.count == 2)
    }

    @Test("rule 1: a Vision box is added after the reader's own read, never in its place")
    func refinedReads() {
        let c = Clue(type: .house_number, text: "32", region: "box:0.82,0.34,0.05,0.06", confidence: 1, modelRegion: "r0c1/bottom-left")
        let s = shownClues([c])[0]
        let refined = Grid.readBox(c.region)!.rect, cell = Grid.readBox("r0c1/bottom-left")!.rect
        #expect(s.reads == [cell, refined])
        #expect(s.cellReads == [cell])
        // the unsnapped area is always still covered: a wrong snap can't uncover what the reader saw
        let unsnapped = shownClues([Clue(type: .house_number, text: "32", region: "r0c1/bottom-left", confidence: 1)])[0]
        #expect(Set(s.hideCells).isSuperset(of: unsnapped.hideCells))
    }

    @Test("toggling a clue adds or removes exactly its own cells")
    @MainActor func toggle() {
        let clues = [Clue(type: .house_number, text: "27", region: "box:0.40,0.40,0.06,0.07", confidence: 1),
                     Clue(type: .street_sign, text: "Larkspur Lane", region: "box:0.70,0.30,0.2,0.04", confidence: 1),
                     Clue(type: .landmark, text: "Old Town Hall", region: "top-left", confidence: 1)]
        let shown = shownClues(clues).filter { $0.n != nil }
        let m = AppModel()
        m.hidden = defaultHidden(shown)
        let num = shown.first { $0.text == "27" }!, street = shown.first { $0.text == "Larkspur Lane" }!, hall = shown.first { $0.text == "Old Town Hall" }!
        // the rough-only clue is pre-hidden with its bare whole-photo cell (within the 25 % budget)
        #expect(Set(hall.hideCells) == Set(Grid.rectCells(hall.rough!)))
        #expect(m.hidden == Set(num.hideCells + street.hideCells + hall.hideCells))
        m.toggle(num)
        #expect(!m.isHidden(num) && m.isHidden(street) && m.isHidden(hall))
        #expect(m.hidden == Set(street.hideCells + hall.hideCells))
        m.toggle(hall)
        #expect(m.hidden == Set(street.hideCells))
        m.undo(); m.undo()
        #expect(m.isHidden(num))
        #expect(m.undoStack.isEmpty)
    }

    @Test("brush: a press on the photo hides, a press on grey shows it again; a stroke fills gaps; one stroke = one undo")
    @MainActor func brushAndUndo() {
        let m = AppModel()
        m.brushSize = 8
        m.brushBegan(row: 10, col: 10)
        m.brushMoved(row: 10, col: 40)
        m.brushEnded()
        // one continuous strip 8 cells high from col 6 to col 44: no gaps between dabs
        #expect(m.hidden == Set(Grid.rectCells(Grid.Rect(r0: 6, c0: 6, r1: 14, c1: 44))))
        #expect(Grid.components(m.hidden).count == 1)
        m.brushBegan(row: 10, col: 20); m.brushEnded()   // started on grey: eraser
        #expect(!m.hidden.contains(Grid.index(10, 20)))
        m.undo()
        #expect(m.hidden.contains(Grid.index(10, 20)))
        m.undo()
        #expect(m.hidden.isEmpty)
    }

    @Test("Hide more after a re-check grows only the clues still readable, and adds where they were read again")
    @MainActor func hideMoreFlow() {
        let before = [Clue(type: .house_number, text: "27", region: "r0c0/bottom-right", confidence: 1),
                      Clue(type: .street_sign, text: "Larkspur Lane", region: "r0c1/right", confidence: 1)]
        let afterClues = [Clue(type: .street_sign, text: "Larkspur Lane", region: "box:0.72,0.36,0.2,0.04", confidence: 1)]
        let m = AppModel()
        m.before = analysis(before)
        m.after = analysis(afterClues)
        m.openFix()
        let shown = m.shownBefore.filter { $0.n != nil }
        let num = shown.first { $0.text == "27" }!
        var last = m.hidden.count
        for _ in 0..<4 {
            m.hideMore()
            #expect(m.hidden.count >= last)
            last = m.hidden.count
        }
        #expect(Set(num.hideCells) == Set(Grid.rectCells(Grid.hideRect(num.reads[0]))))
        #expect(!m.hidden.contains(Grid.index(num.reads[0].r0 - 4, num.reads[0].c0)))   // "27" was gone: not grown
        #expect(Grid.coverage(of: CGRect(x: 0.72, y: 0.36, width: 0.2, height: 0.04), by: m.hidden) == 1)
        #expect(Self.frac(m.hidden) < 0.25, "\(Self.frac(m.hidden))")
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
                     TextLocator.Line(text: "REVOLUČNÍ", box: CGRect(x: 0.815, y: 0.385, width: 0.05, height: 0.015)),
                     TextLocator.Line(text: "•1", box: CGRect(x: 0.88, y: 0.34, width: 0.02, height: 0.04))]
        let m = try #require(TextLocator.match(for: Clue(type: .house_number, text: "32", region: "", confidence: 1), in: lines))
        #expect(m.box == lines[0].box)
        // the street line printed under it on the same plate joins the block; the bus sign and the "•1" knob don't
        let block = TextLocator.signBlock(m.box, lines)
        #expect(block.maxY > 0.399 && block.maxX < 0.875 && block.minY > 0.3)
    }

    @Test("a partial match is marked part:, and plates only snap when they are sign-sized (not a door)")
    func partialAndPlates() throws {
        let lines = [TextLocator.Line(text: "PRIMARY", box: CGRect(x: 0.394, y: 0.69, width: 0.086, height: 0.023))]
        let clue = Clue(type: .school_crest, text: "St Aldwyn's Primary", region: "r1c0/top-right", confidence: 1)
        let m = try #require(TextLocator.match(for: clue, in: lines))
        #expect(m.coverage < 0.6)
        let rough = TextLocator.place([clue], TextLocator.Scan(lines: lines))[0]
        #expect(rough.region.hasPrefix("part:") && rough.modelRegion == "r1c0/top-right")
        let panel = CGRect(x: 0.366, y: 0.574, width: 0.154, height: 0.155), door = CGRect(x: 0.28, y: 0.05, width: 0.34, height: 0.63)
        let placed = TextLocator.place([clue], TextLocator.Scan(lines: lines, plates: [door, panel]))[0]
        #expect(placed.region.hasPrefix("sign:"))
        let r = try #require(Grid.exactBox(placed.region))
        #expect(abs(r.minX - panel.minX) < 0.001 && abs(r.height - panel.height) < 0.001)
    }

    @Test("rendered cells are flat grey inside, untouched outside, with no seam between runs")
    func render() throws {
        let ctx = CGContext(data: nil, width: 200, height: 100, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        ctx.setFillColor(CGColor(srgbRed: 1, green: 0, blue: 0, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: 200, height: 100))
        let hidden = Set(Grid.rectCells(Grid.Rect(r0: 48, c0: 48, r1: 68, c1: 68)))
        let out = try #require(Hide.render(ctx.makeImage()!, hidden: hidden))
        let t = HideTests()
        for (x, y) in [(110, 55), (101, 50), (140, 70)] {
            let (r, g, b) = t.pixel(out, x, y)
            #expect(abs(r - 0x5f) <= 2 && abs(g - 0x63) <= 2 && abs(b - 0x61) <= 2, "\(x),\(y)")
        }
        #expect(t.pixel(out, 60, 20).0 > 240)
        #expect(t.pixel(out, 150, 60).0 > 240)
    }
}
