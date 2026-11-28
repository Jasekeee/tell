// PIXEL PATH, on device. Apple's Vision text recognizer (no network, no model download) finds exact
// boxes around text in the photo. Tell uses them only to put a clue's box in the right place, so that
// "Hide" covers the real house number instead of a coarse 3x3 cell. Positions never leave the phone.
import CoreGraphics
import Foundation
import Vision

nonisolated enum TextLocator {
    struct Line: Sendable, Equatable {
        let text: String
        /// Normalized 0...1, top-left origin.
        let box: CGRect
    }

    /// What Vision sees on this device: text lines, and rectangles that may be sign plates around them.
    struct Scan: Sendable, Equatable {
        var lines: [Line] = []
        /// Normalized 0...1, top-left origin.
        var plates: [CGRect] = []
        static let empty = Scan()
    }

    /// Text lines plus plate rectangles, both on device, in one pass over the same downscaled image.
    static func scan(_ image: CGImage) async -> Scan {
        let img = ImagePrep.fit(image, maxSide: 2048)
        async let l = lines(fitted: img)
        async let quick = lines(fitted: img, fast: true)
        async let p = plates(fitted: img)
        // The accurate pass sometimes misreads big stylised text (the door's gold "27" came back as a Korean syllable,
        // "St Aldwyn's" not at all). The fast pass reads them; its extra lines are only used to place clues, never sent.
        let auto = await l, extra = await quick
        return Scan(lines: auto + extra.filter { x in !auto.contains { $0.text == x.text } }, plates: await p)
    }

    /// Every line of text Vision can read in the upright photo.
    static func lines(_ image: CGImage) async -> [Line] { await lines(fitted: ImagePrep.fit(image, maxSide: 2048)) }

    private static func lines(fitted img: CGImage, fast: Bool = false) async -> [Line] {
        var req = RecognizeTextRequest()
        req.recognitionLevel = fast ? .fast : .accurate
        req.usesLanguageCorrection = false
        req.automaticallyDetectsLanguage = true
        guard let obs = try? await req.perform(on: img, orientation: .up) else { return [] }
        return obs.compactMap { o in
            guard let s = o.topCandidates(1).first?.string, !s.isEmpty else { return nil }
            let r = o.boundingBox.cgRect
            return Line(text: s, box: CGRect(x: r.minX, y: 1 - r.maxY, width: r.width, height: r.height))
        }
    }

    /// Rectangles (street plates, number plates, badges) Vision finds in the photo, so a hide box can snap to a sign's edges.
    private static func plates(fitted img: CGImage) async -> [CGRect] {
        var req = DetectRectanglesRequest()
        req.minimumAspectRatio = 0.1
        req.maximumAspectRatio = 1
        req.minimumSize = 0.02
        req.maximumObservations = 0
        req.quadratureToleranceDegrees = 25
        req.minimumConfidence = 0.5
        guard let obs = try? await req.perform(on: img, orientation: .up) else { return [] }
        return obs.map { o in
            let r = o.boundingBox.cgRect
            return CGRect(x: r.minX, y: 1 - r.maxY, width: r.width, height: r.height)
        }
    }

    static func key(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil).lowercased()
            .filter { $0.isLetter || $0.isNumber }
    }

    static func tokens(_ s: String) -> [String] {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil).lowercased()
            .split(whereSeparator: { !($0.isLetter || $0.isNumber) }).map(String.init)
    }

    /// Where a clue's text is, and how much of the clue the matched lines account for (0...1).
    struct Match: Equatable {
        var box: CGRect
        var coverage: Double
    }

    /// The text lines that say this clue, as ONE compact box, or nil when Vision can't find it.
    /// Never a union of far-apart lines: a "32" elsewhere in the photo doesn't stretch the box across it.
    static func match(for clue: Clue, in lines: [Line]) -> Match? {
        let k = key(clue.text)
        guard k.count >= 2 else { return nil }
        // 1. a line that says the whole clue: the tightest one wins
        let whole = lines.filter { l in
            let lk = key(l.text)
            guard !lk.isEmpty else { return false }
            if k.count <= 3 { return tokens(l.text).contains(k) }        // short numbers: a whole token, never a digit inside a word
            return lk.contains(k)
        }
        if let best = whole.min(by: { area($0.box) < area($1.box) }) { return Match(box: best.box, coverage: 1) }
        guard k.count > 3 else { return nil }
        // 2. lines that are parts of the clue ("Třída Tomáše" + "Bati"): start at the longest, add only touching neighbours
        var parts = lines.filter { l in let lk = key(l.text); return lk.count >= 3 && k.contains(lk) }
            .sorted { key($0.text).count > key($1.text).count }
        guard !parts.isEmpty else { return nil }
        let first = parts.removeFirst()
        var box = first.box
        var said = key(first.text).count
        var grew = true
        while grew {
            grew = false
            if let i = parts.firstIndex(where: { adjacent(box, $0.box) }) {
                box = box.union(parts[i].box)
                said += key(parts[i].text).count
                parts.remove(at: i)
                grew = true
            }
        }
        return Match(box: box, coverage: min(1, Double(said) / Double(k.count)))
    }

    /// Kept for callers that only need the box.
    static func box(for clue: Clue, in lines: [Line]) -> CGRect? { match(for: clue, in: lines)?.box }

    /// Two text boxes on the same sign: stacked or side by side, at most about one line height apart, similar sizes.
    static func adjacent(_ a: CGRect, _ b: CGRect) -> Bool {
        let h = min(a.height, b.height), H = max(a.height, b.height)
        guard h > 0, H / h <= 4 else { return false }   // a big number over small print on one plate
        let gapY = max(0, max(a.minY, b.minY) - min(a.maxY, b.maxY))
        let gapX = max(0, max(a.minX, b.minX) - min(a.maxX, b.maxX))
        let overlapX = max(0, min(a.maxX, b.maxX) - max(a.minX, b.minX))
        let stacked = gapY <= 1.0 * h && overlapX > 0.3 * min(a.width, b.width)
        let inline = gapX <= 1.2 * h && abs(a.midY - b.midY) <= 0.5 * H && H / h <= 1.6
        return stacked || inline
    }

    /// The other lines printed on the same sign as `box` ("32" and the street name under it on one plate),
    /// as long as the sign block stays compact (at most 4x the matched text).
    static func signBlock(_ box: CGRect, _ lines: [Line]) -> CGRect {
        var block = box
        // real words only: a door knob read as "•1" is not part of the sign
        var rest = lines.filter { $0.box != box && !box.contains($0.box) && key($0.text).count >= 2 }
        var grew = true
        while grew {
            grew = false
            if let i = rest.firstIndex(where: { adjacent(block, $0.box) && area(block.union($0.box)) <= 4 * area(box) }) {
                block = block.union(rest[i].box)
                rest.remove(at: i)
                grew = true
            }
        }
        return block
    }

    /// The smallest detected plate that holds the text and isn't much bigger than it (a sign, not a door or a wall).
    static func plate(around text: CGRect, _ plates: [CGRect], partial: Bool) -> CGRect? {
        let limit: CGFloat = partial ? 16 : 6
        return plates.filter { p in
            let inside = area(p.intersection(text)) >= 0.9 * area(text)
            return inside && area(p) <= limit * area(text) && area(p) <= 0.1 && p.width < 0.6 && p.height < 0.6   // a door or a window is not a sign
        }.min { area($0) < area($1) }
    }

    static func area(_ r: CGRect) -> CGFloat { r.isNull || r.isEmpty ? 0 : r.width * r.height }

    /// Clues Vision can find get a precise region (see `Grid.exactBox`); the others keep their model cell.
    /// - "sign:x,y,w,h": the plate around the text (Vision rectangle), so the hide box follows the sign's edges.
    /// - "box:x,y,w,h": the text (and the lines printed with it on the same sign).
    /// - "part:x,y,w,h": only part of the clue's words were found there. Hide covers it, and the user checks the rest.
    static func place(_ clues: [Clue], _ scan: Scan) -> [Clue] {
        guard !scan.lines.isEmpty else { return clues }
        return clues.map { c in
            guard let m = match(for: c, in: scan.lines) else { return c }
            let partial = m.coverage < 0.6
            let block = partial ? m.box : signBlock(m.box, scan.lines)
            var out = c
            if Grid.exactBox(c.region) == nil { out.modelRegion = c.region }
            if let p = plate(around: block, scan.plates, partial: partial) {
                out.region = Grid.regionString("sign", p.union(block))
            } else {
                out.region = Grid.regionString(partial ? "part" : "box", block)
            }
            return out
        }
    }

    static func place(_ clues: [Clue], _ lines: [Line]) -> [Clue] { place(clues, Scan(lines: lines)) }
}

