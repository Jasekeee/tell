import Foundation

/// Grounding with Google Maps: when it may be used, and what may be shown. Mirrors src/app/maps.ts.
///
/// Google's rules: the Maps sources immediately follow the answer they support, are viewable in one
/// interaction, show each source's title linked to its uri, and are attributed to "Google Maps"
/// (unmodified, untranslated). Users are told clearly that Google Maps data was used.
///
/// Tell's own rules on top: Maps grounding ONLY for photos with GPS (likely the user's own), because the
/// sources point at the stranger's guess. Guessed coordinates are never shown, Maps or not.
struct MapsSource: Hashable, Sendable {
    var title: String
    var uri: String
}

struct MapsAnswer: Hashable, Sendable {
    /// The stranger's own words for its guess. Shown only for photos with GPS.
    var placeName: String
    var sources: [MapsSource]
}

/// Only real https links, so a source can never become a javascript: or data: link.
func safeUri(_ u: String) -> URL? {
    guard let url = URL(string: u), url.scheme?.lowercased() == "https", url.host != nil else { return nil }
    return url
}

/// What the result screens may show about a grounded answer. nil = nothing (not grounded, or no GPS).
func mapsAnswerFor(grounding: Grounding, sources: [MapsSource], placeName: String, hasGps: Bool) -> MapsAnswer? {
    guard hasGps, grounding == .googleMaps else { return nil }
    var seen = Set<String>()
    var out: [MapsSource] = []
    for s in sources {
        guard let url = safeUri(s.uri), !seen.contains(url.absoluteString) else { continue }
        seen.insert(url.absoluteString)
        let t = s.title.trimmingCharacters(in: .whitespacesAndNewlines)
        out.append(MapsSource(title: t.isEmpty ? "Place" : t, uri: url.absoluteString))
    }
    return MapsAnswer(placeName: placeName, sources: out)
}
