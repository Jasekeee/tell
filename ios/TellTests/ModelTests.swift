import CoreGraphics
import Foundation
import ImageIO
import Testing
import UniformTypeIdentifiers
@testable import Tell

@Suite("Geo")
struct GeoTests {
    @Test func haversine() {
        // London → Paris ≈ 343.5 km
        let d = haversineMeters(Gps(lat: 51.5074, lng: -0.1278), Gps(lat: 48.8566, lng: 2.3522))
        #expect(abs(d - 343_500) < 1_500)
        #expect(haversineMeters(Gps(lat: 10, lng: 10), Gps(lat: 10, lng: 10)) == 0)
    }
    @Test func decadeRings() {
        #expect([9.0, 99, 999, 9_999, 99_999, 999_999, 2e6].map(levelOfMeters) == [.door, .street, .district, .city, .region, .country, .none])
    }
    @Test func format() {
        #expect(fmtDistance(468).n == "468")
        #expect(fmtDistance(2_132_000).n == "2132")
        #expect(fmtDistance(1_500).n == "1.5")
        #expect(fmtDistance(1_500).u == "km")
    }
}

@Suite("Regions and clues (mirrors src/app/app.test.ts)")
struct RegionTests {
    let G = Grid.size
    func clue(_ t: String, _ type: ClueType = .street_sign) -> Clue { Clue(type: type, text: t, region: "center", confidence: 1) }

    @Test func cells() {
        #expect(Grid.clueCells("center").count == 32 * 32)
        #expect(Grid.readBox("r1c1/bottom-right")?.rect == Grid.Rect(r0: 80, c0: 80, r1: 96, c1: 96))
        #expect(Grid.clueCells("somewhere").isEmpty)
    }
    @Test func newClues() {
        let full = [clue("Třída Tomáše Bati Zlín-město", .shop_sign)]
        #expect(!isNewClue(clue("Trída Tomáše Bati"), full))
        #expect(isNewClue(clue("32", .house_number), full))
    }
    @Test func echoesDropped() {
        let list = GeneratedClueList(clues: [
            GeneratedClue(type: "architecture", text: "Soviet-era 9-storey panel block", region: "left", confidence: 0.9),
            GeneratedClue(type: "vegetation", text: "palm trees.", region: "top", confidence: 0.8),
            GeneratedClue(type: "house_number", text: " 27 ", region: "center", confidence: 1.4),
            GeneratedClue(type: "spaceship", text: "X", region: "nowhere", confidence: 0.5),
        ])
        let c = ClueReader.clean(list, part: "tile r1c0")
        #expect(c.map(\.text) == ["27", "X"])
        #expect(c[0].region == "r1c0/center")
        #expect(c[0].confidence == 1)
        #expect(c[1].type == .other)
        #expect(c[1].region == "")
    }
    @Test func shownNumbersHouseNumbersFirst() {
        let clues = [Clue(type: .street_sign, text: "LARKSPUR LANE", region: "r0c1/right", confidence: 1),
                     Clue(type: .house_number, text: "27", region: "r0c0/bottom-right", confidence: 1),
                     Clue(type: .vegetation, text: "Potted shrub", region: "r1c0/bottom-left", confidence: 0.8)]
        let s = shownClues(clues)
        #expect(s.map(\.text) == ["27", "LARKSPUR LANE", "Potted shrub"])
        #expect(s.map(\.n) == [1, 2, nil])
        #expect(!s[0].hideCells.isEmpty)
        #expect(stillReadable(s, [clues[0]]) == [s[1].id])
    }
    @Test func merge() {
        let a = Clue(type: .house_number, text: "32", region: "top-right", confidence: 0.9)
        let b = Clue(type: .house_number, text: "32", region: "r0c1/bottom-left", confidence: 0.9)
        #expect(mergeClues([[a], [b]]) == [b]) // equal confidence: the finer closer-look position wins
    }
}

