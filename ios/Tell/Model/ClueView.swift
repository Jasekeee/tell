import CoreGraphics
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
    return (STRONG_TYPES.contains(displayType(c)) || c.isVisionFallback) && c.confidence >= TellSettings.strongMinConfidence
        && c.text.range(of: "unreadable|illegible", options: [.regularExpression, .caseInsensitive]) == nil
}

/// Same as the web's `norm` + `tokens` (src/app/engine.ts): NFD, combining marks removed, lower case, split on anything
/// that isn't a letter or a number. NFD also splits Hangul syllables into jamo, as on the web.
private func tokens(_ s: String) -> [String] {
    let scalars = s.decomposedStringWithCanonicalMapping.unicodeScalars.filter { u in
        switch u.properties.generalCategory { case .nonspacingMark, .spacingMark, .enclosingMark: false; default: true }
    }
    return String(String.UnicodeScalarView(scalars)).lowercased()
        .split(whereSeparator: { !($0.isLetter || $0.isNumber) })
        .map(String.init)
}

/// Lengths as the web counts them (UTF-16 units of the NFD form), so "스타벅" counts as 7 like in JavaScript.
private func jsLength(_ s: String) -> Int { s.utf16.count }

/// One text's words all appear in the other's, either way round ("32 REVOLUCI" and "32"). The side whose words must all
/// appear has to join to at least 2 characters (a lone "S" folds nothing). Mirrors `sameWords` in src/app/clueview.ts
/// (iOS's own `sameWords` below is a different, fuzzier test for Vision duplicates).
func wordsInside(_ a: String, _ b: String) -> Bool {
    let A = Set(tokens(a)), B = Set(tokens(b))
    guard !A.isEmpty, !B.isEmpty else { return false }
    let inside = { (x: Set<String>, y: Set<String>) in jsLength(x.joined()) >= 2 && x.isSubset(of: y) }
    return inside(A, B) || inside(B, A)
}

/// True if `c` says something the earlier clues did not already say. Mirrors isNewClue in src/app/engine.ts.
func isNewClue(_ c: Clue, _ seen: [Clue]) -> Bool {
    let t = tokens(c.text)
    let joined = t.joined()
    return !seen.contains { s in
        let st = tokens(s.text)
        let sj = st.joined()
        // short: every word already said, or the same characters split differently ("92 a" and "92a")
        if jsLength(joined) < 4 { return t.allSatisfy { st.contains($0) } || joined == sj }
        return sj.contains(joined) || (joined.contains(sj) && jsLength(sj) >= 4)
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
    /// Read boxes used for hiding (closer-look cells, or Vision's better box on this device): one area each,
    /// never merged into one bounding box.
    var reads: [Grid.Rect]
    /// The reader's own closer-look cells of members Vision re-placed: "Hide more" grows these too.
    var cellReads: [Grid.Rect] = []
    /// No fine read: the whole-photo 3x3 cell, drawn dashed as "roughly here". Never hidden by default.
    var rough: Grid.Rect?
    /// What "Hide" pre-fills: the union of hideRect(read) over `reads`. Empty for a rough-only clue.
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
        // (that second rule only for a Vision fallback line, so model-only clues group exactly as hide-spec section 3 says)
        if let gi = groups.firstIndex(where: { !isNewClue(c, [$0[0]]) || ((c.isVisionFallback || $0[0].isVisionFallback) && sameWords(c.text, $0[0].text)) }) {
            groups[gi].append(c)
        } else { groups.append([c]) }
    }
    var out: [ShownClue] = groups.enumerated().map { i, g in
        let (reads, cellReads, rough) = placeReads(g)
        let type = groupType(g)
        let reason = reasoning.first { !$0.clue.isEmpty && ($0.clue.contains(g[0].text) || g[0].text.contains($0.clue)) }
        let sent = g.contains { $0.isSendable && !CoordinateGuard.looksLikeCoordinates($0.text) }
        let why = CoordinateGuard.looksLikeCoordinates(g[0].text) ? COORDINATES_WHY
            : !sent ? NOT_SENT_WHY : (reason?.inference).flatMap { $0.isEmpty ? nil : tidyWhy($0) } ?? whyFor(type, g[0].text)
        return ShownClue(id: "s\(i)", n: i + 1, text: g[0].text, type: type, members: g, reads: reads, cellReads: cellReads,
                         rough: rough, hideCells: Array(Set(reads.flatMap { Grid.rectCells(Grid.hideRect($0)) })).sorted(), why: why)
    }
    // shortest numbers for the most specific things: house numbers and street names first
    let order: [ClueType] = [.house_number, .street_sign, .school_crest, .shop_sign, .landmark, .license_plate]
    out = out.enumerated().sorted {
        let a = order.firstIndex(of: $0.element.type) ?? 99, b = order.firstIndex(of: $1.element.type) ?? 99
        return a != b ? a < b : $0.offset < $1.offset
    }.map(\.element)
    for i in out.indices { out[i].n = i + 1 }
    // clean shapes, within the 25 % budget (hide-spec section 3)
    for (k, cells) in Grid.tidyWithin(out.map(\.hideCells)).enumerated() { out[k].hideCells = cells }
    roughWithin(&out)
    // a weak read whose words contain a strong clue's words, or are contained in them ("32 REVOLUCI" and the house
    // number "32"), is that clue: it folds into its members (the proof page numbers it the same). It adds no hide area.
    let weakAll = clues.filter { !isStrong($0) }
    var folded: [Clue] = []
    for w in weakAll {
        if let k = out.firstIndex(where: { $0.members.contains { wordsInside(w.text, $0.text) } }) {
            out[k].members.append(w)
            folded.append(w)
        }
    }
    // don't list a weak read of something already shown as a strong clue ("Zlín-město" twice)
    let said = out.flatMap(\.members)
    let unfolded = weakAll.filter { !folded.contains($0) }
    let weak = unfolded.enumerated().filter { i, c in isNewClue(c, said) && isNewClue(c, Array(unfolded[..<i])) }.map(\.element)
        .prefix(4).enumerated().map { i, c in
            ShownClue(id: "w\(i)", n: nil, text: c.text, type: displayType(c), members: [c], reads: [], rough: nil, hideCells: [], why: whyFor(displayType(c), c.text))
        }
    return out + weak
}

