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

    /// The upright photo with the hidden cells (96x96 mask) filled grey, at full resolution. Each row run is painted
    /// with integer pixel edges grown by 1 px on every side, so no seam of the original survives (hide-spec section 7).
    static func render(_ upright: CGImage, hidden: Set<Int>) -> CGImage? {
        let W = upright.width, H = upright.height, n = Grid.size
        guard let ctx = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        ctx.draw(upright, in: CGRect(x: 0, y: 0, width: W, height: H))
        ctx.setFillColor(fill)
        for run in Grid.rowRuns(hidden) {
            let x0 = Int(floor(Double(run.c0 * W) / Double(n))), x1 = Int(ceil(Double(run.c1 * W) / Double(n)))
            let y0 = Int(floor(Double(run.row * H) / Double(n))), y1 = Int(ceil(Double((run.row + 1) * H) / Double(n)))
            // CoreGraphics has its origin at the bottom-left; grid rows count from the top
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
