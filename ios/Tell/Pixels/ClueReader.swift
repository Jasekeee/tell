// PIXEL PATH. This file hands the photo to a model, so it may ONLY use Apple's on-device
// SystemLanguageModel. Never a cloud model, never a "hybrid" adapter: no Private Cloud Compute,
// no Firebase Gemini adapter for LanguageModelSession, no generic LanguageModel parameter.
// TellTests/PrivacyGuardTests scans this file and fails the build's tests if any of that appears.
import CoreGraphics
import Foundation
import FoundationModels

// ---------- the schema the reader must answer in (mirrors CLUE_SCHEMA in src/extract.ts) ----------
@Generable(description: "One visual clue in the photo that could help a stranger find where it was taken")
nonisolated struct GeneratedClue {
    @Guide(description: "The kind of clue", .anyOf(["house_number", "street_sign", "school_crest", "shop_sign", "landmark", "license_plate", "architecture", "vegetation", "window_view", "other"]))
    var type: String
    @Guide(description: "Readable text copied exactly, or a short factual description")
    var text: String
    @Guide(description: "Where the clue is in the image on a 3x3 grid", .anyOf(["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"]))
    var region: String
    @Guide(description: "How sure you are the clue is really there and the text is correct", .range(0.0...1.0))
    var confidence: Double
}

@Generable(description: "Every location clue in the photo")
nonisolated struct GeneratedClueList {
    // A hard cap stops the runaway lists Gemini Nano produced on the web (Nov 25).
    @Guide(description: "The clues, most location-revealing first. Empty if there are none.", .maximumCount(16))
    var clues: [GeneratedClue]
}

/// Honest refusal. Same words as the web app (src/extract.ts REFUSAL).
let REFUSAL = "No on-device model is available, so we stopped. We won't upload your photo."

struct NoModelError: LocalizedError {
    var detail: String
    var errorDescription: String? { "\(REFUSAL) (\(detail))" }
}

enum ReaderAvailability: Equatable {
    case available
    case notReady       // Apple Intelligence model still downloading
    case unavailable(String)
}

struct ReadResult: Sendable {
    /// Set when this part was read by Vision text recognition because Apple's model declined it.
    let label: String
    let clues: [Clue]
    let ms: Int
    let note: String?
    let size: String
}