@Suite("Hiding and saving")
struct HideTests {
    func image(_ w: Int, _ h: Int) -> CGImage {
        let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        ctx.setFillColor(CGColor(srgbRed: 1, green: 0, blue: 0, alpha: 1))
        ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
        return ctx.makeImage()!
    }
    func jpegWithGps(_ img: CGImage) -> Data {
        let out = NSMutableData()
        let dest = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil)!
        let gps: [CFString: Any] = [kCGImagePropertyGPSLatitude: 49.2254956, kCGImagePropertyGPSLatitudeRef: "N",
                                    kCGImagePropertyGPSLongitude: 17.6690283, kCGImagePropertyGPSLongitudeRef: "E"]
        CGImageDestinationAddImage(dest, img, [kCGImagePropertyGPSDictionary: gps] as CFDictionary)
        CGImageDestinationFinalize(dest)
        return out as Data
    }
    func pixel(_ img: CGImage, _ x: Int, _ y: Int) -> (Int, Int, Int) {
        var buf = [UInt8](repeating: 0, count: 4)
        let ctx = CGContext(data: &buf, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        ctx.draw(img, in: CGRect(x: -x, y: -(img.height - 1 - y), width: img.width, height: img.height))
        return (Int(buf[0]), Int(buf[1]), Int(buf[2]))
    }

    @Test("EXIF GPS is read locally, and the saved copy has none")
    func gpsRemoved() throws {
        let src = jpegWithGps(image(240, 120))
        let gps = try #require(ImagePrep.readGps(src))
        #expect(abs(gps.lat - 49.2254956) < 1e-6)
        let upright = try #require(ImagePrep.uprightImage(src))
        let hidden = try #require(Hide.render(upright, hidden: [0]))
        let saved = try #require(Hide.jpegWithoutMetadata(hidden))
        #expect(ImagePrep.readGps(saved) == nil)
        let props = CGImageSourceCopyPropertiesAtIndex(CGImageSourceCreateWithData(saved as CFData, nil)!, 0, nil) as? [CFString: Any] ?? [:]
        #expect(props[kCGImagePropertyGPSDictionary] == nil)
    }

    @Test("hidden cells are flat grey, top-left cell 0 is at the top-left")
    func greyFill() throws {
        let img = image(240, 120)
        let out = try #require(Hide.render(img, hidden: Set(Grid.rectCells(Grid.Rect(r0: 0, c0: 0, r1: 12, c1: 12)))))
        let (r, g, b) = pixel(out, 5, 3)          // inside cell 0 (top-left)
        #expect(abs(r - 0x5f) <= 2 && abs(g - 0x63) <= 2 && abs(b - 0x61) <= 2)
        let (r2, _, _) = pixel(out, 5, 115)       // bottom-left stays red
        #expect(r2 > 240)
    }

    @Test("tiles are quarters of the full-resolution photo, each at most 1024 px")
    func tiles() {
        let t = ImagePrep.tiles2x2(image(3000, 2000))
        #expect(t.map(\.label) == ["tile r0c0", "tile r0c1", "tile r1c0", "tile r1c1"])
        #expect(t.allSatisfy { max($0.image.width, $0.image.height) <= 1024 })
        #expect(ImagePrep.fullImage(image(3000, 2000)).image.width == 1024)
    }
}

@Suite("Exact text boxes (Vision, on device)")
struct TextLocatorTests {
    let lines = [
        TextLocator.Line(text: "27", box: CGRect(x: 0.44, y: 0.42, width: 0.06, height: 0.07)),
        TextLocator.Line(text: "• LARKSPUR LANE •", box: CGRect(x: 0.67, y: 0.30, width: 0.24, height: 0.04)),
        TextLocator.Line(text: "Třída Tomáše", box: CGRect(x: 0.10, y: 0.20, width: 0.30, height: 0.05)),
        TextLocator.Line(text: "Bati", box: CGRect(x: 0.10, y: 0.26, width: 0.10, height: 0.05)),
        TextLocator.Line(text: "Room 127b", box: CGRect(x: 0.0, y: 0.9, width: 0.2, height: 0.05)),
    ]
    func clue(_ t: String, _ type: ClueType = .street_sign) -> Clue { Clue(type: type, text: t, region: "center", confidence: 1) }

    @Test func snaps() throws {
        let placed = TextLocator.place([clue("27", .house_number), clue("Larkspur Lane"), clue("Trida Tomase Bati"), clue("red brick wall", .architecture)], lines)
        #expect(placed[0].region == "box:0.4400,0.4200,0.0600,0.0700")
        #expect(placed[1].region.hasPrefix("box:0.6700,0.3000"))
        let b = try #require(Grid.exactBox(placed[2].region))   // two lines joined into one box
        #expect(abs(b.minY - 0.20) < 1e-3 && abs(b.maxY - 0.31) < 1e-3)
        #expect(placed[3].region == "center")                    // no text: keeps its coarse cell
    }
    @Test func shortNumbersNeedAWholeToken() {
        #expect(TextLocator.box(for: clue("12", .house_number), in: lines) == nil) // "127b" must not match "12"
    }
    @Test func boxCells() {
        let b = Grid.readBox("box:0.4400,0.4200,0.0600,0.0700")
        #expect(b?.rect == Grid.Rect(r0: 40, c0: 42, r1: 48, c1: 48) && b?.quality == .fine)
        #expect(Grid.hideRect(b!.rect) == Grid.Rect(r0: 39, c0: 41, r1: 49, c1: 49))   // + 18 % per side, at least 1 cell
        #expect(Grid.clueCells("box:nonsense").isEmpty)
    }
}
