import Foundation
import Testing

/// Source-scan guards for the non-negotiable rules. They read the app's own Swift files (the Simulator can
/// read the Mac's file system), strip comments, and fail if a forbidden symbol shows up where it must not.
@Suite("Privacy guards (source scan)")
struct PrivacyGuardTests {
    static let appDir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Tell")

    static func swiftFiles(_ sub: String = "") -> [URL] {
        let dir = sub.isEmpty ? appDir : appDir.appendingPathComponent(sub)
        let e = FileManager.default.enumerator(at: dir, includingPropertiesForKeys: nil)
        return (e?.allObjects as? [URL] ?? []).filter { $0.pathExtension == "swift" }
    }

    /// The file's code with `//` line comments and `/* */` blocks removed (URLs like https:// survive).
    static func code(_ url: URL) throws -> String {
        let s = try String(contentsOf: url, encoding: .utf8)
        return s.replacing(/\/\*[\s\S]*?\*\//, with: "")
            .split(separator: "\n", omittingEmptySubsequences: false)
            .map { line in line.replacing(/(^|\s)\/\/.*$/, with: "") }
            .joined(separator: "\n")
    }

    static func hits(_ files: [URL], _ patterns: [String]) throws -> [String] {
        var out: [String] = []
        for f in files {
            let c = try code(f)
            for p in patterns where c.range(of: p, options: .regularExpression) != nil {
                out.append("\(f.lastPathComponent): \(p)")
            }
        }
        return out
    }

    @Test("the scan can see the app's sources")
    func seesSources() {
        let names = Set(Self.swiftFiles().map(\.lastPathComponent))
        #expect(names.isSuperset(of: ["ClueReader.swift", "ImagePrep.swift", "Hide.swift", "Stranger.swift", "StrangerPrompt.swift", "Engine.swift"]))
    }

    @Test("no off-device model exists anywhere in the app")
    func noCloudModelsAnywhere() throws {
        // Private Cloud Compute runs on Apple's servers; Firebase's Gemini adapter for LanguageModelSession
        // would upload an image Attachment with no other code change. Neither may exist in Tell at all.
        let bad = try Self.hits(Self.swiftFiles(), ["PrivateCloudComputeLanguageModel", "GeminiLanguageModel", "geminiLanguageModel", "HybridModel", "GenerativeModelSession"])
        #expect(bad.isEmpty, "Forbidden models: \(bad)")
    }

    @Test("the pixel path uses only Apple's on-device SystemLanguageModel")
    func pixelPathIsOnDeviceOnly() throws {
        let pixel = Self.swiftFiles("Pixels")
        #expect(pixel.count >= 4)
        let bad = try Self.hits(pixel, [
            "import\\s+Firebase", "FirebaseAI", "generativeModel\\(", "generateContent",
            "URLSession", "URLRequest", "Network\\b", "NWConnection",
            "some\\s+LanguageModel\\b", "any\\s+LanguageModel\\b", "LanguageModelExecutor",
        ])
        #expect(bad.isEmpty, "Pixel path must stay on device: \(bad)")

        let reader = try Self.code(Self.appDir.appendingPathComponent("Pixels/ClueReader.swift"))
        #expect(reader.contains("static var model: SystemLanguageModel { SystemLanguageModel.default }"))
        // every session is made with that model, and only that model
        let sessions = reader.matches(of: /LanguageModelSession\(([^)]*)\)/).map { String($0.1) }
        #expect(!sessions.isEmpty)
        #expect(sessions.allSatisfy { $0 == "model: model" }, "sessions: \(sessions)")
        #expect(reader.contains("samplingMode: .greedy"))
    }

    @Test("the cloud path never touches pixels, regions or locations")
    func cloudPathIsTextOnly() throws {
        let cloud = Self.swiftFiles("Cloud")
        #expect(cloud.count >= 3)
        let bad = try Self.hits(cloud, [
            "\\bCGImage\\b", "\\bUIImage\\b", "\\bCIImage\\b", "\\bImagePart\\b", "InlineDataPart", "FileDataPart",
            "\\bPhotoInput\\b", "\\bGps\\b", "\\.region\\b", "\\.confidence\\b",
            "toolConfig", "retrievalConfig", "RetrievalConfig", "latLng", "LatLng",
            "import\\s+FoundationModels", "import\\s+ImageIO", "import\\s+Photos",
        ])
        #expect(bad.isEmpty, "Cloud path must be text only: \(bad)")

        let stranger = try Self.code(Self.appDir.appendingPathComponent("Cloud/Stranger.swift"))
        // the only content ever handed to the model is the request's prompt string
        let calls = stranger.matches(of: /generateContent\(([^)]*)\)/).map { String($0.1) }
        #expect(calls == ["req.prompt"], "generateContent calls: \(calls)")
        #expect(stranger.contains("useLimitedUseAppCheckTokens: true"))
        #expect(stranger.contains("thinkingLevel: .low"))
    }

    @Test("the engine hands pixels only to the reader, and the cloud only clues")
    func engineWiring() throws {
        let engine = try Self.code(Self.appDir.appendingPathComponent("Engine/Engine.swift"))
        #expect(engine.contains("Stranger.askWithFallback(clues: clues, grounding: grounding)"))
        #expect(engine.matches(of: /askWithFallback\(/).count == 1)
    }

    @Test("dev stand-ins are stripped from Release")
    func devStrippedFromRelease() throws {
        let standIn = try String(contentsOf: Self.appDir.appendingPathComponent("Dev/StandIn.swift"), encoding: .utf8)
        #expect(standIn.contains("#if DEBUG"))
        let yml = try String(contentsOf: Self.appDir.deletingLastPathComponent().appendingPathComponent("project.yml"), encoding: .utf8)
        #expect(yml.contains("EXCLUDED_SOURCE_FILE_NAMES: \"DevFixtures.json StandIn.swift\""))
        // every other mention of the dev switches is behind #if DEBUG
        for f in Self.swiftFiles() where f.lastPathComponent != "StandIn.swift" {
            let lines = try String(contentsOf: f, encoding: .utf8).split(separator: "\n", omittingEmptySubsequences: false).map(String.init)
            // stack of open #if blocks: (is it about DEBUG, negated?, now in its #else?)
            var stack: [(debug: Bool, negated: Bool, inElse: Bool)] = []
            func debugOnly() -> Bool { stack.contains { $0.debug && ($0.negated == $0.inElse) } }
            for line in lines {
                let t = line.trimmingCharacters(in: .whitespaces)
                if t.hasPrefix("#if") {
                    stack.append((t.contains("DEBUG"), t.contains("!DEBUG"), false))
                } else if t.hasPrefix("#else"), !stack.isEmpty {
                    stack[stack.count - 1].inElse = true
                } else if t.hasPrefix("#endif"), !stack.isEmpty {
                    stack.removeLast()
                }
                let usesDev = line.contains("DevFlags") || line.contains("DevStandIn") || line.contains("DevRecorded") || line.contains("devAutostart")
                if usesDev && !t.hasPrefix("//") && !t.hasPrefix("func devAutostart") { #expect(debugOnly(), "\(f.lastPathComponent): \(t)") }
            }
        }
    }
}
