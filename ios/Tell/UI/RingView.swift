import SwiftUI

/// The signature: log-scale range rings around where the photo was taken, and the magenta circle that
/// shows how close the stranger's best guess landed. A drawn distance scale, not a map: real map tiles
/// would send the photo's location to a map server. Mirrors src/app/RingMap.tsx.
struct RingView: View {
    var reachM: Double
    var fromM: Double = 2_000_000
    var ghostM: Double?
    var safe = false
    /// Neutral (no green, no magenta): the weaker on-device stranger or an incomplete read with a far guess.
    var neutral = false
    var label: String
    var caption: String?
    var showCaption = true
    var durationS: Double = 2.2

    @State private var r: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    static let SIZE: CGFloat = 520
    static let C: CGFloat = SIZE / 2
    static let MAX_R: CGFloat = C - 6
    /// Room above the disc for the outermost label ("Country").
    static let TOP: CGFloat = 34
    static func ringR(_ m: Double) -> CGFloat {
        MAX_R * CGFloat(min(1, max(0.035, (log10(max(m, 1)) - 0.55) / (6.25 - 0.55))))
    }

    var body: some View {
        VStack(spacing: 8) {
            GeometryReader { geo in
                let s = geo.size.width / Self.SIZE
                let top = Self.TOP * s
                ZStack(alignment: .top) {
                    Canvas { ctx, _ in
                        var c = ctx
                        c.translateBy(x: 0, y: top)
                        drawBase(c, s)
                    }
                    ZStack {
                        ReachCircle(r: r * s).fill(neutral ? T.sunken.opacity(0.6) : safe ? T.safeWash : T.overprintWash)
                        ReachCircle(r: r * s).stroke(neutral ? T.ink2 : safe ? T.safe : T.overprint, lineWidth: 4 * s)
                    }
                    .frame(width: geo.size.width, height: geo.size.width)
                    .offset(y: top)
                    Canvas { ctx, _ in
                        var c = ctx
                        c.translateBy(x: 0, y: top)
                        drawLabels(c, s)
                    }
                }
            }
            .aspectRatio(Self.SIZE / (Self.SIZE + Self.TOP), contentMode: .fit)
            .accessibilityElement()
            .accessibilityLabel(label)
            if showCaption {
                Text(caption ?? "▲ is where the photo was taken, from its own location data. This is a distance scale, not a map, so no map service learns where you were.")
                    .font(T.text(14))
                    .foregroundStyle(T.ink2)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
            }
        }
        .onAppear(perform: animate)
        .onChange(of: reachM) { animate() }
    }

    private func animate() {
        let target = Self.ringR(reachM)
        if reduceMotion { r = target; return }
        r = Self.ringR(fromM)
        withAnimation(.timingCurve(0.65, 0, 0.35, 1, duration: durationS)) { r = target }
    }

    private func drawBase(_ ctx: GraphicsContext, _ s: CGFloat) {
        let C = Self.C * s, R = Self.MAX_R * s, S = Self.SIZE * s
        let disc = Path(ellipseIn: CGRect(x: C - R, y: C - R, width: 2 * R, height: 2 * R))
        ctx.fill(disc, with: .color(T.raised))
        var clipped = ctx
        clipped.clip(to: disc)
        for d in Self.contours { clipped.stroke(d.applying(CGAffineTransform(scaleX: s, y: s)), with: .color(T.contour.opacity(0.38)), lineWidth: 1.2 * s) }
        var water = Path()
        water.move(to: CGPoint(x: -10 * s, y: S * 0.8))
        water.addCurve(to: CGPoint(x: S * 0.72, y: S * 0.78), control1: CGPoint(x: S * 0.25, y: S * 0.66), control2: CGPoint(x: S * 0.42, y: S * 0.96))
        water.addCurve(to: CGPoint(x: S + 10 * s, y: S * 0.6), control1: CGPoint(x: S * 1.02, y: S * 0.6), control2: CGPoint(x: S * 0.95, y: S * 0.56))
        clipped.stroke(water, with: .color(T.water.opacity(0.3)), lineWidth: 3 * s)
        for l in RING_LEVELS {
            let rr = Self.ringR(ringMeters(l)) * s
            ctx.stroke(Path(ellipseIn: CGRect(x: C - rr, y: C - rr, width: 2 * rr, height: 2 * rr)),
                       with: .color(T.ink.opacity(0.32)), style: StrokeStyle(lineWidth: 1.2 * s, dash: [2 * s, 5 * s]))
        }
        ctx.stroke(disc, with: .color(T.ruleStrong), lineWidth: 1.5 * s)
        if let ghostM {
            let gr = Self.ringR(ghostM) * s
            ctx.stroke(Path(ellipseIn: CGRect(x: C - gr, y: C - gr, width: 2 * gr, height: 2 * gr)),
                       with: .color(T.overprint.opacity(0.85)), style: StrokeStyle(lineWidth: 2.5 * s, dash: [7 * s, 6 * s]))
        }
    }

