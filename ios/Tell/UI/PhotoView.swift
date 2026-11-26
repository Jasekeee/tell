import SwiftUI
import UIKit

/// The photo with clue boxes, grey "Hidden" cells, the reading scan, and (in Fix) a tappable 12x12 grid.
/// Mirrors src/app/PhotoView.tsx.
struct PhotoView: View {
    var image: UIImage
    var alt: String
    var tags: [TagGroup] = []
    var hidden: Set<Int> = []
    /// Fix mode: every cell becomes a toggle.
    var onToggle: ((Int) -> Void)?
    /// Reading: "full" outlines the photo; 0-3 highlights that quarter.
    var scan: Scan? = nil

    enum Scan: Equatable { case full, quarter(Int) }

    var body: some View {
        Image(uiImage: image)
            .resizable()
            .aspectRatio(contentMode: .fit)
            .accessibilityLabel(alt)
            .overlay {
                GeometryReader { geo in
                    let W = geo.size.width, H = geo.size.height
                    let cw = W / CGFloat(Grid.size), ch = H / CGFloat(Grid.size)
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
                        // hidden cells (flat grey)
                        ForEach(Array(hidden), id: \.self) { i in
                            let (row, col) = Grid.rc(i)
                            Rectangle().fill(T.hidden)
                                .frame(width: cw + 0.6, height: ch + 0.6)
                                .offset(x: CGFloat(col) * cw, y: CGFloat(row) * ch)
                                .allowsHitTesting(false)
                        }
                        // tap grid
                        if let onToggle {
                            ForEach(0..<(Grid.size * Grid.size), id: \.self) { i in
                                let (row, col) = Grid.rc(i)
                                Rectangle()
                                    .fill(Color.white.opacity(0.001))
                                    .overlay(Rectangle().strokeBorder(Color.white.opacity(hidden.contains(i) ? 0 : 0.3), lineWidth: 0.5))
                                    .frame(width: cw, height: ch)
                                    .offset(x: CGFloat(col) * cw, y: CGFloat(row) * ch)
                                    .onTapGesture { onToggle(i) }
                                    .accessibilityElement()
                                    .accessibilityLabel("Row \(row + 1), column \(col + 1): \(hidden.contains(i) ? "hidden" : "visible")")
                                    .accessibilityAddTraits(.isButton)
                            }
                        }
                        // one "Hidden" label per connected group
                        ForEach(Array(Grid.components(hidden).enumerated()), id: \.offset) { _, comp in
                            if let b = Grid.box(comp) {
                                Text("Hidden")
                                    .font(T.text(13, bold: true))
                                    .foregroundStyle(T.onHidden)
                                    .padding(.horizontal, 6).padding(.vertical, 3)
                                    .background(Color.black.opacity(0.28), in: RoundedRectangle(cornerRadius: 5))
                                    .fixedSize()
                                    .position(x: (b.minX + b.width / 2) * W, y: (b.minY + b.height / 2) * H)
                                    .allowsHitTesting(false)
                            }
                        }
                        // clue boxes with number tags
                        ForEach(Array(tags.enumerated()), id: \.offset) { _, g in
                            let rect = CGRect(x: g.box.minX * W, y: g.box.minY * H, width: g.box.width * W, height: g.box.height * H)
                            RoundedRectangle(cornerRadius: 4)
                                .strokeBorder(T.overprint, lineWidth: 3)
                                .overlay(RoundedRectangle(cornerRadius: 4).strokeBorder(Color.white.opacity(0.6), lineWidth: 1).padding(3))
                                .overlay(alignment: g.atRight ? .topTrailing : .topLeading) {
                                    HStack(spacing: 4) { ForEach(g.nums, id: \.self) { Tag(n: $0) } }.padding(4)
                                }
                                .frame(width: rect.width, height: rect.height)
                                .offset(x: rect.minX, y: rect.minY)
                                .opacity(onToggle != nil ? 0.9 : 1)
                                .allowsHitTesting(false)
                        }
                    }
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: T.rPhoto))
            .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rPhoto))
    }
}
