import CoreGraphics
import Foundation

/// Clue regions → cells of a 12x12 grid over the photo. Mirrors src/app/regions.ts.
/// Full-image clues come on a 3x3 grid (each cell = a 4x4 block here).
/// Closer-look clues come as "r{row}c{col}/{3x3 cell}" inside one quarter (each = a 2x2 block here).
enum Grid {
    static let size = 12

    static func index(_ row: Int, _ col: Int) -> Int { row * size + col }
    static func rc(_ i: Int) -> (row: Int, col: Int) { (i / size, i % size) }

    private static func block(_ r0: Int, _ c0: Int, _ n: Int) -> [Int] {
        var out: [Int] = []
        for r in r0..<(r0 + n) { for c in c0..<(c0 + n) { out.append(index(r, c)) } }
        return out
    }

    /// The 12x12 cells a clue's region covers. Unknown region → [] (listed, not drawn).
    static func clueCells(_ region: String) -> [Int] {
        if let b = exactBox(region) { return cells(in: b) }
        if let m = region.wholeMatch(of: /r([01])c([01])\/(.+)/) {
            guard let k = REGIONS.firstIndex(of: String(m.3)) else { return [] }
            let tr = Int(m.1)!, tc = Int(m.2)!
            return block((tr * 3 + k / 3) * 2, (tc * 3 + k % 3) * 2, 2)
        }
        guard let k = REGIONS.firstIndex(of: region) else { return [] }
        return block((k / 3) * 4, (k % 3) * 4, 4)
    }

    static func dilate(_ cells: some Sequence<Int>, _ dr: Int, _ dc: Int) -> [Int] {
        var out = Set<Int>()
        for i in cells {
            let (row, col) = rc(i)
            for r in (row - dr)...(row + dr) {
                for c in (col - dc)...(col + dc) where r >= 0 && r < size && c >= 0 && c < size {
                    out.insert(index(r, c))
                }
            }
        }
        return out.sorted()
    }

    /// A precise on-device region ("box:", "sign:" or "part:" + "x,y,w,h", fractions, top-left origin; see TextLocator).
    static func exactBox(_ region: String) -> CGRect? {
        guard let colon = region.firstIndex(of: ":"), ["box", "sign", "part"].contains(region[..<colon]) else { return nil }
        let v = region[region.index(after: colon)...].split(separator: ",").compactMap { Double($0) }
        guard v.count == 4, v[2] > 0, v[3] > 0 else { return nil }
        return CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
    }

    static func regionString(_ kind: String, _ b: CGRect) -> String {
        String(format: "\(kind):%.4f,%.4f,%.4f,%.4f", b.minX, b.minY, b.width, b.height)
    }

    /// Where a region is, as a rectangle (fractions 0...1): the exact box, or the model's grid cell.
    static func rect(_ region: String) -> CGRect? {
        if let b = exactBox(region) { return b.intersection(unit) }
        return box(clueCells(region))
    }

    static let unit = CGRect(x: 0, y: 0, width: 1, height: 1)

    /// One 12x12 cell as a rectangle.
    static func cellRect(_ i: Int) -> CGRect {
        let (row, col) = rc(i), s = CGFloat(size)
        return CGRect(x: CGFloat(col) / s, y: CGFloat(row) / s, width: 1 / s, height: 1 / s)
    }

    /// Every cell the (normalized) rectangle touches.
    static func cells(in b: CGRect) -> [Int] {
        let s = CGFloat(size), eps: CGFloat = 0.0001
        let c0 = max(0, Int(floor(b.minX * s))), c1 = min(size - 1, Int(floor((b.maxX - eps) * s)))
        let r0 = max(0, Int(floor(b.minY * s))), r1 = min(size - 1, Int(floor((b.maxY - eps) * s)))
        guard c0 <= c1, r0 <= r1 else { return [] }
        var out: [Int] = []
        for r in r0...r1 { for c in c0...c1 { out.append(index(r, c)) } }
        return out
    }

    /// Connected groups of cells (4-neighbour), for one "Hidden" label per group.
    static func components(_ cells: Set<Int>) -> [[Int]] {
        var seen = Set<Int>()
        var out: [[Int]] = []
        for start in cells.sorted() where !seen.contains(start) {
            var comp: [Int] = []
            var stack = [start]
            seen.insert(start)
            while let i = stack.popLast() {
                comp.append(i)
                let (row, col) = rc(i)
                for (r, c) in [(row - 1, col), (row + 1, col), (row, col - 1), (row, col + 1)] {
                    let j = index(r, c)
                    if r >= 0 && r < size && c >= 0 && c < size && cells.contains(j) && !seen.contains(j) {
                        seen.insert(j)
                        stack.append(j)
                    }
                }
            }
            out.append(comp)
        }
        return out
    }

    /// Bounding box in fractions 0...1.
    static func box(_ cells: [Int]) -> CGRect? {
        guard !cells.isEmpty else { return nil }
        let rs = cells.map { rc($0).row }, cs = cells.map { rc($0).col }
        let r0 = rs.min()!, r1 = rs.max()!, c0 = cs.min()!, c1 = cs.max()!
        let s = CGFloat(size)
        return CGRect(x: CGFloat(c0) / s, y: CGFloat(r0) / s, width: CGFloat(c1 - c0 + 1) / s, height: CGFloat(r1 - r0 + 1) / s)
    }
}

/// How sure Tell is that a clue's default hide area covers it.
enum HideFit: String, Sendable {
    /// Vision found the words (and often the sign around them) on this device.
    case exact
    /// The model's closer-look cell (1/6 of the photo each way), or only part of the words were found.
    case rough
    /// Only a whole-photo cell (1/3 each way) or nothing: too coarse to hide by default. The user brushes over it.
    case none
}

