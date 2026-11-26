import Foundation

/// Great-circle distance in meters (haversine). Runs on this device only. Mirrors src/geo.ts.
nonisolated func haversineMeters(_ a: Gps, _ b: Gps) -> Double {
    let R = 6_371_000.0
    let toRad = { (d: Double) in d * .pi / 180 }
    let dLat = toRad(b.lat - a.lat)
    let dLng = toRad(b.lng - a.lng)
    let h = pow(sin(dLat / 2), 2) + cos(toRad(a.lat)) * cos(toRad(b.lat)) * pow(sin(dLng / 2), 2)
    return 2 * R * asin(min(1, sqrt(h)))
}

/// The rings are decades: Door = within 10 m, Street = 100 m, District = 1 km, City = 10 km,
/// Region = 100 km, Country = 1,000 km. Mirrors RING_M in src/app/engine.ts.
let RING_LEVELS: [Precision] = [.door, .street, .district, .city, .region, .country]
func ringMeters(_ p: Precision) -> Double {
    switch p {
    case .door: 10
    case .street: 100
    case .district: 1_000
    case .city: 10_000
    case .region: 100_000
    case .country: 1_000_000
    case .none: 20_000_000
    }
}

/// The smallest ring the distance fits in.
func levelOfMeters(_ m: Double) -> Precision {
    for l in RING_LEVELS where m <= ringMeters(l) { return l }
    return .none
}

struct FmtDistance { var n: String; var u: String; var spoken: String }
func fmtDistance(_ m: Double) -> FmtDistance {
    if m < 1000 {
        let n = String(Int(m.rounded()))
        return FmtDistance(n: n, u: "m", spoken: "\(n) metres")
    }
    let n = String(format: m < 10_000 ? "%.1f" : "%.0f", m / 1000)
    return FmtDistance(n: n, u: "km", spoken: "\(n) kilometres")
}
