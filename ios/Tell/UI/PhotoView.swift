import SwiftUI
import UIKit

/// The photo with clue boxes, grey "Hidden" cells, the reading scan, and (in Fix) a tappable 12x12 grid.
/// Mirrors src/app/PhotoView.tsx.
struct PhotoView: View {
    var image: UIImage
    var alt: String
    var tags: [TagGroup] = []
    /// Hidden cells of the 96x96 mask (flat grey + a "Hidden" label on each patch).
    var hidden: Set<Int> = []
    /// true = the image already has the grey painted in (after a re-check): draw only the labels.
    var labelsOnly = false
    /// Fix mode: a tap dabs the brush once; with `brushOn`, dragging paints (or wipes). Each stroke = one Undo step.
    /// Without `brushOn` a drag scrolls the page, so scrolling past the photo never paints it.
    var brush: Brush?
    var brushOn = false
    /// Reading: "full" outlines the photo; 0-3 highlights that quarter.
    var scan: Scan? = nil
    /// A clue outline to point at (Fix: "brush over it").
    var highlight: CGRect?

    enum Scan: Equatable { case full, quarter(Int) }

    struct Brush {
        var began: (Int, Int) -> Void
        var moved: (Int, Int) -> Void
        var ended: () -> Void
    }

    @State private var stroking = false

    var body: some View {
        let patches = Grid.components(hidden).compactMap(Grid.cellsRect)
        Image(uiImage: image)
            .resizable()
            .aspectRatio(contentMode: .fit)
            .accessibilityLabel(alt + (hidden.isEmpty ? "" : ", \(plural(patches.count, "part")) hidden"))
            .overlay {
                GeometryReader { geo in
                    let W = geo.size.width, H = geo.size.height
                    let px = { (r: CGRect) in CGRect(x: r.minX * W, y: r.minY * H, width: r.width * W, height: r.height * H) }
                    let cellAt = { (p: CGPoint) -> (Int, Int) in
                        (min(Grid.size - 1, max(0, Int(p.y / H * CGFloat(Grid.size)))), min(Grid.size - 1, max(0, Int(p.x / W * CGFloat(Grid.size)))))
                    }
                    ZStack(alignment: .topLeading) {
                        // reading scan
                        if case .quarter(let q) = scan {
                            let hole = CGRect(x: q & 1 == 1 ? W / 2 : 0, y: q & 2 == 2 ? H / 2 : 0, width: W / 2, height: H / 2)
                            Path { p in p.addRect(CGRect(x: 0, y: 0, width: W, height: H)); p.addRect(hole) }
                                .fill(Color(red: 15 / 255, green: 21 / 255, blue: 19 / 255).opacity(0.32), style: FillStyle(eoFill: true))
                            Rectangle().strokeBorder(T.raised, lineWidth: 4)
                                .frame(width: hole.width, height: hole.height).offset(x: hole.minX, y: hole.minY)
                                .animation(.easeOut(duration: 0.24), value: q)
                        }
                        if scan == .full {
                            Rectangle().strokeBorder(T.raised, lineWidth: 4).frame(width: W, height: H)
                        }
                        // hidden cells (flat grey): one path of row runs, so there are no seams
                        if !labelsOnly {
                            let cw = W / CGFloat(Grid.size), ch = H / CGFloat(Grid.size)
                            Path { p in
                                for run in Grid.rowRuns(hidden) {
                                    p.addRect(CGRect(x: CGFloat(run.c0) * cw, y: CGFloat(run.row) * ch, width: CGFloat(run.c1 - run.c0) * cw, height: ch).insetBy(dx: -0.25, dy: -0.25))
                                }
                            }
                            .fill(T.hidden)
                            .allowsHitTesting(false)
                        }
                        // clue outlines (dashed = only roughly here), with their number tags just outside
                        ForEach(Array(tags.enumerated()), id: \.offset) { _, g in
                            let rect = px(g.box).insetBy(dx: -2, dy: -2)
                            Group {
                                if g.rough {
                                    RoundedRectangle(cornerRadius: 5)
                                        .strokeBorder(T.overprint, style: StrokeStyle(lineWidth: 2.5, dash: [7, 5]))
                                        .background(RoundedRectangle(cornerRadius: 5).strokeBorder(Color.white.opacity(0.7), lineWidth: 4.5))
                                } else {
                                    RoundedRectangle(cornerRadius: 5)
                                        .strokeBorder(T.overprint, lineWidth: 3)
                                        .overlay(RoundedRectangle(cornerRadius: 5).strokeBorder(Color.white.opacity(0.6), lineWidth: 1).padding(3))
                                }
                            }
                            .frame(width: max(rect.width, 14), height: max(rect.height, 14))
                            .offset(x: rect.minX, y: rect.minY)
                            .opacity(brush != nil ? 0.9 : 1)
                            .allowsHitTesting(false)
                            if !g.nums.isEmpty {
                                let spot = tagSpot(g, in: CGSize(width: W, height: H))
                                HStack(spacing: 4) { ForEach(g.nums, id: \.self) { Tag(n: $0) } }
                                    .fixedSize()
                                    .offset(x: spot.x, y: spot.y)
                                    .allowsHitTesting(false)
                                    .accessibilityHidden(true)
                            }
                        }
                        if let h = highlight {
                            let r = px(h)
                            RoundedRectangle(cornerRadius: 6)
                                .strokeBorder(style: StrokeStyle(lineWidth: 3, dash: [7, 5]))
                                .foregroundStyle(Color.white)
                                .shadow(color: .black.opacity(0.5), radius: 2)
                                .frame(width: r.width + 8, height: r.height + 8)
                                .offset(x: r.minX - 4, y: r.minY - 4)
                                .allowsHitTesting(false)
                        }
                        // one "Hidden" label at the centre of each connected patch at least 7x3 cells big
                        ForEach(Array(patches.enumerated()), id: \.offset) { _, patch in
                            if patch.c1 - patch.c0 >= 7 && patch.r1 - patch.r0 >= 3 {
                                let r = px(patch.unit)
                                let small = r.width < 64 || r.height < 26
                                Text("Hidden")
                                    .font(T.text(small ? 12 : 14, bold: true))
                                    .foregroundStyle(T.onHidden)
                                    .padding(.horizontal, small ? 4 : 6).padding(.vertical, small ? 1 : 3)
                                    .background(Color.black.opacity(small ? 0.5 : 0.28), in: RoundedRectangle(cornerRadius: 5))
                                    .fixedSize()
                                    .position(x: r.midX, y: r.midY)
                                    .allowsHitTesting(false)
                                    .accessibilityHidden(true)
                            }
                        }
                        // the brush (VoiceOver users use the clue checklist instead)
                        if let brush {
                            Color.clear
                                .contentShape(Rectangle())
                                .modifier(BrushGesture(on: brushOn, cellAt: cellAt, brush: brush, stroking: $stroking))
                                .accessibilityHidden(true)
                        }
                    }
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: T.rPhoto))
            .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rPhoto))
    }
}

