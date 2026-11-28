import CoreGraphics
import Foundation

/// Where a clue is on the photo, and what "Hide" covers. Spec: docs/hide-spec.md (golden cases: src/app/hide-cases.json,
/// copied to TellTests and checked by HideSpecTests). Mirrors src/app/regions.ts.
///
/// The photo is a GRID x GRID mask of cells (row-major index = row * GRID + col), cells stretched to the photo's aspect.
/// - A whole-photo read ("top-left" … "bottom-right") is 1/3 of the photo per side: too rough to hide by default. It is only
///   drawn as a dashed "roughly here" box and the user brushes over it.
/// - A closer-look read ("r{0,1}c{0,1}/{3x3 cell}") is 1/6 per side: that box is hidden, plus PAD of its size on every side.
/// - On iOS, Vision on the device can give a better box ("box:"/"sign:"/"part:" + fractions, see TextLocator): it takes the
///   place of a closer-look read and gets the same padding (spec section 4).
/// "Hide more" grows each still-readable area by STEP cells per side, up to MAX_SIDE. Areas are never bounding-boxed together.
enum Grid {
    static let size = 96
    static let pad = 0.18
    static let step = 4
    static let maxSide = 32
    private static let third = size / 3, sixth = size / 6

    static func index(_ row: Int, _ col: Int) -> Int { row * size + col }
    static func rc(_ i: Int) -> (row: Int, col: Int) { (i / size, i % size) }

    /// A box in cells: rows r0..<r1, columns c0..<c1 (end-exclusive). Not clipped unless said so.
    struct Rect: Hashable, Sendable, CustomStringConvertible {
        var r0, c0, r1, c1: Int
        var description: String { "[\(r0),\(c0),\(r1),\(c1)]" }
        var array: [Int] { [r0, c0, r1, c1] }
        func overlaps(_ o: Rect) -> Bool { r0 < o.r1 && o.r0 < r1 && c0 < o.c1 && o.c0 < c1 }
        /// As fractions 0...1 of the photo.
        var unit: CGRect { CGRect(x: CGFloat(c0) / CGFloat(size), y: CGFloat(r0) / CGFloat(size), width: CGFloat(c1 - c0) / CGFloat(size), height: CGFloat(r1 - r0) / CGFloat(size)) }
    }

    enum Quality: String, Sendable { case fine, coarse }

    /// Where the reader says it read a clue. Unknown region → nil (listed, not drawn on the photo).
    static func readBox(_ region: String) -> (rect: Rect, quality: Quality)? {
        if let b = exactBox(region) { return (cells(of: b), .fine) }
        if let m = region.wholeMatch(of: /r([01])c([01])\/(.+)/) {
            guard let k = REGIONS.firstIndex(of: String(m.3)) else { return nil }
            let r0 = (Int(m.1)! * 3 + k / 3) * sixth, c0 = (Int(m.2)! * 3 + k % 3) * sixth
            return (Rect(r0: r0, c0: c0, r1: r0 + sixth, c1: c0 + sixth), .fine)
        }
        guard let k = REGIONS.firstIndex(of: region) else { return nil }
        let r0 = (k / 3) * third, c0 = (k % 3) * third
        return (Rect(r0: r0, c0: c0, r1: r0 + third, c1: c0 + third), .coarse)
    }

