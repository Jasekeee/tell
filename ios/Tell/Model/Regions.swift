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

    /// An exact on-device text box ("box:x,y,w,h", fractions, top-left origin; see TextLocator).
    static func exactBox(_ region: String) -> CGRect? {
        guard region.hasPrefix("box:") else { return nil }
        let v = region.dropFirst(4).split(separator: ",").compactMap { Double($0) }
        guard v.count == 4, v[2] > 0, v[3] > 0 else { return nil }
        return CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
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

    /// Cells to hide by default: the clue's cells plus a margin; wide things get extra margin sideways.
    /// An exact text box only gets a thin margin (the plate or sign around the letters).
    static func defaultHideCells(_ c: Clue) -> [Int] {
        if let b = exactBox(c.region) {
            let padX = max(0.015, b.width * 0.08), padY = max(0.015, b.height * 0.35)
            return cells(in: b.insetBy(dx: -padX, dy: -padY))
        }
        let wide: Set<ClueType> = [.street_sign, .shop_sign, .license_plate]
        return dilate(clueCells(c.region), 1, wide.contains(c.type) ? 2 : 1)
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

    /// Every cell inside the bounding box: no holes for the original to show through.
    static func fillBox(_ cells: [Int]) -> [Int] {
        guard !cells.isEmpty else { return [] }
        let rs = cells.map { rc($0).row }, cs = cells.map { rc($0).col }
        var out: [Int] = []
        for r in rs.min()!...rs.max()! { for c in cs.min()!...cs.max()! { out.append(index(r, c)) } }
        return out
    }
}
