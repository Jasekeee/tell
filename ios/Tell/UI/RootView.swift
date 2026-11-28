import PhotosUI
import SwiftUI

struct RootView: View {
    @State private var model = AppModel()

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                // the bar scrolls away with the page, like the web app's header
                Bar(onHome: model.home).id("top")
                VStack(alignment: .leading, spacing: 24) {
                    content
                }
                .padding(.horizontal, 16)
                .padding(.top, 20)
                .padding(.bottom, 40)
            }
            .onChange(of: model.screen) { proxy.scrollTo("top", anchor: .top) }
        }
        // paper behind the status bar, so scrolled content doesn't run under the clock
        .overlay(alignment: .top) {
            GeometryReader { g in
                T.paper.frame(height: g.safeAreaInsets.top).ignoresSafeArea(edges: .top).offset(y: -g.safeAreaInsets.top)
            }
            .allowsHitTesting(false)
        }
        .background(T.paper.ignoresSafeArea())
        .foregroundStyle(T.ink)
        .tint(T.water)
        #if DEBUG
        .task { model.devAutostart() }
        #endif
    }

    @ViewBuilder private var content: some View {
        switch model.screen {
        case .welcome:
            WelcomeScreen(model: model)
        case .reading(let phase):
            if let p = model.photo { ReadingScreen(photo: p, image: phase == .after ? (model.hiddenImage ?? p.display) : p.display, phase: phase, steps: model.liveSteps, clues: model.liveClues) }
        case .result:
            if let p = model.photo, let a = model.before { ResultScreen(model: model, photo: p, a: a) }
        case .fix:
            if let p = model.photo { FixScreen(model: model, photo: p) }
        case .after:
            if let p = model.photo, let b = model.before, let a = model.after { AfterScreen(model: model, photo: p, before: b, after: a) }
        case .proof(let back):
            if let p = model.photo, let b = model.before { ProofScreen(photo: p, runs: [b] + (model.after.map { [$0] } ?? []), onBack: { model.go(back) }) }
        case .state(let kind, let msg):
            StateScreen(model: model, kind: kind, msg: msg)
        }
    }
}

// ---------- top bar ----------
struct Bar: View {
    var onHome: () -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button(action: onHome) {
                HStack(spacing: 10) {
                    MarkIcon().frame(width: 28, height: 28)
                    Text("Tell").font(T.sign(30)).foregroundStyle(T.ink)
                }
            }
            .accessibilityLabel("Tell, start again")
            FlowLayout(spacing: 8) {
                Group {
                    #if DEBUG
                    if DevFlags.standInReader { Pill(text: "DEV: stand-in reader", symbol: nil, dev: true) }
                    if DevFlags.recordedStranger { Pill(text: "DEV: recorded results", symbol: nil, dev: true) }
                    #endif
                    Pill(text: "Photo read on this device", symbol: Sym.device, tint: T.safe)
                    Pill(text: "Stranger test: text only", symbol: Sym.cloud, tint: T.water)
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(T.paper)
        .overlay(alignment: .bottom) { Rectangle().fill(T.rule).frame(height: 1) }
    }
}

// ---------- shared bits ----------
struct H1: View { var t: String; var body: some View { Text(t).font(T.sign(42)).lineSpacing(-4).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader) } }
struct H2: View { var t: String; var body: some View { Text(t).font(T.sign(34)).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader) } }
struct H3: View { var t: String; var color: Color = T.ink; var body: some View { Text(t).font(T.sign(25)).foregroundStyle(color).accessibilityAddTraits(.isHeader) } }
struct Lede: View { var t: String; var color: Color = T.ink2; var body: some View { Text(t).font(T.text(19)).foregroundStyle(color).fixedSize(horizontal: false, vertical: true) } }
struct Caption: View { var t: String; var body: some View { Text(t).font(T.text(14)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true) } }

func secs(_ ms: Int?) -> String { ms.map { String(format: "%.1f s", Double($0) / 1000) } ?? "" }

/// The dev notice for recorded or synthetic stranger results.
struct DevNotice: View {
    var a: Attack
    var body: some View {
        #if DEBUG
        switch a.origin {
        case .live: EmptyView()
        case .recorded: DevBar(text: "Recorded result from a real earlier run (dev mode). No cloud call was made just now.")
        case .synthetic: DevBar(text: "Test data, not a real stranger test. Dev mode has no recorded result for this. Launch without -recorded for a real one.")
        }
        #else
        EmptyView()
        #endif
    }
}