/// A strong clue read only on the whole photo is pre-hidden with its bare 3x3 cell (no padding, 1/9 of the photo, never
/// grown), in display order, while all clues together stay <= 25 % of the photo; otherwise it keeps no area (dashed, brush
/// hint). Mirrors roughWithin in src/app/clueview.ts.
private func roughWithin(_ out: inout [ShownClue]) {
    var all = Set(out.flatMap(\.hideCells))
    for k in out.indices {
        guard out[k].n != nil, out[k].hideCells.isEmpty, let r = out[k].rough else { continue }
        let cells = Grid.rectCells(r)
        guard Double(all.union(cells).count) <= Grid.defaultMax * Double(Grid.size * Grid.size) else { continue }
        out[k].hideCells = cells
        all.formUnion(cells)
    }
}

/// A number with one to three words, or one to three words with a number ("32 REVOLUČNÍ", "Rue du Port 205"): a house
/// number with its street, whatever type the reader gave it. 1-3 digits only, so a year ("Since 1932") is not.
private let houseLike: [String] = [
    #"^\s*(№|no\.?|nr\.?|#)?\s*\d{1,3}\s?\p{L}?(\s*[/-]\s*\d{1,3}\p{L}?)?(\s+[\p{L}][\p{L}\p{M}.'’-]*){1,3}\s*$"#,
    #"^\s*([\p{L}][\p{L}\p{M}.'’-]*\s+){1,3}(№|no\.?|nr\.?|#)?\s*\d{1,3}\s?\p{L}?(\s*[/-]\s*\d{1,3}\p{L}?)?\s*$"#,
]

/// The type a clue is shown as: the reader's type, except "other"/"landmark" text that reads as a house number + street.
/// Mirrors displayType in src/app/engine.ts.
func displayType(_ c: Clue) -> ClueType {
    (c.type == .other || c.type == .landmark) && houseLike.contains { c.text.range(of: $0, options: [.regularExpression, .caseInsensitive]) != nil } ? .house_number : c.type
}

