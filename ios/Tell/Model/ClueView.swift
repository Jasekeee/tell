import Foundation

/// Product settings. Mirrors the defaults in src/app/settings.ts. Nothing here can change WHERE
/// things run: pixels stay on the device and the cloud gets clue text only.
enum TellSettings {
    /// "Safe to post" needs the measured guess at least this far away (with GPS).
    static let safeDistanceM: Double = 5_000
    /// A clue counts as strong from this confidence.
    static let strongMinConfidence: Double = 0.5
    /// Re-run the stranger test when the closer look finds new strong clues.
    static let retestOnNewClues = true
}

// ---------- clue strength (mirrors src/app/engine.ts) ----------
let STRONG_TYPES: Set<ClueType> = [.house_number, .street_sign, .shop_sign, .school_crest, .landmark, .license_plate]

func isStrong(_ c: Clue) -> Bool {
    (STRONG_TYPES.contains(c.type) || c.isVisionFallback) && c.confidence >= TellSettings.strongMinConfidence
        && c.text.range(of: "unreadable|illegible", options: [.regularExpression, .caseInsensitive]) == nil
}

private func tokens(_ s: String) -> [String] {
    s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil)
        .lowercased()
        .split(whereSeparator: { !($0.isLetter || $0.isNumber) })
        .map(String.init)
}

/// True if `c` says something the earlier clues did not already say.
func isNewClue(_ c: Clue, _ seen: [Clue]) -> Bool {
    let t = tokens(c.text)
    let joined = t.joined()
    return !seen.contains { s in
        let st = tokens(s.text)
        if joined.count < 4 { return t.allSatisfy { st.contains($0) } }
        let sj = st.joined()
        return sj.contains(joined) || (joined.contains(sj) && sj.count >= 4)
    }
}

// ---------- what the screens show (mirrors src/app/clueview.ts) ----------
struct ShownClue: Identifiable, Hashable {
    var id: String
    /// Number tag on the photo; nil = low risk (not tagged).
    var n: Int?
    var text: String
    var type: ClueType
    var members: [Clue]
    var cells: [Int]
    var hideCells: [Int]
    var why: String
    /// false = text found on this device that was NOT sent to the stranger (a Vision fallback line).
    var sent: Bool { members.contains(where: \.isSendable) }
}

let NOT_SENT_WHY = "Found on this device, not sent. Hide it if it’s private"

func typeName(_ t: ClueType) -> String {
    switch t {
    case .house_number: "House number"
    case .street_sign: "Street sign"
    case .school_crest: "School name"
    case .shop_sign: "Sign"
    case .landmark: "Landmark"
    case .license_plate: "Number plate"
    case .architecture: "Building"
    case .vegetation: "Plants"
    case .window_view: "Window view"
    case .other: "Detail"
    }
}

func whyText(_ t: ClueType) -> String {
    switch t {
    case .house_number: "Narrows a street down to one door"
    case .street_sign: "Names the street"
    case .school_crest: "Names a school, and schools are easy to look up"
    case .shop_sign: "Names a place that can be looked up"
    case .landmark: "A place that can be looked up"
    case .license_plate: "Can point to a region"
    case .architecture, .vegetation: "Common detail, says little on its own"
    case .window_view: "Can help match a view"
    case .other: "Says little on its own"
    }
}

func shownClues(_ clues: [Clue], reasoning: [Reasoning] = []) -> [ShownClue] {
    let strong = clues.filter(isStrong).enumerated()
        .sorted { $0.element.text.count != $1.element.text.count ? $0.element.text.count > $1.element.text.count : $0.offset < $1.offset }
        .map(\.element)
    var groups: [[Clue]] = []
    for c in strong {
        // fold a clue into a longer one that already says the same thing
        if let gi = groups.firstIndex(where: { !isNewClue(c, [$0[0]]) }) { groups[gi].append(c) } else { groups.append([c]) }
    }
    var out: [ShownClue] = groups.enumerated().map { i, g in
        // closer-look (tile) reads have a 4x finer position than whole-photo reads: prefer them
        // exact on-device text boxes beat closer-look cells, which beat whole-photo cells
        let exact = g.filter { $0.region.hasPrefix("box:") }
        let precise = g.filter { $0.region.contains("/") }
        let placed = !exact.isEmpty ? exact : !precise.isEmpty ? precise : g
        let cells = Array(Set(placed.flatMap { Grid.clueCells($0.region) })).sorted()
        let reason = reasoning.first { !$0.clue.isEmpty && ($0.clue.contains(g[0].text) || g[0].text.contains($0.clue)) }
        let sent = g.contains(where: \.isSendable)
        let why = !sent ? NOT_SENT_WHY : (reason?.inference).flatMap { $0.isEmpty ? nil : $0 } ?? whyText(g[0].type)
        return ShownClue(id: "s\(i)", n: i + 1, text: g[0].text, type: g[0].type, members: g, cells: cells,
                         hideCells: Grid.fillBox(Array(Set(placed.flatMap(Grid.defaultHideCells))).sorted()), why: why)
    }
    // shortest numbers for the most specific things: house numbers and street names first
    let order: [ClueType] = [.house_number, .street_sign, .school_crest, .shop_sign, .landmark, .license_plate]
    out = out.enumerated().sorted {
        let a = order.firstIndex(of: $0.element.type) ?? 99, b = order.firstIndex(of: $1.element.type) ?? 99
        return a != b ? a < b : $0.offset < $1.offset
    }.map(\.element)
    for i in out.indices { out[i].n = i + 1 }
    let weak = clues.filter { !isStrong($0) }.prefix(4).enumerated().map { i, c in
        ShownClue(id: "w\(i)", n: nil, text: c.text, type: c.type, members: [c], cells: Grid.clueCells(c.region), hideCells: [], why: whyText(c.type))
    }
    return out + weak
}

struct TagGroup: Hashable {
    var box: CGRect
    var nums: [Int]
    /// true = tags at the box's top-right instead of top-left
    var atRight: Bool
}

func tagGroups(_ shown: [ShownClue]) -> [TagGroup] {
    var groups: [TagGroup] = []
    for c in shown {
        guard let n = c.n, let box = Grid.box(c.cells) else { continue }
        if let gi = groups.firstIndex(where: { $0.box == box }) { groups[gi].nums.append(n) } else { groups.append(TagGroup(box: box, nums: [n], atRight: false)) }
    }
    func near(_ a: CGRect, _ b: CGRect) -> Bool { abs(a.minX - b.minX) < 0.07 && abs(a.minY - b.minY) < 0.07 }
    for i in groups.indices {
        let g = groups[i]
        if let clash = groups.first(where: { $0 != g && !$0.atRight && near($0.box, g.box) }),
           g.box.width * g.box.height <= clash.box.width * clash.box.height {
            groups[i].atRight = true
        }
    }
    return groups
}

/// Which earlier clues the re-check could still read.
func stillReadable(_ before: [ShownClue], _ afterClues: [Clue]) -> Set<String> {
    let strongAfter = afterClues.filter(isStrong)
    return Set(before.filter { $0.n != nil && $0.members.contains { !isNewClue($0, strongAfter) } }.map(\.id))
}
