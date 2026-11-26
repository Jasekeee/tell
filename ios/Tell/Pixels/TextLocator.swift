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

    /// Every line of text Vision can read in the upright photo.
    static func lines(_ image: CGImage) async -> [Line] {
        var req = RecognizeTextRequest()
        req.recognitionLevel = .accurate
        req.usesLanguageCorrection = false
        req.automaticallyDetectsLanguage = true
        guard let obs = try? await req.perform(on: ImagePrep.fit(image, maxSide: 2048), orientation: .up) else { return [] }
        return obs.compactMap { o in
            guard let s = o.topCandidates(1).first?.string, !s.isEmpty else { return nil }
            let r = o.boundingBox.cgRect
            return Line(text: s, box: CGRect(x: r.minX, y: 1 - r.maxY, width: r.width, height: r.height))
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

    /// The box of the text lines that say this clue, or nil when Vision can't find it.
    static func box(for clue: Clue, in lines: [Line]) -> CGRect? {
        let k = key(clue.text)
        guard k.count >= 2 else { return nil }
        let hits = lines.filter { l in
            let lk = key(l.text)
            guard !lk.isEmpty else { return false }
            if k.count <= 3 { return tokens(l.text).contains(k) }       // short numbers: a whole token, never a digit inside a word
            return lk.contains(k) || (k.contains(lk) && lk.count >= 3)  // the clue inside a line, or a line that is part of the clue
        }
        guard !hits.isEmpty else { return nil }
        return hits.map(\.box).reduce(hits[0].box) { $0.union($1) }
    }

    /// Clues with an exact text box get region "box:x,y,w,h" (finer than any grid cell). Others are unchanged.
    static func place(_ clues: [Clue], _ lines: [Line]) -> [Clue] {
        guard !lines.isEmpty else { return clues }
        return clues.map { c in
            guard let b = box(for: c, in: lines) else { return c }
            var out = c
            out.region = String(format: "box:%.4f,%.4f,%.4f,%.4f", b.minX, b.minY, b.width, b.height)
            return out
        }
    }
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
                        region: String(format: "box:%.4f,%.4f,%.4f,%.4f", b.minX, b.minY, b.width, b.height), confidence: 0.8,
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