    private func drawLabels(_ ctx: GraphicsContext, _ s: CGFloat) {
        let C = Self.C * s
        var axis = Path()
        axis.move(to: CGPoint(x: C, y: C - 14 * s)); axis.addLine(to: CGPoint(x: C, y: C - Self.ringR(ringMeters(.country)) * s))
        ctx.stroke(axis, with: .color(T.ink.opacity(0.18)), lineWidth: 1)
        let here = levelOfMeters(reachM)
        // the phone layout uses the web's mobile label size (26 viewBox units)
        let size = max(13, 26 * s)
        for l in RING_LEVELS {
            let isHere = l == here
            let color = isHere ? (neutral ? T.ink : safe ? T.safe : T.overprint) : T.ink2
            let font = T.sign(isHere ? size * 1.08 : size)
            let p = CGPoint(x: C + 6 * s, y: C - Self.ringR(ringMeters(l)) * s - 6 * s)
            // halo in the paper colour so labels stay readable over the rings
            let halo = ctx.resolve(Text(l.name).font(font).foregroundStyle(T.raised))
            for (dx, dy) in [(-2.0, 0.0), (2, 0), (0, -2), (0, 2), (-1.5, -1.5), (1.5, 1.5), (-1.5, 1.5), (1.5, -1.5)] {
                ctx.draw(halo, at: CGPoint(x: p.x + dx, y: p.y + dy), anchor: .bottomLeading)
            }
            ctx.draw(Text(l.name).font(font).foregroundStyle(color), at: p, anchor: .bottomLeading)
        }
        var tri = Path()
        tri.move(to: CGPoint(x: C, y: C - 10 * s)); tri.addLine(to: CGPoint(x: C + 9 * s, y: C + 6 * s)); tri.addLine(to: CGPoint(x: C - 9 * s, y: C + 6 * s)); tri.closeSubpath()
        ctx.fill(tri, with: .color(T.ink))
    }

    /// Decorative contour lines, the same seeded drawing as the web.
    static let contours: [Path] = {
        var seed: Int = 11
        func rnd() -> Double { seed = (seed * 16807) % 2147483647; return Double(seed) / 2147483647 }
        var out: [Path] = []
        for (cx, cy) in [(C * 0.55, C * 0.62), (C * 1.5, C * 1.38)] {
            let ph = [rnd() * 6, rnd() * 6, rnd() * 6]
            for k in 1...4 {
                let base = Double(k) * Double(SIZE) * 0.06 + rnd() * 8
                var p = Path()
                for i in 0...64 {
                    let a = Double(i) / 64 * .pi * 2
                    let rr = base * (1 + 0.16 * sin(2 * a + ph[0]) + 0.08 * sin(3 * a + ph[1]) + 0.04 * sin(5 * a + ph[2] + Double(k) * 0.3))
                    let pt = CGPoint(x: Double(cx) + rr * cos(a), y: Double(cy) + rr * sin(a) * 0.86)
                    if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
                }
                p.closeSubpath()
                out.append(p)
            }
        }
        return out
    }()
}

private struct ReachCircle: Shape {
    var r: CGFloat
    var animatableData: CGFloat {
        get { r }
        set { r = newValue }
    }
    func path(in rect: CGRect) -> Path {
        Path(ellipseIn: CGRect(x: rect.midX - r, y: rect.midY - r, width: 2 * r, height: 2 * r))
    }
}

func ringLabel(_ m: Double, known: Bool) -> String {
    known ? "The stranger’s best guess is \(fmtDistance(m).spoken) from where the photo was taken."
        : "The stranger can narrow it down to \(levelOfMeters(m).name.lowercased()) level."
}