struct StandInNotice: View {
    var steps: [Step]
    var body: some View {
        #if DEBUG
        if steps.contains(where: { $0.source == "stand-in" }) {
            DevBar(text: "DEV stand-in reader: these clues are recorded, not read from this photo just now. No model ran on the device.")
        }
        #endif
    }
}

// ---------- welcome ----------
struct WelcomeScreen: View {
    var model: AppModel
    @State private var item: PhotosPickerItem?
    @State private var loading = false

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            H1(t: "See how close a stranger could get before you post.")
            Text("For parents, sellers and anyone who posts from home.").font(T.sign(25)).fixedSize(horizontal: false, vertical: true)
            Lede(t: "Tell finds the house numbers, street signs and school names in your photo, right on this device. Then a stranger in the cloud tries to find the place from those words alone.")
            VStack(spacing: 12) {
                // The system photo picker runs outside Tell; only the one photo you choose comes back, and only into this app.
                PhotosPicker(selection: $item, matching: .images, preferredItemEncoding: .current, photoLibrary: .shared()) {
                    Label(loading ? "Opening…" : "Choose a photo", systemImage: Sym.photo)
                }
                .tellButton(.primary)
                .disabled(loading)
                Button("Try a sample photo") { model.pick(sample: Samples.door) }.tellButton(.ghost)
            }
            .onChange(of: item) {
                guard let item else { return }
                loading = true
                Task { @MainActor in
                    // the original file, with its EXIF, so GPS can be read here
                    let data = try? await item.loadTransferable(type: Data.self)
                    loading = false
                    self.item = nil
                    if let data { model.pick(data: data) } else { model.go(.state(.error, msg: "This photo couldn’t be opened.")) }
                }
            }
            VStack(alignment: .leading, spacing: 12) {
                trust(Sym.device, T.safe, "Your photo is read here and never uploaded.")
                trust(Sym.cloud, T.water, "Only the words it found go to the cloud, and you can read exactly what was sent.")
                HStack(alignment: .top, spacing: 12) {
                    HereIcon().frame(width: 24, height: 24)
                    Text("The distance is measured on this device. The cloud never learns how close it got.").font(T.text(17)).fixedSize(horizontal: false, vertical: true)
                }
            }
            RingView(reachM: 7, fromM: 2_000_000, label: "A circle shrinking from country size down to a single front door",
                     caption: "From a few words in a photo, a stranger can go from a whole country to one front door. Each ring is ten times closer.", durationS: 2.6)
            Button { model.pick(sample: Samples.door) } label: {
                HStack(spacing: 14) {
                    if let url = Samples.door.url, let img = UIImage(contentsOfFile: url.path) {
                        Image(uiImage: img).resizable().aspectRatio(contentMode: .fill).frame(width: 120, height: 90).clipShape(RoundedRectangle(cornerRadius: 10))
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        Text(Samples.door.title).font(T.sign(22)).foregroundStyle(T.ink)
                        Text(Samples.door.blurb).font(T.text(15)).foregroundStyle(T.ink2).multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 0)
                }
                .padding(12)
                .background(T.raised, in: RoundedRectangle(cornerRadius: T.rSheet))
                .shadow(color: .black.opacity(0.1), radius: 14, y: 8)
            }
            .buttonStyle(.plain)
            Button("Or try a real street photo from Zlín, Czechia") { model.pick(sample: Samples.zlin) }
                .tellButton(.quiet)
                .frame(maxWidth: .infinity)
        }
    }

    private func trust(_ sym: String, _ color: Color, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: sym).font(.system(size: 18, weight: .semibold)).foregroundStyle(color).frame(width: 24)
            Text(text).font(T.text(17)).fixedSize(horizontal: false, vertical: true)
        }
    }
}

// ---------- reading ----------
struct ReadingScreen: View {
    var photo: Photo
    var image: UIImage
    var phase: Analysis.Phase
    var steps: [Step]
    var clues: [Clue]