/// The most specific type in a group: a house number beats the street it's on, a street sign beats a "shop sign" read.
private let typeRank: [ClueType] = [.house_number, .street_sign, .school_crest, .license_plate, .shop_sign, .landmark, .window_view, .architecture, .vegetation, .other]
private func groupType(_ g: [Clue]) -> ClueType {
    g.map(displayType).min { (typeRank.firstIndex(of: $0) ?? 99) < (typeRank.firstIndex(of: $1) ?? 99) } ?? .other
}

/// Words that make a sign a street name (as on the web). CJK: by character.
private let streetNameWords: Set<String> = Set(("street st str road rd avenue ave av lane ln drive dr boulevard blvd way place pl square sq court ct close crescent terrace row highway hwy " +
    "ulice ul ulica trida namesti nabrezi rue chemin allee strasse weg gasse platz calle avenida paseo plaza via viale piazza corso rua praca " +
    "caddesi sokak cad sk utca ut ter katu gatan vagen vej gade straat laan plein steeg " +
    "улица ул проспект пр переулок пер шоссе бульвар площадь набережная вулиця кошеси кошесi даңгылы").split(separator: " ").map(String.init))
private func isStreetName(_ text: String) -> Bool {
    tokens(text).contains { streetNameWords.contains($0) } || text.range(of: "[路街道通]|대로|길", options: .regularExpression) != nil
}

/// Why a clue matters, fitted to what it says: a sign without a street word ("Zlín-město") names an area, not a street.
func whyFor(_ type: ClueType, _ text: String) -> String {
    type == .street_sign && !isStreetName(text) ? "Names a street or an area that can be looked up" : whyText(type)
}

/// typeName for one raw clue (a reading-screen line or a sent line), consistent with the result screen.
func clueTypeName(_ c: Clue) -> String { typeName(displayType(c)) }

/// The stranger's reasoning often ends with a period; the UI adds its own.
private func tidyWhy(_ s: String) -> String {
    s.trimmingCharacters(in: .whitespaces).replacing(/[.\s]+$/, with: "")
}

private func uniq(_ rs: [Grid.Rect]) -> [Grid.Rect] {
    var out: [Grid.Rect] = []
    for r in rs where !out.contains(r) { out.append(r) }
    return out
}

/// Read boxes of a clue group (hide-spec sections 3 and 4). Rule 1: Vision's boxes on this device are ADDED after the
/// reader's own closer-look reads, never in their place, so a wrong snap can only grey out a little extra; it can never
/// uncover the text the reader saw. `cellReads` = the reader's own fine reads, set only when a box was added.
private func placeReads(_ g: [Clue]) -> (reads: [Grid.Rect], cellReads: [Grid.Rect], rough: Grid.Rect?) {
    let isRefined = { (c: Clue) in Grid.exactBox(c.region) != nil }
    // the reader's own region of every member: its region, or the one Vision replaced (`modelRegion`)
    let own = g.compactMap { Grid.readBox(isRefined($0) ? ($0.modelRegion ?? "") : $0.region) }
    let fine = uniq(own.filter { $0.quality == .fine }.map(\.rect))
    let coarse = uniq(own.filter { $0.quality == .coarse }.map(\.rect))
    let refined = uniq(g.filter(isRefined).compactMap { Grid.readBox($0.region)?.rect }).filter { !fine.contains($0) }
    let reads = fine + refined
    return (reads, refined.isEmpty ? [] : fine, reads.isEmpty ? coarse.first : nil)
}

/// What "Hide" pre-fills: the union of every numbered clue's own areas. Rough-only clues add nothing (brush them).
func defaultHidden(_ shown: [ShownClue]) -> Set<Int> {
    Set(shown.filter { $0.n != nil }.flatMap(\.hideCells))
}

/// "Hide more" after a re-check (hide-spec section 5): grow by one step only the areas of clues the re-check could still
/// read, and add the default areas of every numbered clue the re-check found (it may have read one in a new place).
/// Bounded: each area stops at MAX_SIDE. Never removes anything (what the user brushed stays).
func hideMoreCells(_ before: [ShownClue], _ afterClues: [Clue], _ hidden: Set<Int>) -> Set<Int> {
    let still = stillReadable(before, afterClues)
    var out = hidden
    for c in before where still.contains(c.id) {
        out.formUnion(Grid.areaCells(uniq(c.reads + c.cellReads).map { Grid.growRect($0, hidden) }))
    }
    for c in shownClues(afterClues) where c.n != nil { out.formUnion(c.hideCells) }
    return out
}