extension TextLocator {
    /// When Apple's model declines a part of the photo (its safety guardrail), Tell still reads that part ON THE
    /// DEVICE: Vision's text recognizer lists the readable text, and each line becomes a clue with an exact box.
    /// `part` is "full" or "tile rXcY"; boxes are returned in whole-photo coordinates.
    static func fallbackClues(_ image: CGImage, part: String) async -> [Clue] {
        let found = await lines(image)
        var origin = CGPoint.zero, scale: CGFloat = 1
        if let m = part.wholeMatch(of: /tile r([01])c([01])/) {
            origin = CGPoint(x: CGFloat(Int(m.2)!) * 0.5, y: CGFloat(Int(m.1)!) * 0.5)
            scale = 0.5
        }
        return found.compactMap { l in
            let text = l.text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard key(text).count >= 2 || text.allSatisfy(\.isNumber) && !text.isEmpty else { return nil }
            let b = CGRect(x: origin.x + l.box.minX * scale, y: origin.y + l.box.minY * scale, width: l.box.width * scale, height: l.box.height * scale)
            return Clue(type: guessType(text), text: text,
                        region: Grid.regionString("box", b), confidence: 0.8,
                        origin: .visionFallback)
        }
    }

    /// A plain guess from the words alone: a house number, a street name, or (anything else) a private detail.
    static func guessType(_ text: String) -> ClueType {
        if isHouseNumber(text) { return .house_number }
        if isStreetLine(text) { return .street_sign }
        return .other
    }

