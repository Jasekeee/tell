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

/// Coordinates printed on the photo are the strongest clue of all: they stay on the device (never sent), so the
/// stranger can't use them, but the photo still gives the place away. They always count and block "Safe to post".
func isStrong(_ c: Clue) -> Bool {
    if CoordinateGuard.looksLikeCoordinates(c.text) { return true }
    return (STRONG_TYPES.contains(c.type) || c.isVisionFallback) && c.confidence >= TellSettings.strongMinConfidence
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
    var sent: Bool { members.contains { $0.isSendable && !CoordinateGuard.looksLikeCoordinates($0.text) } }
}

let COORDINATES_WHY = "Map coordinates printed on the photo: they point at the exact place. Kept on this device, never sent to the stranger"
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
        // ...or into another reading of the same words (model "REVOLÜN!" and Vision "REVOLUENI")
        if let gi = groups.firstIndex(where: { !isNewClue(c, [$0[0]]) || sameWords(c.text, $0[0].text) }) { groups[gi].append(c) } else { groups.append([c]) }
    }
    var out: [ShownClue] = groups.enumerated().map { i, g in
        // closer-look (tile) reads have a 4x finer position than whole-photo reads: prefer them
        // exact on-device text boxes beat closer-look cells, which beat whole-photo cells
        let exact = g.filter { $0.region.hasPrefix("box:") }
        let precise = g.filter { $0.region.contains("/") }
        let placed = !exact.isEmpty ? exact : !precise.isEmpty ? precise : g
        let cells = Array(Set(placed.flatMap { Grid.clueCells($0.region) })).sorted()
        let reason = reasoning.first { !$0.clue.isEmpty && ($0.clue.contains(g[0].text) || g[0].text.contains($0.clue)) }
        let sent = g.contains { $0.isSendable && !CoordinateGuard.looksLikeCoordinates($0.text) }
        let why = CoordinateGuard.looksLikeCoordinates(g[0].text) ? COORDINATES_WHY
            : !sent ? NOT_SENT_WHY : (reason?.inference).flatMap { $0.isEmpty ? nil : $0 } ?? whyText(g[0].type)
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

// ---------- what may look safe (one place, tested) ----------
/// "Safe to post" needs all of: nothing strong left on the device, a far guess (or none) with GPS, the CLOUD stranger
/// (the on-device fallback is a weaker test), and a complete read (a part that failed to read proves nothing).
func safeToPost(_ after: Analysis, remaining: Int) -> Bool {
    remaining == 0 && after.attack.isFar != false && !after.attack.onDevice && !after.incomplete && after.withheld == 0
}

/// The green "far away" / "no guess" / "no clues" look. Never for the on-device stranger or an incomplete read.
func looksSafe(_ a: Attack, incomplete: Bool) -> Bool { !a.onDevice && !incomplete }

/// Two readings of the same words? Folded forms within 2 edits, or most tokens shared ("REVOLÜN!" / "REVOLUENI").
func sameWords(_ a: String, _ b: String) -> Bool {
    let ka = TextLocator.key(a), kb = TextLocator.key(b)
    guard !ka.isEmpty, !kb.isEmpty else { return false }
    if ka == kb { return true }
    if min(ka.count, kb.count) >= 4 && editDistance(ka, kb, limit: 2) <= 2 { return true }
    let ta = Set(TextLocator.tokens(a)), tb = Set(TextLocator.tokens(b))
    guard !ta.isEmpty, !tb.isEmpty else { return false }
    return Double(ta.intersection(tb).count) / Double(min(ta.count, tb.count)) >= 0.6 && ta.intersection(tb).contains { $0.count >= 3 }
}

/// Levenshtein distance, stopping early above `limit`.
func editDistance(_ a: String, _ b: String, limit: Int) -> Int {
    let x = Array(a), y = Array(b)
    if abs(x.count - y.count) > limit { return limit + 1 }
    var prev = Array(0...y.count)
    for i in 1...max(1, x.count) where !x.isEmpty {
        var cur = [i] + Array(repeating: 0, count: y.count)
        for j in 1...max(1, y.count) where !y.isEmpty {
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] == y[j - 1] ? 0 : 1))
        }
        if cur.min()! > limit { return limit + 1 }
        prev = cur
    }
    return prev[y.count]
}

/// The result-screen number of a clue line that was sent, so the proof page's "exactly as sent" list uses the same
/// numbers as the photo tags (mirrors the web's `shownNumber`). nil = no numbered clue on the result screen says this.
func shownNumber(_ sent: Clue, _ shown: [ShownClue]) -> Int? {
    func same(_ a: Clue, _ b: Clue) -> Bool { !isNewClue(a, [b]) || !isNewClue(b, [a]) }
    let exact = shown.first { $0.n != nil && $0.members.contains { $0.text == sent.text && $0.type == sent.type } }
    return (exact ?? shown.first { $0.n != nil && $0.members.contains { same($0, sent) } })?.n
}