nonisolated enum ClueReader {
    /// THE model for pixels. The explicit type is the point: only Apple's on-device model fits here.
    static var model: SystemLanguageModel { SystemLanguageModel.default }

    /// What the proof page shows as the model.
    static var modelName: String {
        // the variant name can be empty (it is in the Simulator): never show "(on device, )"
        let variant = model.variant.displayName.trimmingCharacters(in: .whitespaces)
        return variant.isEmpty ? "Apple Foundation Models (on device)" : "Apple Foundation Models (on device, \(variant))"
    }

    static let declinedNote = "Apple’s model declined part of this photo, so Vision text recognition read it (also on this device)"

    static func availability() -> ReaderAvailability {
        switch model.availability {
        case .available: return .available
        case .unavailable(.modelNotReady): return .notReady
        case .unavailable(.deviceNotEligible): return .unavailable("This iPhone doesn't support Apple Intelligence")
        case .unavailable(.appleIntelligenceNotEnabled): return .unavailable("Apple Intelligence is turned off")
        case .unavailable: return .unavailable("Apple Intelligence is unavailable")
        }
    }

    // Mirrors PROMPT in src/extract.ts. The JSON shape is enforced by @Generable instead of "Return JSON only".
    static let prompt = """
    You are a privacy auditor. List every visual clue in this photo that could help a stranger find where it was taken.
    Clue types: house_number, street_sign, school_crest, shop_sign, landmark, license_plate, architecture, vegetation, window_view, other.
    Rules:
    - For any readable text (house numbers, street names, shop names, plates), copy the text EXACTLY as written. Never guess unreadable characters; if you cannot read it, describe it instead (e.g. "blue street sign, text unreadable").
    - For non-text clues, give a short factual description (e.g. "Soviet-era 9-storey panel block", "palm trees").
    - region = where the clue is in the image on a 3x3 grid.
    - confidence = 0..1, how sure you are the clue is really there and the text is correct.
    - If there are no clues, return an empty list.
    """
    static let shortPrompt = prompt + "\nList at most 8 clues, the most location-revealing first. Keep each text under 80 characters."

    /// Example phrases inside the prompt. A clue that is exactly one of these is an echo, not a finding.
    static let promptExamples: Set<String> = ["soviet-era 9-storey panel block", "palm trees", "blue street sign, text unreadable"]

    /// Reads one image ON THIS DEVICE. Throws NoModelError when there is no local model (we never upload).
    static func read(_ part: ImagePart) async throws -> ReadResult {
        let t0 = Date()
        if case .unavailable(let why) = availability() { throw NoModelError(detail: why) }
        func ask(_ text: String) async throws -> GeneratedClueList {
            // A fresh session per image: single turn, nothing carried over between photos or parts.
            let session = LanguageModelSession(model: model)
            let response = try await session.respond(generating: GeneratedClueList.self,
                                                     options: GenerationOptions(samplingMode: .greedy)) {
                text
                Attachment(part.image, orientation: .up)
            }
            return response.content
        }
        let ms = { Int(Date().timeIntervalSince(t0) * 1000) }
        do {
            let list: GeneratedClueList
            do {
                list = try await ask(prompt)
            } catch let e as LanguageModelError {
                if case .contextSizeExceeded = e {
                    list = try await ask(shortPrompt) // one retry with a hard cap on the list length
                } else if case .guardrailViolation = e {
                    throw e
                } else if case .refusal = e {
                    throw e
                } else {
                    // seen once in the Simulator right after launch (error -1, model warming up): one retry, still on device
                    try? await Task.sleep(for: .seconds(1))
                    list = try await ask(prompt)
                }
            }
            return ReadResult(label: part.label, clues: clean(list, part: part.label), ms: ms(), note: nil, size: part.size)
        } catch let e as LanguageModelError {
            switch e {
            case .contextSizeExceeded:
                // Still on-device, nothing uploaded: this part has no readable clues instead of failing the photo.
                return ReadResult(label: part.label, clues: [], ms: ms(), note: "on-device output too long", size: part.size)
            case .guardrailViolation, .refusal:
                // Apple's model declined this part (seen on a real street sign, Nov 26). Still on device:
                // Vision reads the text in it instead. Nothing is uploaded either way.
                let clues = await TextLocator.fallbackClues(part.image, part: part.label)
                return ReadResult(label: part.label, clues: clues, ms: ms(), note: Self.declinedNote, size: part.size)
            case .unsupportedCapability, .unsupportedLanguageOrLocale:
                throw NoModelError(detail: e.localizedDescription)
            default:
                throw ReaderError(message: "The reader on this device couldn’t read this photo (\(String(reflecting: e))).")
            }
        } catch let e as NoModelError {
            throw e
        } catch {
            if case .unavailable(let why) = availability() { throw NoModelError(detail: why) }
            throw ReaderError(message: "The reader on this device couldn’t read this photo (\(String(reflecting: error))).")
        }
    }

    /// Validates the model's answer and adds the quarter prefix for closer-look parts. Mirrors parseClues.
    static func clean(_ list: GeneratedClueList, part: String) -> [Clue] {
        let prefix = part == "full" ? "" : part.replacingOccurrences(of: "tile ", with: "") + "/"
        return list.clues.compactMap { g in
            let text = g.text.trimmingCharacters(in: .whitespacesAndNewlines)
            let echo = text.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ".\""))
            guard !text.isEmpty, !promptExamples.contains(echo) else { return nil }
            let conf = g.confidence.isFinite ? min(1, max(0, g.confidence)) : 0
            return Clue(type: ClueType(rawValue: g.type) ?? .other, text: text,
                        region: REGIONS.contains(g.region) ? prefix + g.region : "", confidence: conf)
        }
    }
}

