import Foundation

/// The clue types the on-device reader may report. Mirrors CLUE_TYPES in src/extract.ts.
enum ClueType: String, CaseIterable, Codable, Sendable {
    case house_number, street_sign, school_crest, shop_sign, landmark, license_plate
    case architecture, vegetation, window_view, other
}

/// A 3x3 cell of the photo (or of one quarter in the closer look). Mirrors REGIONS in src/extract.ts.
let REGIONS = ["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"]

/// One clue found ON THIS DEVICE. Only `type` and `text` ever leave the phone (StrangerPrompt.build).
struct Clue: Codable, Hashable, Sendable {
    var type: ClueType
    var text: String
    /// 3x3 cell; in the closer look prefixed with the quarter, e.g. "r0c1/top-left". Never sent.
    var region: String
    /// 0...1. Never sent.
    var confidence: Double
    /// nil = found by the on-device model (like the web). `.visionFallback` = a raw line of text Vision read because
    /// Apple's model declined that part of the photo. Those may hold private text (names, messages, phone numbers),
    /// so only lines that strictly look like a location are ever sent (see `isSendable`).
    var origin: ClueOrigin? = nil
    /// The reader's own cell when Vision on this device gave `region` a better box. "Hide more" also grows this one,
    /// so a wrong snap can't keep the real text visible (hide-spec section 4, `cellReads`). Never sent.
    var modelRegion: String? = nil

    var isVisionFallback: Bool { origin == .visionFallback }
    /// May this clue's text go to the cloud stranger? Model-found clues: yes (same as the web app).
    /// Vision fallback lines: only a house number or a short street name. Everything else stays on this device.
    var isSendable: Bool { !isVisionFallback || TextLocator.isLocationLine(text) }
}

enum ClueOrigin: String, Codable, Hashable, Sendable { case visionFallback }

/// The precision ladder. Mirrors PRECISION_LADDER in src/attack.ts.
enum Precision: String, CaseIterable, Codable, Sendable {
    case none, country, region, city, district, street, door

    var name: String {
        switch self {
        case .none: "No idea"
        case .country: "Country"
        case .region: "Region"
        case .city: "City"
        case .district: "District"
        case .street: "Street"
        case .door: "Door"
        }
    }
}

struct Gps: Codable, Hashable, Sendable {
    var lat: Double
    var lng: Double
}

/// Merges clue lists: same type + same text (case/space-insensitive) keeps the most confident one.
/// Mirrors mergeClues in src/extract.ts.
func mergeClues(_ lists: [[Clue]]) -> [Clue] {
    var byKey: [String: Clue] = [:]
    var order: [String] = []
    for c in lists.joined() {
        let key = "\(c.type.rawValue)|" + c.text.lowercased().split(whereSeparator: \.isWhitespace).joined(separator: " ")
        if let prev = byKey[key] {
            // equal confidence: prefer the closer-look (tile) read, its position is 4x finer
            let rank = { (r: String) in Grid.exactBox(r) != nil ? 2 : r.contains("/") ? 1 : 0 }
            let finer = c.confidence == prev.confidence && rank(c.region) > rank(prev.region)
            if c.confidence > prev.confidence || finer { byKey[key] = c }
            // if the on-device model found it too, it is a model clue (sendable), wherever the box came from
            if !c.isVisionFallback || !prev.isVisionFallback { byKey[key]?.origin = nil }
        } else {
            byKey[key] = c
            order.append(key)
        }
    }
    // stable sort by confidence, strongest first
    return order.compactMap { byKey[$0] }.enumerated()
        .sorted { $0.element.confidence != $1.element.confidence ? $0.element.confidence > $1.element.confidence : $0.offset < $1.offset }
        .map(\.element)
}

/// (Lives here, not in Cloud/: the confidence only picks which spelling to keep; it never reaches the prompt.)
/// One line per thing said (QA: "Třída Tomáše Bati" and "Trída Tomáše Bati", "Zlín-město" twice). Two lines are the
/// same when their letters and digits match ignoring case, accents, spaces and punctuation, or when one contains the
/// other and the shorter has at least 4 of them (a lone "32" stays next to "32 REVOLUCI"). Kept: the longer line; for
/// the same letters, the one with more accents; then the higher confidence. Order: first occurrence. Mirrors
/// dedupeLines in src/attack.ts.
func dedupeLines(_ clues: [Clue]) -> [Clue] {
    func decomposed(_ s: String) -> String.UnicodeScalarView { s.decomposedStringWithCanonicalMapping.unicodeScalars }
    func isMark(_ u: Unicode.Scalar) -> Bool {
        switch u.properties.generalCategory { case .nonspacingMark, .spacingMark, .enclosingMark: true; default: false }
    }
    func plain(_ s: String) -> String {
        String(String.UnicodeScalarView(decomposed(s).filter { !isMark($0) })).lowercased().filter { $0.isLetter || $0.isNumber }
    }
    func marks(_ s: String) -> Int { decomposed(s).filter(isMark).count }
    var out: [Clue] = []
    for c in clues {
        let p = plain(c.text)
        guard let k = out.firstIndex(where: { o in
            let q = plain(o.text)
            if p == q { return true }
            let (short, long) = p.utf16.count < q.utf16.count ? (p, q) : (q, p)
            return short.utf16.count >= 4 && long.contains(short)
        }) else { out.append(c); continue }
        let o = out[k], q = plain(o.text)
        let better = p.utf16.count != q.utf16.count ? p.utf16.count > q.utf16.count
            : marks(c.text) != marks(o.text) ? marks(c.text) > marks(o.text) : c.confidence > o.confidence
        if better { out[k] = c }
    }
    return out
}
