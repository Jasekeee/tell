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
    /// What is hidden: the chosen clues' own areas plus anything brushed by hand.
    var hidden = HideMask()
    /// Earlier masks, newest last, for Undo.
    private(set) var undoStack: [HideMask] = []
    /// How many "Hide more" steps each clue has had (bounded by HideBox.maxGrowSteps).
    private(set) var growth: [String: Int] = [:]
    /// What the last "Hide more" did, shown on the Fix screen.
    var hideNote: String?
    /// The photo as it will be posted (hidden parts painted grey), after a re-check.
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
        hidden = HideMask()
        undoStack = []
        growth = [:]
        hideNote = nil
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
        if phase == .after {
            input.hiddenMask = hidden
            input.original = p.upright
        }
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

    // ---------- hiding ----------
    /// The default: each numbered clue's own box plus a little padding. Clues known only roughly are left
    /// for the user to brush over (or tick), so the default never turns into a huge grey area.
    func openFix() {
        setMask(defaultHideMask(shownBefore))
        go(.fix)
    }

    func hideFoundAfterError() {
        setMask(defaultHideMask(shownClues(partialClues ?? [])))
        go(.fix)
    }

    private func setMask(_ m: HideMask) {
        hidden = m
        undoStack = []
        growth = [:]
        hideNote = nil
    }

    /// Every change goes through here, so Undo can step back.
    func edit(_ change: (inout HideMask) -> Void) {
        var next = hidden
        change(&next)
        guard next != hidden else { return }
        undoStack.append(hidden)
        if undoStack.count > 60 { undoStack.removeFirst() }
        hidden = next
    }

    func undo() {
        guard let m = undoStack.popLast() else { return }
        hidden = m
    }

    func isHidden(_ c: ShownClue) -> Bool { hidden.hides(c.id) }

    /// Tick or untick one clue. Unticking shows exactly that clue's areas again, nothing else.
    func toggle(_ c: ShownClue) {
        edit { m in
            if m.hides(c.id) { m.clues[c.id] = nil } else {
                let areas = !c.hideAreas.isEmpty ? c.hideAreas : c.roughArea.map { [$0] } ?? []
                if !areas.isEmpty { m.clues[c.id] = areas }
            }
        }
    }

    /// One brush stroke: cells painted (or wiped) while the finger moves. One stroke = one Undo step.
    private var strokeBase: HideMask?
    func brushBegan() { strokeBase = hidden }
    func brush(_ cell: Int, paint: Bool) {
        if paint { hidden.cells.insert(cell) } else { hidden.cells.remove(cell) }
    }
    func brushEnded() {
        if let base = strokeBase, base != hidden {
            undoStack.append(base)
            if undoStack.count > 60 { undoStack.removeFirst() }
        }
        strokeBase = nil
    }

    func showEverything() { edit { $0 = HideMask() } }

    /// "Hide more" after a re-check, bounded: for each clue the re-check could still read,
    /// 1. if Vision found it again, hide exactly where it was found;
    /// 2. grow the clue's own areas by one step, at most `HideBox.maxGrowSteps` times and never past
    ///    `HideBox.maxClueShare` of the photo. Clues Tell only knows roughly are left for the user to brush.
    func hideMore() {
        guard let after else { return go(.fix) }
        let shown = shownBefore
        let still = stillReadable(shown, after.clues)
        let strongAfter = after.clues.filter(isStrong)
        var grownCount = 0, maxed = 0, brushOnly = 0
        edit { m in
            for c in shown where still.contains(c.id) {
                let again = strongAfter.filter { a in c.members.contains { !isNewClue(a, [$0]) || !isNewClue($0, [a]) } }
                let found = again.map { HideBox.area($0.region) }.filter { $0.fit == .exact }.compactMap(\.rect)
                var rects = m.clues[c.id] ?? []
                let step = growth[c.id, default: 0] + 1
                if !c.hideAreas.isEmpty, m.hides(c.id), let bigger = HideBox.grown(c.hideAreas, step: step) {
                    rects = bigger + rects   // the smaller areas inside `bigger` are dropped by dedupe
                    growth[c.id] = step
                    grownCount += 1
                } else if !c.hideAreas.isEmpty && m.hides(c.id) {
                    maxed += 1
                }
                if c.hideAreas.isEmpty && found.isEmpty { brushOnly += 1 }
                rects += found
                if !rects.isEmpty { m.clues[c.id] = HideBox.dedupe(rects) }
            }
        }
        var note: [String] = []
        if grownCount > 0 { note.append("Tell made the hidden area a little bigger around \(plural(grownCount, "clue")) that could still be read.") }
        if maxed > 0 { note.append("\(plural(maxed, "area")) can’t grow any further.") }
        if brushOnly > 0 || maxed > 0 || grownCount == 0 { note.append("Brush over anything still showing.") }
        hideNote = note.joined(separator: " ")
        go(.fix)
    }

    func recheck() {
        guard let p = photo, let img = Hide.render(p.upright, mask: hidden) else { return }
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
        guard let p = photo, let img = Hide.render(p.upright, mask: hidden), let jpeg = Hide.jpegWithoutMetadata(img) else { return }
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
