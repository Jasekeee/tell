import Observation
import SwiftUI
import UIKit

struct Photo {
    let upright: CGImage
    let display: UIImage
    /// EXIF GPS read on this device (or a sample's public camera location). Never sent anywhere.
    let gps: Gps?
    let sample: Sample?
    var width: Int { upright.width }
    var height: Int { upright.height }
    var alt: String { sample?.alt ?? "Your photo" }
}

indirect enum Screen: Equatable {
    case welcome
    case reading(Analysis.Phase)
    case result
    case fix
    case after
    case proof(back: Screen)
    case state(StateKind, msg: String? = nil)
}

enum StateKind: String { case nomodel, download, limit, offline, error, notconfigured }

@MainActor @Observable
final class AppModel {
    var screen: Screen = .welcome
    var photo: Photo?
    var before: Analysis?
    var after: Analysis?
    var hidden: Set<Int> = []
    /// The photo as it will be posted (hidden cells painted grey), after a re-check.
    var hiddenImage: UIImage?
    var liveSteps: [Step] = []
    var liveClues: [Clue] = []
    var partialClues: [Clue]?
    var saved = false
    var saveError: String?

    init() {
        #if DEBUG
        if let k = DevFlags.state, let kind = StateKind(rawValue: k) { screen = .state(kind) }
        #endif
    }

    var shownBefore: [ShownClue] { before.map { shownClues($0.clues, reasoning: $0.attack.reasoning) } ?? [] }

    func go(_ s: Screen) { withAnimation(.easeOut(duration: 0.2)) { screen = s } }
    func home() { go(.welcome) }

    // ---------- picking ----------
    func pick(data: Data) {
        guard let upright = ImagePrep.uprightImage(data) else {
            go(.state(.error, msg: "This photo can’t be opened. Save it as a JPEG and try again."))
            return
        }
        start(Photo(upright: upright, display: UIImage(cgImage: upright), gps: ImagePrep.readGps(data), sample: nil))
    }

    func pick(sample: Sample) {
        guard let url = sample.url, let data = try? Data(contentsOf: url), let upright = ImagePrep.uprightImage(data) else { return }
        start(Photo(upright: upright, display: UIImage(cgImage: upright), gps: sample.gps, sample: sample))
    }

    func start(_ p: Photo) {
        photo = p
        before = nil
        after = nil
        hidden = []
        hiddenImage = nil
        partialClues = nil
        saved = false
        saveError = nil
        retry()
    }

    func retry() {
        guard let p = photo else { return home() }
        // Never a dead end while Vision works: without Apple Intelligence (or without image input) the reader
        // switches to Vision text recognition on this device (ClueReader.mode), and the proof page says so.
        Task { await run(p, phase: .before, image: p.upright) }
    }

    var usingStandIn: Bool {
        #if DEBUG
        DevFlags.standInReader
        #else
        false
        #endif
    }

    // ---------- the check ----------
    func run(_ p: Photo, phase: Analysis.Phase, image: CGImage) async {
        liveSteps = []
        liveClues = []
        go(.reading(phase))
        var input = PhotoInput(upright: image, gps: p.gps, sampleId: p.sample?.id)
        if phase == .after { input.hiddenCells = hidden }
        do {
            let a = try await Engine.analyze(input, phase: phase) { [weak self] steps, clues in
                self?.liveSteps = steps
                self?.liveClues = clues
            }
            if phase == .before { before = a; go(.result) } else { after = a; go(.after) }
        } catch {
            fail(error)
        }
        #if DEBUG
        devAdvance()
        #endif
    }

    func fail(_ error: Error) {
        let pe = error as? PipelineError
        partialClues = pe?.clues
        let e = pe?.underlying ?? error
        switch e {
        case is LimitError: go(.state(.limit))
        case is OfflineError: go(.state(.offline))
        case is NotConfiguredError: go(.state(.notconfigured))
        case let n as NoModelError: go(.state(.nomodel, msg: n.detail))
        default: go(.state(.error, msg: e.localizedDescription))
        }
    }

    func openFix() {
        hidden = Set(shownBefore.flatMap(\.hideCells))
        go(.fix)
    }

    func hideFoundAfterError() {
        hidden = Set(shownClues(partialClues ?? []).flatMap(\.hideCells))
        go(.fix)
    }

    func recheck() {
        guard let p = photo, let img = Hide.render(p.upright, hidden: hidden) else { return }
        hiddenImage = UIImage(cgImage: img)
        saved = false
        Task { await run(p, phase: .after, image: img) }
    }

    var canCheck: Bool {
        #if DEBUG
        if DevFlags.recordedStranger { return true }
        #endif
        return !QuotaBook.allExhausted
    }

    func save() {
        guard let p = photo, let img = Hide.render(p.upright, hidden: hidden), let jpeg = Hide.jpegWithoutMetadata(img) else { return }
        Task {
            do {
                try await SaveCopy.toPhotos(jpeg)
                saved = true
                saveError = nil
            } catch {
                saveError = error.localizedDescription
            }
        }
    }

    // ---------- DEBUG: walk to a screen automatically (for Simulator screenshots) ----------
    #if DEBUG
    func devAutostart() {
        guard let id = DevFlags.autoSample, let s = Samples.all.first(where: { $0.id == id }), photo == nil else { return }
        pick(sample: s)
    }

    private func devAdvance() {
        guard let goal = DevFlags.goTo else { return }
        switch (screen, goal) {
        case (.result, "fix"): openFix()
        case (.result, "after"): openFix(); recheck()
        case (.result, "proof"): go(.proof(back: .result))
        case (.after, "proof"): go(.proof(back: .after))
        default: break
        }
    }
    #endif
}
