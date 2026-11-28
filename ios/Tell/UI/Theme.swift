import SwiftUI
import UIKit

/// Tell design tokens. Same values as src/app/styles.css: map paper, brown contours, the magenta
/// "overprint" circle = how close a stranger gets, vegetation green = safe.
enum T {
    static func c(_ light: UInt32, _ dark: UInt32, _ la: CGFloat = 1, _ da: CGFloat = 1) -> Color {
        Color(UIColor { tc in
            let v = tc.userInterfaceStyle == .dark ? dark : light
            let a = tc.userInterfaceStyle == .dark ? da : la
            return UIColor(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255, alpha: a)
        })
    }
    static let paper = c(0xf4f7f5, 0x0f1513)
    static let raised = c(0xffffff, 0x18201d)
    static let sunken = c(0xe9eeeb, 0x121a17)
    static let ink = c(0x17211d, 0xe6ede9)
    static let ink2 = c(0x39463f, 0xbfccc5)
    static let rule = c(0xc3cec8, 0x2f3c36)
    static let ruleStrong = c(0x7f8d86, 0x6b7a73)
    static let contour = c(0xb98a5c, 0x6d5139)
    static let water = c(0x2565a0, 0x86b9ea)
    static let overprint = c(0xa1127d, 0xf07ad4)
    static let onOverprint = c(0xffffff, 0x2a0520)
    static let overprintWash = c(0xa1127d, 0xf07ad4, 0.09, 0.1)
    static let safe = c(0x1c6a45, 0x5fc993)
    static let onSafe = c(0xf4f7f5, 0x0f1513)
    static let safeWash = c(0x1c6a45, 0x5fc993, 0.1, 0.12)
    static let caution = c(0x875400, 0xe9b45a)
    static let cautionWash = c(0x875400, 0xe9b45a, 0.1, 0.12)
    static let waterWash = c(0x2565a0, 0x86b9ea, 0.12, 0.14)
    /// The "Hidden" fill on screen: neutral, carries no colour from the photo.
    static let hidden = c(0x4a524e, 0x3a423e)
    static let onHidden = Color.white

    // type: Barlow Semi Condensed (SIL OFL) for signs/headlines, SF Pro (system, Dynamic Type) for text
    static func sign(_ size: CGFloat, _ weight: Font.Weight = .semibold, relativeTo: Font.TextStyle = .title) -> Font {
        .custom(weight == .medium ? "BarlowSemiCondensed-Medium" : "BarlowSemiCondensed-SemiBold", size: size, relativeTo: relativeTo)
    }
    /// Body text: SF Pro through Dynamic Type text styles (design/tokens.json: "SF Pro on iOS for all body text"),
    /// so it follows the user's text size. Sizes map to the nearest style: 19+ title3, 17 body, 16 callout,
    /// 14-15 subheadline (15, the iOS minimum for secondary text), 13 footnote, smaller caption.
    static func text(_ size: CGFloat = 17, bold: Bool = false, relativeTo: Font.TextStyle? = nil) -> Font {
        let style: Font.TextStyle = size >= 19 ? .title3 : size >= 17 ? .body : size >= 16 ? .callout : size >= 14 ? .subheadline : size >= 13 ? .footnote : .caption
        return .system(style, design: .default, weight: bold ? .semibold : .regular)
    }
    static let code = Font.system(size: 13, design: .monospaced)

    static let rControl: CGFloat = 8
    static let rPhoto: CGFloat = 14
    static let rSheet: CGFloat = 20
}

// ---------- buttons ----------
enum BtnKind { case primary, risk, safe, ghost, quiet }

struct TellButtonStyle: ButtonStyle {
    var kind: BtnKind
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        let (bg, fg, border): (Color, Color, Color) = switch kind {
        case .primary: (T.ink, T.paper, .clear)
        case .risk: (T.overprint, T.onOverprint, .clear)
        case .safe: (T.safe, T.onSafe, .clear)
        case .ghost: (.clear, T.ink, T.ruleStrong)
        case .quiet: (.clear, T.ink, .clear)
        }
        return configuration.label
            .font(T.text(17, bold: true))
            .foregroundStyle(fg)
            .underline(kind == .quiet, color: T.ruleStrong)
            .padding(.horizontal, kind == .quiet ? 8 : 22)
            .frame(minHeight: kind == .quiet ? 44 : 54)
            .frame(maxWidth: kind == .quiet ? nil : .infinity)
            .background(bg, in: RoundedRectangle(cornerRadius: T.rControl))
            .overlay(RoundedRectangle(cornerRadius: T.rControl).strokeBorder(border, lineWidth: 1.5))
            .opacity(enabled ? 1 : 0.5)
            .offset(y: configuration.isPressed ? 1 : 0)
            .contentShape(Rectangle())
    }
}