    /// The smallest cell rect that holds a fractional box.
    static func cells(of b: CGRect) -> Rect {
        let s = CGFloat(size), eps: CGFloat = 1e-6
        let r0 = max(0, min(size - 1, Int(floor(b.minY * s + eps)))), c0 = max(0, min(size - 1, Int(floor(b.minX * s + eps))))
        return Rect(r0: r0, c0: c0, r1: max(r0 + 1, min(size, Int(ceil(b.maxY * s - eps)))), c1: max(c0 + 1, min(size, Int(ceil(b.maxX * s - eps)))))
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

    /// Where a region is, as fractions 0...1: the exact box, or the reader's cell. nil = unknown.
    static func rect(_ region: String) -> CGRect? {
        if let b = exactBox(region) { return b.intersection(CGRect(x: 0, y: 0, width: 1, height: 1)) }
        return readBox(region)?.rect.unit
    }

    /// Every cell of a rect, clipped to the photo.
    static func rectCells(_ r: Rect) -> [Int] {
        var out: [Int] = []
        for row in max(0, r.r0)..<max(max(0, r.r0), min(size, r.r1)) {
            for col in max(0, r.c0)..<max(max(0, r.c0), min(size, r.c1)) { out.append(index(row, col)) }
        }
        return out
    }

    /// The read cells of a region (where the reader said it is).
    static func clueCells(_ region: String) -> [Int] { readBox(region).map { rectCells($0.rect) } ?? [] }

    // ---------- hideRect (spec section 3) ----------
    /// Round half away from zero, like JS Math.round for positive numbers.
    private static func padOf(_ n: Int) -> Int { max(1, Int((pad * Double(n)).rounded(.toNearestOrAwayFromZero))) }
    private static func sideAt(_ n: Int, _ s: Int) -> Int {
        let padded = n + 2 * padOf(n)
        return max(padded, min(maxSide, padded + 2 * step * s))
    }
    private static func growSpan(_ a0: Int, _ a1: Int, _ total: Int) -> (Int, Int) {
        let extra = total - (a1 - a0)
        let before = Int(floor(Double(extra) / 2))
        return (max(0, a0 - before), min(size, a1 + (extra - before)))
    }

    /// The area hidden for one fine read: its box + PAD on each side (+ STEP per "Hide more" step), clipped to the photo.
    static func hideRect(_ read: Rect, step s: Int = 0) -> Rect {
        let (r0, r1) = growSpan(read.r0, read.r1, sideAt(read.r1 - read.r0, s))
        let (c0, c1) = growSpan(read.c0, read.c1, sideAt(read.c1 - read.c0, s))
        return Rect(r0: r0, c0: c0, r1: r1, c1: c1)
    }

    /// How far "Hide more" has already grown the area of `read` inside `hidden`: the largest fully hidden step, or -1.
    /// Derived from the mask, so the user's own brushing counts.
    static func stepOf(_ read: Rect, _ hidden: Set<Int>) -> Int {
        var s = -1
        for k in 0..<64 {
            guard rectCells(hideRect(read, step: k)).allSatisfy(hidden.contains) else { break }
            s = k
            if k > 0 && hideRect(read, step: k) == hideRect(read, step: k - 1) { break } // reached MAX_SIDE
        }
        return s
    }

    /// The area "Hide more" adds for one read: one step past what is already hidden around it.
    static func growRect(_ read: Rect, _ hidden: Set<Int>) -> Rect { hideRect(read, step: stepOf(read, hidden) + 1) }

    /// A square brush of `size` cells centred on (row, col). Not clipped (rectCells clips when painting).
    static func brushRect(_ row: Int, _ col: Int, _ n: Int) -> Rect {
        let r0 = row - n / 2, c0 = col - n / 2
        return Rect(r0: r0, c0: c0, r1: r0 + n, c1: c0 + n)
    }

    /// Connected groups of cells (4-neighbour), for one "Hidden" label per group and one outline per area.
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

    /// Bounding rect of some cells.
    static func cellsRect(_ cells: [Int]) -> Rect? {
        guard !cells.isEmpty else { return nil }
        var r0 = size, r1 = -1, c0 = size, c1 = -1
        for i in cells {
            let (row, col) = rc(i)
            r0 = min(r0, row); r1 = max(r1, row); c0 = min(c0, col); c1 = max(c1, col)
        }
        return Rect(r0: r0, c0: c0, r1: r1 + 1, c1: c1 + 1)
    }

    /// Horizontal runs of hidden cells per row, (row, c0, c1) end-exclusive: for painting and drawing without seams.
    static func rowRuns(_ cells: Set<Int>) -> [(row: Int, c0: Int, c1: Int)] {
        var out: [(row: Int, c0: Int, c1: Int)] = []
        for row in 0..<size {
            var start = -1
            for col in 0...size {
                let on = col < size && cells.contains(index(row, col))
                if on && start < 0 { start = col } else if !on && start >= 0 { out.append((row, start, col)); start = -1 }
            }
        }
        return out
    }

    // ---------- tidy shapes (hide-spec section 3) ----------
    /// A tidy area may add at most this share over the pieces it replaces (clean rectangles, at most 30 % more).
    static let tidyMax = 0.3
    /// The default mask (all clues) never grows past this share of the photo by tidying.
    static let defaultMax = 0.25

    /// Each 4-connected group of cells becomes its bounding rectangle when that adds at most `tidyMax` (an L or a step under
    /// a sign); otherwise the group stays as it is. Separate groups are never joined, and nothing is ever removed.
    static func tidyCells(_ cells: some Sequence<Int>) -> [Int] {
        var out = Set<Int>()
        for comp in components(Set(cells)) {
            guard let r = cellsRect(comp) else { continue }
            let box = (r.r1 - r.r0) * (r.c1 - r.c0)
            out.formUnion(Double(box) <= Double(comp.count) * (1 + tidyMax) ? rectCells(r) : comp)
        }
        return out.sorted()
    }

    /// The hide cells of one clue: the union of its areas, tidied.
    static func areaCells(_ rects: [Rect]) -> [Int] { tidyCells(rects.flatMap(rectCells)) }

    /// Clean shapes within a budget: each clue's tidy shape is accepted in order of fewest added cells (ties: lower index)
    /// while the union of all clues' cells stays <= `defaultMax` of the photo; otherwise that clue keeps its raw cells.
    static func tidyWithin(_ raw: [[Int]]) -> [[Int]] {
        let tidy = raw.map { tidyCells($0) }
        var pick = raw
        let order = raw.indices.sorted { a, b in
            let da = tidy[a].count - raw[a].count, db = tidy[b].count - raw[b].count
            return da != db ? da < db : a < b
        }
        for k in order where tidy[k].count != raw[k].count {
            let prev = pick[k]
            pick[k] = tidy[k]
            if Double(Set(pick.joined()).count) > defaultMax * Double(size * size) { pick[k] = prev }
        }
        return pick
    }

    /// Share of the photo that is hidden, 0...1.
    static func fraction(_ cells: Set<Int>) -> Double { Double(cells.count) / Double(size * size) }

    /// Share of a fractional box that is hidden (the dev stand-in uses it to decide what is still "seen").
    static func coverage(of b: CGRect, by hidden: Set<Int>) -> Double {
        let cs = rectCells(cells(of: b))
        return cs.isEmpty ? 0 : Double(cs.filter(hidden.contains).count) / Double(cs.count)
    }
}