    static func isHouseNumber(_ text: String) -> Bool {
        text.trimmingCharacters(in: .whitespaces).range(of: "^[0-9]{1,4}[a-zA-Z]?(/[0-9]{1,4})?$", options: .regularExpression) != nil
    }

    /// Street words, folded (no accents, lower case), as whole words. They count only as the LAST word
    /// ("Baker St", "Larkspur Lane"): "Dr Anna Smith" or "St Mary's School" are people and places, not streets.
    static let streetWords: Set<String> = [
        "street", "st", "road", "rd", "lane", "ln", "avenue", "ave", "drive", "dr", "boulevard", "blvd", "square", "sq",
        "close", "crescent", "terrace", "court", "way", "strasse", "platz", "gasse", "weg", "straat", "gatan", "vej", "laan",
        "ulica", "utca", "prospekt", "ulitsa", "kocesi", "caddesi", "sokak",
    ]
    /// Words that START a street name in languages that put the type first ("Třída Tomáše Bati", "Rue de la Paix").
    /// No titles or abbreviations here.
    static let leadingStreetWords: Set<String> = [
        "trida", "ulice", "namesti", "nabrezi", "rue", "allee", "quai", "via", "viale", "piazza", "corso", "calle",
        "avenida", "plaza", "paseo", "ulica", "aleja", "prospekt", "ulitsa", "avenue", "boulevard",
    ]
    static let streetSuffixes = ["strasse", "straße", "gasse", "platz", "straat", "gatan", "gade", "vej", "weg"]

    /// A short line that names a street ("Larkspur Lane", "Třída Tomáše Bati", "Hauptstraße").
    /// Strict on purpose: at most 4 words and 40 characters, fewer than 3 digits in total (no phone numbers,
    /// no room numbers), no e-mail addresses.
    static func isStreetLine(_ text: String) -> Bool {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard t.count <= 40, !t.contains("@"), !t.contains("+"), t.filter(\.isNumber).count < 3 else { return false }
        let toks = tokens(t)
        guard (1...4).contains(toks.count), let first = toks.first, let last = toks.last else { return false }
        if toks.count >= 2 && (streetWords.contains(last) || leadingStreetWords.contains(first)) { return true }
        return toks.count <= 3 && streetSuffixes.contains { last.hasSuffix($0) && last.count > $0.count + 2 }
    }

    /// The only Vision fallback lines that may be sent to the stranger.
    static func isLocationLine(_ text: String) -> Bool { isHouseNumber(text) || isStreetLine(text) }
}
