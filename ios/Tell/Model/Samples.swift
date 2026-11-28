import Foundation

/// Bundled sample photos. Same as src/app/samples.ts.
struct Sample: Identifiable, Hashable, Sendable {
    let id: String
    let file: String
    let title: String
    let blurb: String
    let alt: String
    let credit: String
    /// Public camera location of a public photo, used as its ground truth. Never user data.
    let gps: Gps?
    let pixelSize: (Int, Int)

    static func == (a: Sample, b: Sample) -> Bool { a.id == b.id }
    func hash(into h: inout Hasher) { h.combine(id) }

    var url: URL? { Bundle.main.url(forResource: file, withExtension: "jpg") }
}

enum Samples {
    static let door = Sample(
        id: "door", file: "front-door", title: "First day of school",
        blurb: "A front door, a house number, a school bag. No location data, so nothing is sent: you’ll see the clues but no distance.",
        alt: "Illustration: a teal front door numbered 27, a Larkspur Lane street plate, and a yellow school backpack with a St Aldwyn’s Primary crest on the step",
        credit: "Sample illustration made for Tell. The house, street and school are fictional.",
        gps: nil, pixelSize: (1600, 1200))
    static let zlin = Sample(
        id: "e02", file: "zlin-street-sign", title: "Street corner, Zlín",
        blurb: "A real public photo with a known camera location.",
        alt: "Street sign reading Třída Tomáše Bati, Zlín-město, and a yellow house number plate 32 on a stone wall",
        credit: "Photo: “Zlín, třída Tomáše Bati, název ulice a orientační číslo” by ŠJů, CC BY 4.0, Wikimedia Commons. Its camera location is public on Commons.",
        gps: Gps(lat: 49.2254956, lng: 17.6690283), pixelSize: (1920, 1440))
    static let all = [door, zlin]
}
