import SwiftUI
import UIKit

/// The photo with clue boxes, grey "Hidden" cells, the reading scan, and (in Fix) a tappable 12x12 grid.
/// Mirrors src/app/PhotoView.tsx.
struct PhotoView: View {
    var image: UIImage
    var alt: String
    var tags: [TagGroup] = []
    /// What is hidden (flat grey + a "Hidden" label on each patch).
    var mask = HideMask()
    /// true = the image already has the grey painted in (after a re-check): draw only the labels.
    var labelsOnly = false
    /// Fix mode: brushing over the photo paints (or wipes) 12x12 cells. Each stroke = one Undo step.
    var brush: Brush?
    /// Reading: "full" outlines the photo; 0-3 highlights that quarter.
    var scan: Scan? = nil
    /// A clue outline to point at (Fix: "brush over it").
    var highlight: CGRect?

    enum Scan: Equatable { case full, quarter(Int) }

    struct Brush {
        var began: () -> Void
        var paint: (Int, Bool) -> Void
        var ended: () -> Void
    }

    @State private var painting: Bool?
    @State private var lastCell: Int?

    var body: some View {
        Image(uiImage: image)
            .resizable()
            .aspectRatio(contentMode: .fit)
            .accessibilityLabel(alt + (mask.isEmpty ? "" : ", \(plural(mask.patches.count, "part")) hidden"))
            .overlay {
                GeometryReader { geo in
                    let W = geo.size.width, H = geo.size.height
                    let px = { (r: CGRect) in CGRect(x: r.minX * W, y: r.minY * H, width: r.width * W, height: r.height * H) }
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
                        // brush grid: faint lines so the user sees what a stroke paints
                        if brush != nil {
                            Path { p in
                                for i in 1..<Grid.size {
                                    let x = W * CGFloat(i) / CGFloat(Grid.size), y = H * CGFloat(i) / CGFloat(Grid.size)
                                    p.move(to: CGPoint(x: x, y: 0)); p.addLine(to: CGPoint(x: x, y: H))
                                    p.move(to: CGPoint(x: 0, y: y)); p.addLine(to: CGPoint(x: W, y: y))
                                }
                            }
                            .stroke(Color.white.opacity(0.28), lineWidth: 0.5)
                            .allowsHitTesting(false)
                        }
                        // hidden areas (flat grey), as exact rectangles: one Path, so touching areas have no seams
                        if !labelsOnly {
                            Path { p in for r in mask.rects { p.addRect(px(r).insetBy(dx: -0.3, dy: -0.3)) } }
                                .fill(T.hidden)
                                .allowsHitTesting(false)
                        }
                        // clue outlines, with their number tags just outside (above, or below when there is no room)
                        ForEach(Array(tags.enumerated()), id: \.offset) { _, g in
                            let rect = px(g.box).insetBy(dx: -3, dy: -3)
                            RoundedRectangle(cornerRadius: 5)
                                .strokeBorder(T.overprint, lineWidth: 3)
                                .overlay(RoundedRectangle(cornerRadius: 5).strokeBorder(Color.white.opacity(0.6), lineWidth: 1).padding(3))
                                .frame(width: max(rect.width, 14), height: max(rect.height, 14))
                                .offset(x: rect.minX, y: rect.minY)
                                .opacity(brush != nil ? 0.9 : 1)
                                .allowsHitTesting(false)
                            let tagW = CGFloat(g.nums.count) * 34, above = rect.minY >= 36
                            let x = min(max(g.atRight ? rect.maxX - tagW : rect.minX, 4), W - tagW - 4)
                            HStack(spacing: 4) { ForEach(g.nums, id: \.self) { Tag(n: $0) } }
                                .fixedSize()
                                .offset(x: x, y: above ? rect.minY - 34 : min(rect.maxY + 4, H - 34))
                                .allowsHitTesting(false)
                                .accessibilityHidden(true)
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
                        // one "Hidden" label per patch, on its largest rectangle
                        ForEach(Array(mask.patches.enumerated()), id: \.offset) { _, patch in
                            let r = px(patch[0])
                            let small = r.width < 60 || r.height < 24
                            Text("Hidden")
                                .font(T.text(small ? 11 : 13, bold: true, relativeTo: .caption))
                                .foregroundStyle(T.onHidden)
                                .padding(.horizontal, small ? 4 : 6).padding(.vertical, small ? 1 : 3)
                                .background(Color.black.opacity(small ? 0.55 : 0.28), in: RoundedRectangle(cornerRadius: 5))
                                .fixedSize()
                                .position(x: r.midX, y: r.midY)
                                .allowsHitTesting(false)
                                .accessibilityHidden(true)
                        }
                        // the brush: one gesture over the whole photo (VoiceOver users use the clue checklist instead)
                        if let brush {
                            Color.clear
                                .contentShape(Rectangle())
                                .gesture(DragGesture(minimumDistance: 0, coordinateSpace: .local)
                                    .onChanged { v in
                                        let col = Int(v.location.x / W * CGFloat(Grid.size)), row = Int(v.location.y / H * CGFloat(Grid.size))
                                        guard (0..<Grid.size).contains(col), (0..<Grid.size).contains(row) else { return }
                                        let i = Grid.index(row, col)
                                        if painting == nil {
                                            painting = !mask.cells.contains(i)
                                            brush.began()
                                        }
                                        if i != lastCell, let p = painting {
                                            brush.paint(i, p)
                                            lastCell = i
                                        }
                                    }
                                    .onEnded { _ in
                                        brush.ended()
                                        painting = nil
                                        lastCell = nil
                                    })
                                .accessibilityHidden(true)
                        }
                    }
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: T.rPhoto))
            .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rPhoto))
    }
}