extension View {
    func tellButton(_ kind: BtnKind) -> some View { buttonStyle(TellButtonStyle(kind: kind)) }
    /// The raised "sheet" card.
    func sheet() -> some View {
        padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(T.raised, in: RoundedRectangle(cornerRadius: T.rSheet))
            .shadow(color: Color.black.opacity(0.10), radius: 14, y: 8)
    }
}

// ---------- icons (same drawings as src/app/icons.tsx) ----------
struct MarkIcon: View {
    var body: some View {
        Canvas { ctx, size in
            let s = size.width / 28
            ctx.stroke(Path(ellipseIn: CGRect(x: 2.5 * s, y: 2.5 * s, width: 23 * s, height: 23 * s)), with: .color(T.overprint), lineWidth: 3 * s)
            var p = Path()
            p.move(to: CGPoint(x: 14 * s, y: 8.5 * s)); p.addLine(to: CGPoint(x: 19 * s, y: 17.5 * s)); p.addLine(to: CGPoint(x: 9 * s, y: 17.5 * s)); p.closeSubpath()
            ctx.fill(p, with: .color(T.ink))
        }
        .accessibilityHidden(true)
    }
}

struct HereIcon: View {
    var body: some View {
        Canvas { ctx, size in
            let s = size.width / 24
            var p = Path()
            p.move(to: CGPoint(x: 12 * s, y: 5 * s)); p.addLine(to: CGPoint(x: 19 * s, y: 18 * s)); p.addLine(to: CGPoint(x: 5 * s, y: 18 * s)); p.closeSubpath()
            ctx.fill(p, with: .color(T.ink))
        }
        .accessibilityHidden(true)
    }
}

/// SF Symbols that match the web's line icons.
enum Sym {
    static let device = "cpu"
    static let cloud = "cloud"
    static let photo = "photo"
    static let hide = "square.grid.2x2.fill"
    static let check = "checkmark"
    static let stop = "nosign"
    static let hourglass = "hourglass"
    static let offline = "wifi.slash"
    static let download = "arrow.down.to.line"
    static let back = "chevron.left"
}

// ---------- pills ----------
struct Pill: View {
    var text: String
    var symbol: String?
    var tint: Color = T.ink
    var dev = false
    var body: some View {
        HStack(spacing: 6) {
            if let symbol { Image(systemName: symbol).font(.system(size: 14, weight: .semibold)).foregroundStyle(tint) }
            // short words on one line; at very large text sizes the bar wraps the pills instead (Bar)
            Text(text).font(T.text(14, bold: true)).foregroundStyle(dev ? T.caution : T.ink)
                .lineLimit(1).fixedSize()
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 5)
        .frame(minHeight: 30)
        .accessibilityElement(children: .combine)
        .background(dev ? T.cautionWash : T.raised, in: Capsule())
        .overlay(Capsule().strokeBorder(dev ? T.caution : T.ruleStrong, lineWidth: 1.5))
    }
}

/// Loud dev-only banner (striped, caution colour), like .devbar on the web.
struct DevBar: View {
    var text: String
    var body: some View {
        Text(text)
            .font(T.text(15, bold: true))
            .foregroundStyle(T.caution)
            .padding(.horizontal, 14).padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                ZStack {
                    T.raised
                    Canvas { ctx, size in
                        var x: CGFloat = -size.height
                        while x < size.width {
                            var p = Path()
                            p.move(to: CGPoint(x: x, y: size.height)); p.addLine(to: CGPoint(x: x + size.height, y: 0))
                            p.addLine(to: CGPoint(x: x + size.height + 14, y: 0)); p.addLine(to: CGPoint(x: x + 14, y: size.height)); p.closeSubpath()
                            ctx.fill(p, with: .color(T.cautionWash))
                            x += 28
                        }
                    }
                }
            )
            .clipShape(RoundedRectangle(cornerRadius: T.rControl))
            .overlay(RoundedRectangle(cornerRadius: T.rControl).strokeBorder(T.caution, lineWidth: 2))
            .accessibilityAddTraits(.isStaticText)
    }
}

/// The number tag on clue boxes.
struct Tag: View {
    var n: Int
    var bg: Color = T.overprint
    var fg: Color = T.onOverprint
    var body: some View {
        Text("\(n)")
            .font(T.sign(19))
            .foregroundStyle(fg)
            .frame(minWidth: 30, minHeight: 30)
            .padding(.horizontal, 2)
            .background(bg, in: RoundedRectangle(cornerRadius: 6))
            .shadow(color: .black.opacity(0.3), radius: 1.5, y: 1)
    }
}

/// "Google Maps" exactly as Google requires: unmodified, not translated, never wrapped, weight 400.
struct GoogleMapsText: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        Text(verbatim: "Google Maps")
            .font(.system(size: 14, weight: .regular))
            .foregroundStyle(scheme == .dark ? Color.white : Color(red: 0x5e / 255, green: 0x5e / 255, blue: 0x5e / 255))
            .lineLimit(1)
            .fixedSize()
    }
}