/// Hide areas for clues: the clue's own box plus a little padding. Never a grid-snapped or bounding-boxed blob.
enum HideBox {
    /// Padding on each side, as a share of the box's own size (about 18% in total), plus a margin of the text height
    /// for letters Vision's box clips.
    static let pad: CGFloat = 0.09
    static let textMargin: CGFloat = 0.1
    /// A model cell is only roughly where the clue is: 18% of the cell's size on each side (same as the web).
    static let cellPad: CGFloat = 0.18
    /// A snapped sign plate only gets a thin rim.
    static let plateRim: CGFloat = 0.03
    /// "Hide more" grows an area at most this many times, each step by this share of its size on each side.
    static let maxGrowSteps = 2
    static let growShare: CGFloat = 0.25
    /// ...and never past this share of the photo for one clue.
    static let maxClueShare: Double = 0.15

    static func padded(_ b: CGRect, share: CGFloat, margin: CGFloat = 0) -> CGRect {
        let m = min(b.width, b.height) * margin
        return b.insetBy(dx: -(b.width * share + m), dy: -(b.height * share + m)).intersection(Grid.unit)
    }

    /// The area hidden by default for one clue region, and how sure Tell is that it covers the clue.
    static func area(_ region: String) -> (rect: CGRect?, fit: HideFit) {
        if let b = Grid.exactBox(region) {
            if region.hasPrefix("sign:") { return (padded(b, share: plateRim), .exact) }
            if region.hasPrefix("part:") { return (padded(b, share: 0.2, margin: 0.3), .rough) }
            return (padded(b, share: pad, margin: textMargin), .exact)
        }
        // a closer-look cell: 18% of its size on each side, like the web (hide-cases.json "pad": 0.18)
        if region.contains("/"), let r = Grid.rect(region) { return (padded(r, share: cellPad), .rough) }
        return (nil, .none)
    }

    /// A whole-photo cell: hidden only if the user ticks the clue (it is a third of the photo each way).
    static func roughArea(_ region: String) -> CGRect? {
        Grid.exactBox(region) == nil && !region.contains("/") ? Grid.rect(region) : nil
    }

    /// One "Hide more" step for a clue's original areas. nil = already as big as it may get.
    static func grown(_ original: [CGRect], step: Int) -> [CGRect]? {
        guard step <= maxGrowSteps, !original.isEmpty else { return nil }
        let out = original.map { padded($0, share: growShare * CGFloat(step)) }
        let before = HideMask.coverage(of: Grid.unit, by: original)
        let now = HideMask.coverage(of: Grid.unit, by: out)
        return now <= max(maxClueShare, before) ? out : nil
    }

    /// Drops rectangles that sit inside another one.
    static func dedupe(_ rects: [CGRect]) -> [CGRect] {
        var out: [CGRect] = []
        for r in rects.sorted(by: { TextLocator.area($0) > TextLocator.area($1) }) where !out.contains(where: { $0.insetBy(dx: -0.002, dy: -0.002).contains(r) }) {
            out.append(r)
        }
        return out
    }
}

/// What is hidden on the photo: the areas of the clues the user chose, plus cells brushed by hand.
struct HideMask: Equatable, Sendable {
    /// ShownClue.id → its hidden areas (fractions 0...1, top-left origin).
    var clues: [String: [CGRect]] = [:]
    /// 12x12 cells brushed by hand.
    var cells: Set<Int> = []

    var isEmpty: Bool { clues.values.allSatisfy(\.isEmpty) && cells.isEmpty }
    var rects: [CGRect] { clues.keys.sorted().flatMap { clues[$0] ?? [] } + cells.sorted().map(Grid.cellRect) }

    func hides(_ id: String) -> Bool { !(clues[id] ?? []).isEmpty }

    /// Separate hidden patches (touching rectangles count as one), largest rectangle first in each.
    var patches: [[CGRect]] {
        let rs = rects
        var parent = Array(rs.indices)
        func find(_ i: Int) -> Int { var i = i; while parent[i] != i { i = parent[i] }; return i }
        for i in rs.indices { for j in rs.indices where j > i && rs[i].insetBy(dx: -0.001, dy: -0.001).intersects(rs[j]) { parent[find(j)] = find(i) } }
        return Dictionary(grouping: rs.indices, by: find).values
            .map { $0.map { rs[$0] }.sorted { TextLocator.area($0) > TextLocator.area($1) } }
            .sorted { ($0[0].minY, $0[0].minX) < ($1[0].minY, $1[0].minX) }
    }

    /// Share of the whole photo that is hidden (0...1).
    var fraction: Double { Self.coverage(of: Grid.unit, by: rects) }

    /// Share of `r` covered by `rects`, sampled on a 200x200 grid (exact enough for tests and for the dev stand-in).
    static func coverage(of r: CGRect, by rects: [CGRect]) -> Double {
        guard r.width > 0, r.height > 0, !rects.isEmpty else { return 0 }
        let n = 200
        var hit = 0
        for yi in 0..<n {
            let y = r.minY + (CGFloat(yi) + 0.5) / CGFloat(n) * r.height
            let row = rects.filter { $0.minY <= y && y < $0.maxY }
            guard !row.isEmpty else { continue }
            for xi in 0..<n {
                let x = r.minX + (CGFloat(xi) + 0.5) / CGFloat(n) * r.width
                if row.contains(where: { $0.minX <= x && x < $0.maxX }) { hit += 1 }
            }
        }
        return Double(hit) / Double(n * n)
    }
}
