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
    /// What is hidden: cells of the 96x96 mask (hide-spec section 1). Nothing else is stored.
    var hidden: Set<Int> = []
    /// Earlier masks, newest last, for Undo (up to 60, lost when leaving the Fix screen).
    private(set) var undoStack: [Set<Int>] = []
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
        hidden = []
        undoStack = []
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
            input.hiddenCells = hidden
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

    // ---------- hiding (docs/hide-spec.md) ----------
    /// The default: the union of each numbered clue's own areas. Rough-only clues add nothing: the user brushes them.
    func openFix() {
        setMask(defaultHidden(shownBefore))
        go(.fix)
    }

    func hideFoundAfterError() {
        setMask(defaultHidden(shownClues(partialClues ?? [])))
        go(.fix)
    }

    private func setMask(_ m: Set<Int>) {
        hidden = m
        undoStack = []
        hideNote = nil
    }

    /// Every change goes through here, so Undo can step back.
    func edit(_ change: (inout Set<Int>) -> Void) {
        var next = hidden
        change(&next)
        guard next != hidden else { return }
        pushUndo(hidden)
        hidden = next
    }

    private func pushUndo(_ m: Set<Int>) {
        undoStack.append(m)
        if undoStack.count > 60 { undoStack.removeFirst() }
    }

    func undo() {
        guard let m = undoStack.popLast() else { return }
        hidden = m
    }

    /// The checkbox is on when all of the clue's cells are hidden.
    func isHidden(_ c: ShownClue) -> Bool { !c.hideCells.isEmpty && c.hideCells.allSatisfy(hidden.contains) }

    /// Toggling adds or removes exactly the clue's own cells.
    func toggle(_ c: ShownClue) {
        guard !c.hideCells.isEmpty else { return }
        let on = isHidden(c)
        edit { m in if on { m.subtract(c.hideCells) } else { m.formUnion(c.hideCells) } }
    }

    // ---------- the brush (hide-spec section 6) ----------
    /// Small = 8 cells (1/12 of the photo per side), Large = 16.
    var brushSize = 8
    private var strokeBase: Set<Int>?
    private var strokeErases = false
    private var lastDab: (row: Int, col: Int)?

    /// A press starts one stroke: on a hidden cell it shows the photo again (eraser), otherwise it hides.
    func brushBegan(row: Int, col: Int) {
        strokeBase = hidden
        strokeErases = hidden.contains(Grid.index(row, col))
        lastDab = nil
        brushMoved(row: row, col: col)
    }

    /// While dragging, the gap since the last event is filled in steps of size/2 cells.
    func brushMoved(row: Int, col: Int) {
        guard strokeBase != nil else { return }
        var points = [(row, col)]
        if let last = lastDab {
            let d = max(abs(row - last.row), abs(col - last.col)), stepN = max(1, brushSize / 2)
            if d > stepN {
                points = (1...(d / stepN)).map { k in (last.row + (row - last.row) * k * stepN / d, last.col + (col - last.col) * k * stepN / d) } + points
            }
        }
        for (r, c) in points {
            let cells = Grid.rectCells(Grid.brushRect(r, c, brushSize))
            if strokeErases { hidden.subtract(cells) } else { hidden.formUnion(cells) }
        }
        lastDab = (row, col)
    }

    /// One stroke = one Undo step.
    func brushEnded() {
        if let base = strokeBase, base != hidden { pushUndo(base) }
        strokeBase = nil
        lastDab = nil
    }

    func showEverything() { edit { $0 = [] } }

    /// "Hide more" after a re-check (hide-spec section 5): grows only the areas of clues still readable, one step each,
    /// never past 1/3 of the photo per side; adds where the re-check read a clue again; never removes anything.
    func hideMore() {
        guard let after else { return go(.fix) }
        let before = shownBefore
        let still = stillReadable(before, after.clues)
        let next = hideMoreCells(before, after.clues, hidden)
        let roughOnly = before.filter { still.contains($0.id) && $0.reads.isEmpty }.count
        let grew = next.count > hidden.count
        edit { $0 = next }
        var note: [String] = []
        if grew { note.append("Tell made the hidden area a little bigger around what could still be read.") }
        else if !still.isEmpty { note.append("The hidden areas can’t grow any further.") }
        if roughOnly > 0 || !grew { note.append("Brush over anything still showing.") }
        hideNote = note.joined(separator: " ")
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
        // let the screen just reached render first: two screen changes in one run-loop turn render only the first
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(700))
            devAdvance(goal)
        }
    }

    private func devAdvance(_ goal: String) {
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