struct TagGroup: Hashable {
    var box: CGRect
    var nums: [Int]
    /// true = tags at the box's top-right instead of top-left
    var atRight: Bool
    /// Dashed: only roughly here (a whole-photo read), not what Hide covers.
    var rough = false
}

/// Outlines this alike are drawn as one.
let sameIoU = 0.6
/// An outline at least this much inside another (share of the smaller one's area) is drawn as part of it.
let insideShare = 0.5
private func inter(_ a: CGRect, _ b: CGRect) -> Double {
    let i = a.intersection(b)
    return i.isNull || i.width <= 0 || i.height <= 0 ? 0 : Double(i.width * i.height)
}
private func iou(_ a: CGRect, _ b: CGRect) -> Double {
    let i = inter(a, b)
    return i > 0 ? i / (Double(a.width * a.height + b.width * b.height) - i) : 0
}
/// Two outlines are drawn as one when nearly the same (IoU) or when the smaller is mostly inside the larger.
/// Display only: what is hidden doesn't change.
private func alike(_ a: CGRect, _ b: CGRect) -> Bool {
    iou(a, b) >= sameIoU || inter(a, b) >= insideShare * Double(min(a.width * a.height, b.width * b.height)) - 1e-12
}

/// The outlines on the photo: exactly what "Hide" pre-fills, one outline per connected area of a clue (a clue read in two
/// far-apart places gets two outlines), its number on every one (Vision's box first, then top-most). A rough-only clue
/// gets its dashed whole-photo cell. Two outlines with IoU >= 0.6, or the smaller at least half inside the larger (two clues
/// on one sign), share one outline and one row of tags (hide-spec section 7).
func tagGroups(_ shown: [ShownClue]) -> [TagGroup] {
    var groups: [TagGroup] = []
    for c in shown {
        guard let n = c.n else { continue }
        let refined = c.members.compactMap { Grid.exactBox($0.region) != nil ? Grid.readBox($0.region)?.rect : nil }
        let areas = Grid.components(Set(c.hideCells)).compactMap(Grid.cellsRect)
            .sorted { a, b in
                let pa = refined.contains { a.overlaps($0) }, pb = refined.contains { b.overlaps($0) }
                return pa != pb ? pa : (a.r0, a.c0) < (b.r0, b.c0)
            }
        // two clues on the same sign (IoU >= 0.6): one outline around both, their tags side by side
        func add(_ box: CGRect, _ num: Int?, rough: Bool) {
            if let k = groups.firstIndex(where: { $0.rough == rough && alike($0.box, box) }) {
                if let num, !groups[k].nums.contains(num) { groups[k].nums.append(num) }
                groups[k].box = groups[k].box.union(box)
            } else {
                groups.append(TagGroup(box: box, nums: num.map { [$0] } ?? [], atRight: false, rough: rough))
            }
        }
        if !areas.isEmpty {
            // the clue's number on EVERY area (a first area merged into another clue's outline mustn't leave the others untagged)
            for r in areas { add(r.unit, n, rough: false) }
        } else if let r = c.rough {
            add(r.unit, n, rough: true)
        }
    }
    for i in groups.indices { groups[i].nums.sort() }
    // tags sit outside the box at its top-left; a box near the right edge puts them at its top-right
    for i in groups.indices { groups[i].atRight = groups[i].box.minX > 0.75 }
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
/// It also needs a MEASURED result: GPS known and the guess far away or no guess (`isFar == true`). Without GPS Tell can't
/// measure, so it is never safe (mirrors safeToPost in src/app/engine.ts).
func safeToPost(_ after: Analysis, remaining: Int) -> Bool {
    remaining == 0 && after.attack.isFar == true && !after.attack.onDevice && !after.incomplete && after.withheld == 0
}

/// The green "far away" / "no guess" / "no clues" look. Never for the on-device stranger, an incomplete read, or a photo
/// without location data (nothing was measured).
func looksSafe(_ a: Attack, incomplete: Bool) -> Bool { !a.onDevice && !incomplete && a.gpsKnown }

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
