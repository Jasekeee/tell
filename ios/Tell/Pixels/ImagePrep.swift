// PIXEL PATH. Everything in ios/Tell/Pixels touches the photo's pixels and must stay on this device.
// Forbidden here (enforced by TellTests/PrivacyGuardTests): any cloud model, Firebase, networking.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// One image handed to the on-device reader: the whole photo, or one quarter of it.
struct ImagePart: @unchecked Sendable {
    /// "full", or "tile r0c1" for the closer look.
    let label: String
    let image: CGImage
    var size: String { "\(image.width)x\(image.height)" }
}

nonisolated enum ImagePrep {
    /// Longest side handed to the reader. Mirrors src/image.ts (≤1024 px).
    static let maxSide = 1024

    /// Decodes the photo upright (EXIF orientation applied) at full resolution. Local only.
    static func uprightImage(_ data: Data) -> CGImage? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any] else { return nil }
        let w = props[kCGImagePropertyPixelWidth] as? Int ?? 0, h = props[kCGImagePropertyPixelHeight] as? Int ?? 0
        let opts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: max(w, h, 1),
            kCGImageSourceShouldCacheImmediately: true,
        ]
        return CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary)
    }

    /// Redraws `image` so its longest side is at most `maxSide`.
    static func fit(_ image: CGImage, maxSide: Int = maxSide) -> CGImage {
        let longest = max(image.width, image.height)
        guard longest > maxSide else { return image }
        let scale = Double(maxSide) / Double(longest)
        let w = max(1, Int((Double(image.width) * scale).rounded())), h = max(1, Int((Double(image.height) * scale).rounded()))
        guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return image }
        ctx.interpolationQuality = .high
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        return ctx.makeImage() ?? image
    }

    static func fullImage(_ upright: CGImage) -> ImagePart {
        ImagePart(label: "full", image: fit(upright))
    }

    /// 2x2 quarters cut from the ORIGINAL resolution, so small text gets 4x the pixels. Mirrors tiles2x2.
    static func tiles2x2(_ upright: CGImage) -> [ImagePart] {
        let W = upright.width, H = upright.height
        var out: [ImagePart] = []
        for r in 0..<2 {
            for c in 0..<2 {
                let x0 = c * W / 2, y0 = r * H / 2
                let rect = CGRect(x: x0, y: y0, width: (c == 0 ? W / 2 : W - W / 2), height: (r == 0 ? H / 2 : H - H / 2))
                if let crop = upright.cropping(to: rect) {
                    out.append(ImagePart(label: "tile r\(r)c\(c)", image: fit(crop)))
                }
            }
        }
        return out
    }

    /// Reads EXIF GPS locally. Never sent anywhere. Mirrors src/exif.ts.
    static func readGps(_ data: Data) -> Gps? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
              let gps = props[kCGImagePropertyGPSDictionary] as? [CFString: Any],
              let lat = (gps[kCGImagePropertyGPSLatitude] as? NSNumber)?.doubleValue,
              let lng = (gps[kCGImagePropertyGPSLongitude] as? NSNumber)?.doubleValue else { return nil }
        let latRef = gps[kCGImagePropertyGPSLatitudeRef] as? String ?? "N"
        let lngRef = gps[kCGImagePropertyGPSLongitudeRef] as? String ?? "E"
        let g = Gps(lat: latRef.uppercased() == "S" ? -lat : lat, lng: lngRef.uppercased() == "W" ? -lng : lng)
        guard g.lat.isFinite, g.lng.isFinite, abs(g.lat) <= 90, abs(g.lng) <= 180, !(g.lat == 0 && g.lng == 0) else { return nil }
        return g
    }
}
