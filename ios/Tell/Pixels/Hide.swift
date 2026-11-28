// PIXEL PATH. Hiding clues: each hidden area is painted with one flat neutral grey. No blur, no mosaic,
// so nothing of the original colour or texture survives. The re-encode writes no metadata at all,
// so the saved copy has no EXIF, no GPS. Mirrors src/app/redact.ts.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

nonisolated enum Hide {
    /// #5f6361, the same in both themes (HIDDEN_FILL in redact.ts).
    static let fill = CGColor(srgbRed: 0x5f / 255.0, green: 0x63 / 255.0, blue: 0x61 / 255.0, alpha: 1)

    /// The upright photo with the hidden areas filled grey, at full resolution.
    static func render(_ upright: CGImage, mask: HideMask) -> CGImage? { render(upright, rects: mask.rects) }

    /// Cells only (tests, and the old 12x12 grid).
    static func render(_ upright: CGImage, hidden: Set<Int>) -> CGImage? { render(upright, rects: hidden.sorted().map(Grid.cellRect)) }

    static func render(_ upright: CGImage, rects: [CGRect]) -> CGImage? {
        let W = upright.width, H = upright.height
        guard let ctx = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        ctx.draw(upright, in: CGRect(x: 0, y: 0, width: W, height: H))
        ctx.setFillColor(fill)
        for r in rects {
            // integer edges, grown by a pixel, so no seams of the original show between touching areas
            let x0 = Int(floor(r.minX * CGFloat(W))), x1 = Int(ceil(r.maxX * CGFloat(W)))
            let y0 = Int(floor(r.minY * CGFloat(H))), y1 = Int(ceil(r.maxY * CGFloat(H)))
            // CoreGraphics has its origin at the bottom-left; rects count from the top
            ctx.fill(CGRect(x: x0 - 1, y: H - y1 - 1, width: x1 - x0 + 2, height: y1 - y0 + 2))
        }
        return ctx.makeImage()
    }

    /// JPEG with NO metadata: no EXIF, no GPS, no camera details.
    static func jpegWithoutMetadata(_ image: CGImage, quality: Double = 0.92) -> Data? {
        let out = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(dest, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
        guard CGImageDestinationFinalize(dest) else { return nil }
        return out as Data
    }
}