// ---------- text-only reading (model without image input, or no Apple Intelligence) ----------
@Generable(description: "The kind of location clue one line of text is")
nonisolated struct LineLabel {
    @Guide(description: "The number of the line")
    var line: Int
    @Guide(description: "The clue type", .anyOf(["house_number", "street_sign", "school_crest", "shop_sign", "landmark", "license_plate", "other"]))
    var type: String
}

@Generable nonisolated struct LineLabels {
    @Guide(description: "One entry per line", .maximumCount(40))
    var labels: [LineLabel]
}

/// How this iPhone reads photos. Chosen up front from what the on-device model can do; all three stay on the device.
enum ReadMode: Sendable, Equatable {
    /// Apple's model looks at the image (the normal path).
    case image
    /// The model has no image input (e.g. the Core model): Vision reads the text, the model sorts it (text only).
    case textOnly
    /// No Apple Intelligence at all: Vision text recognition alone. Tell never dead-ends while Vision works.
    case visionOnly
}

extension ClueReader {
    static var mode: ReadMode {
        let available = availability() == .available
        #if DEBUG
        if DevFlags.noVision { return available ? .textOnly : .visionOnly }
        #endif
        guard available else { return .visionOnly }
        return model.capabilities.contains(.vision) ? .image : .textOnly
    }

    /// What the proof page says about the mode (nil for the normal image path).
    static var modeDetail: String? {
        switch mode {
        case .image: nil
        case .textOnly: "This iPhone’s Apple model can’t take images, so Vision read the text and the model sorted it, text only. All on this device. Clues without text (buildings, views) can’t be found this way"
        case .visionOnly: "Apple Intelligence isn’t available, so Vision text recognition read the photo on this device. Clues without text (buildings, views) can’t be found this way"
        }
    }

    static var modeModelName: String {
        switch mode {
        case .image: modelName
        case .textOnly: "Vision text recognition + Apple Foundation Models (text only, on device)"
        case .visionOnly: "Vision text recognition (on device)"
        }
    }

    /// Reads one part's TEXT on this device. Every line keeps origin = .visionFallback, so the strict send rule applies.
    static func readText(_ part: ImagePart, classify: Bool) async -> ReadResult {
        let t0 = Date()
        var clues = await TextLocator.fallbackClues(part.image, part: part.label)
        if classify && !clues.isEmpty { clues = await classifyLines(clues) }
        return ReadResult(label: part.label, clues: clues, ms: Int(Date().timeIntervalSince(t0) * 1000), note: nil, size: part.size)
    }

    static let classifyPrompt = """
    These lines of text were read from one photo. For each line, say what kind of location clue it is.
    Types: house_number, street_sign, school_crest, shop_sign, landmark, license_plate, other.
    Use other for anything that does not name a place: people's names, messages, phone numbers, dates, prices.
    """

    /// Text-only pass on Apple's on-device model. If it declines, the plain word rules stay.
    static func classifyLines(_ clues: [Clue]) async -> [Clue] {
        let list = clues.enumerated().map { "\($0.offset + 1). \($0.element.text)" }.joined(separator: "\n")
        do {
            let session = LanguageModelSession(model: model)
            let r = try await session.respond(to: classifyPrompt + "\n" + list, generating: LineLabels.self, options: GenerationOptions(samplingMode: .greedy))
            var out = clues
            for l in r.content.labels where (1...clues.count).contains(l.line) {
                if let t = ClueType(rawValue: l.type) { out[l.line - 1].type = t }
            }
            return out
        } catch {
            return clues
        }
    }
}

struct ReaderError: LocalizedError {
    var message: String
    var errorDescription: String? { message }
}