extension PhotoView {
    /// Where a group's number tags go: just outside its box (above-left, below-left, above-right, below-right), at the
    /// first spot that stays on the photo and covers no other outline or tag. Fallback: above-left, clamped.
    func tagSpot(_ g: TagGroup, in size: CGSize) -> CGPoint {
        func px(_ r: CGRect) -> CGRect { CGRect(x: r.minX * size.width, y: r.minY * size.height, width: r.width * size.width, height: r.height * size.height) }
        let rect = px(g.box).insetBy(dx: -2, dy: -2)
        let w = CGFloat(g.nums.count) * 34, h: CGFloat = 30
        let others = tags.filter { $0 != g }.map { px($0.box) }
        let earlier = tags.prefix { $0 != g }.filter { !$0.nums.isEmpty }.map { o in CGRect(origin: tagSpot(o, in: size), size: CGSize(width: CGFloat(o.nums.count) * 34, height: h)) }
        let left = g.atRight ? rect.maxX - w : rect.minX, right = g.atRight ? rect.minX : rect.maxX - w
        let candidates = [CGPoint(x: left, y: rect.minY - h - 4), CGPoint(x: left, y: rect.maxY + 4),
                          CGPoint(x: right, y: rect.minY - h - 4), CGPoint(x: right, y: rect.maxY + 4)]
        let fits = { (p: CGPoint) -> Bool in
            let t = CGRect(origin: p, size: CGSize(width: w, height: h))
            return t.minX >= 2 && t.minY >= 2 && t.maxX <= size.width - 2 && t.maxY <= size.height - 2
                && !others.contains { $0.intersects(t) } && !earlier.contains { $0.intersects(t) }
        }
        let p = candidates.first(where: fits) ?? candidates.first { c in c.y >= 2 && c.y + h <= size.height - 2 } ?? CGPoint(x: rect.minX, y: rect.minY + 4)
        return CGPoint(x: min(max(p.x, 4), size.width - w - 4), y: min(max(p.y, 4), size.height - h - 4))
    }
}

/// Brush off: a tap is one dab and a drag scrolls the page. Brush on: a drag paints a stroke.
private struct BrushGesture: ViewModifier {
    var on: Bool
    var cellAt: (CGPoint) -> (Int, Int)
    var brush: PhotoView.Brush
    @Binding var stroking: Bool

    func body(content: Content) -> some View {
        if on {
            content.gesture(DragGesture(minimumDistance: 0, coordinateSpace: .local)
                .onChanged { v in
                    let (r, c) = cellAt(v.location)
                    if !stroking { stroking = true; brush.began(r, c) } else { brush.moved(r, c) }
                }
                .onEnded { _ in stroking = false; brush.ended() })
        } else {
            content.onTapGesture(coordinateSpace: .local) { p in
                let (r, c) = cellAt(p)
                brush.began(r, c); brush.ended()
            }
        }
    }
}