    var body: some View {
        let tiles = steps.first { $0.id == .tiles }
        let fullRunning = steps.first { $0.id == .full }?.status == .running
        let scan: PhotoView.Scan? = fullRunning ? .full : tiles?.status == .running ? .quarter(min(3, tiles?.progress?.done ?? 0)) : nil
        let strong = shownClues(clues).filter { $0.n != nil }
        let visible = steps.filter { $0.id != .attack2 || $0.status != .waiting }
        VStack(alignment: .leading, spacing: 20) {
            StandInNotice(steps: steps)
            PhotoView(image: image, alt: photo.alt, scan: scan)
            if let s = photo.sample { Caption(t: s.credit) }
            VStack(alignment: .leading, spacing: 10) {
                H2(t: phase == .before ? "Reading your photo on this device" : "Checking again with the hidden parts")
                Lede(t: phase == .before ? "Nothing is uploaded. Only the words found here go to the stranger test." : "The same reader looks at the photo as it will be posted.")
            }
            StepList(steps: visible).sheet()
            VStack(alignment: .leading, spacing: 10) {
                H3(t: strong.isEmpty ? "Looking for clues…" : "Found so far")
                FlowLayout(spacing: 8) {
                    ForEach(strong) { c in
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(c.text).font(T.sign(20))
                            Text(typeName(c.type)).font(T.text(13)).foregroundStyle(T.ink2)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 7)
                        .background(T.overprintWash, in: RoundedRectangle(cornerRadius: 8))
                    }
                }
            }
        }
    }
}

struct StepList: View {
    var steps: [Step]
    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.element.id) { i, s in
                if i > 0 { Rectangle().fill(T.rule).frame(height: 1) }
                HStack(spacing: 12) {
                    Dot(status: s.status).frame(width: 22, height: 22)
                        .accessibilityLabel(Dot.spoken(s.status))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.what + (s.id == .tiles && s.status == .running ? s.progress.map { " (\($0.done) of \($0.total))" } ?? "" : ""))
                            .font(T.text(17, bold: s.status != .waiting))
                            .foregroundStyle(s.status == .waiting ? T.ink2 : T.ink)
                        HStack(spacing: 6) {
                            Image(systemName: s.whereRan == .device || s.source == "on_device" ? Sym.device : Sym.cloud).font(.system(size: 13))
                            Text(whereText(s)).font(T.text(15))
                        }
                        .foregroundStyle(T.ink2)
                    }
                    Spacer(minLength: 8)
                    Text(s.status == .done ? secs(s.ms) : s.status == .skipped ? "Skipped" : s.status == .error ? "Stopped" : "")
                        .font(T.sign(20)).foregroundStyle(T.ink2).monospacedDigit()
                }
                .accessibilityElement(children: .combine)
                .padding(.vertical, 13)
            }
        }
    }
    private func whereText(_ s: Step) -> String {
        var t = s.whereRan == .device ? "On this device"
            : s.source == "on_device" ? "On this device: the cloud didn’t answer, so Tell ran the stranger on the phone’s on-device model (text only)"
            : "Cloud, text only" + (s.note != nil && s.status != .error ? ": \(s.note!)" : "")
        if s.status == .skipped, let n = s.note { t += ". \(n)" }
        return t
    }
}

struct Dot: View {
    var status: StepStatus
    static func spoken(_ s: StepStatus) -> String {
        switch s {
        case .done: "Done"
        case .running: "In progress"
        case .waiting: "Waiting"
        case .skipped: "Skipped"
        case .error: "Stopped"
        }
    }
    @State private var spin = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        switch status {
        case .done: Circle().fill(T.safe)
        case .error: Circle().fill(T.caution)
        case .skipped: Circle().strokeBorder(T.ruleStrong, style: StrokeStyle(lineWidth: 2.5, dash: [3, 3]))
        case .waiting: Circle().strokeBorder(T.ruleStrong, lineWidth: 2.5)
        case .running:
            Circle().trim(from: 0, to: 0.75).stroke(T.ink, lineWidth: 2.5).padding(1.25)
                .rotationEffect(.degrees(spin ? 360 : 0))
                // Reduce Motion: a still three-quarter ring instead of a spinning one
                .onAppear { if !reduceMotion { withAnimation(.linear(duration: 0.9).repeatForever(autoreverses: false)) { spin = true } } }
                .accessibilityLabel("Running")
        }
    }
}

/// Wrapping row layout for chips.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, maxX: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(ProposedViewSize(width: w, height: nil))
            if x > 0 && x + s.width > w { x = 0; y += rowH + spacing; rowH = 0 }
            x += s.width + spacing; rowH = max(rowH, s.height); maxX = max(maxX, x - spacing)
        }
        return CGSize(width: min(maxX, w), height: y + rowH)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, rowH: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(ProposedViewSize(width: bounds.width, height: nil))
            if x > bounds.minX && x + s.width > bounds.maxX { x = bounds.minX; y += rowH + spacing; rowH = 0 }
            v.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(width: min(s.width, bounds.width), height: s.height))
            x += s.width + spacing; rowH = max(rowH, s.height)
        }
    }
}
