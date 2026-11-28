import SwiftUI

// ---------- verdict ----------
// Everything here is measured on the device: the distance (GPS vs guess) or, without GPS, the number of
// clues the on-device reader can still see. The stranger's own claimed level is never used here.
struct Verdict: View {
    var a: Attack
    var strong: Int
    var prevM: Double?
    var after = false
    /// A part of the photo couldn't be read: nothing here may look like success.
    var incomplete = false

    /// Green only for a complete read checked by the cloud stranger; otherwise neutral, never "safe".
    private var okColor: Color { looksSafe(a, incomplete: incomplete) ? T.safe : T.ink }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if a.gpsKnown && a.distanceM == nil {
                pre(after ? "Now the stranger can’t place it at all" : "The stranger couldn’t place this photo")
                big("No guess", color: okColor, level: true)
                (Text("From the words \(after ? "left" : "found") in it, the stranger couldn’t make any guess at where it was taken"
                      + (prevM.map { ". Before, its guess landed \(fmtDistance($0).n) \(fmtDistance($0).u) away." } ?? "."))
                 + (strong > 0 ? Text(" But ") + Text(plural(strong, "clue")).bold() + Text(" can still be read.") : Text("")))
                    .post()
            } else if let d = a.distanceM {
                let far = a.isFar == true
                let f = fmtDistance(d)
                pre(after ? "Now the stranger’s best guess lands" : "The stranger’s best guess landed")
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(f.n).font(T.sign(84)).monospacedDigit()
                    Text(f.u).font(T.sign(38))
                }
                .foregroundStyle(far ? okColor : T.overprint)
                .accessibilityElement(children: .combine)
                (Text("from where this photo was taken, measured on this device" + (prevM.map { ". It was \(fmtDistance($0).n) \(fmtDistance($0).u)." } ?? "."))
                 + (far && strong > 0 ? Text(" The stranger was wrong this time, but ") + Text(plural(strong, "clue")).bold()
                    + Text(" can still be read, and a stranger with better tools could use \(strong == 1 ? "it" : "them").") : Text("")))
                    .post()
            } else {
                pre(after ? "After hiding, the reader on this device can still see" : "Tell can’t measure this photo: it has no location data to check the stranger’s guess against. On this device it found")
                big(strong == 0 ? (after ? "No clues left" : "No strong clues") : plural(strong, "clue"), color: strong == 0 ? okColor : T.overprint, level: true)
                Text((strong > 0 ? "that a stranger can read and look up. " : "") + "Tell never shows where the stranger thinks it is.").post()
            }
        }
    }

    private func pre(_ t: String) -> some View { Text(t).font(T.text(19)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true) }
    private func big(_ t: String, color: Color, level: Bool) -> some View {
        Text(t).font(T.sign(level ? 52 : 84)).foregroundStyle(color).fixedSize(horizontal: false, vertical: true)
    }
}

/// The cloud didn't answer, so the stranger ran on this device (hybrid fallback). Weaker test: say so. Mirrors the web.
struct LocalStrangerNotice: View {
    var a: Attack
    var body: some View {
        if a.onDevice {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: Sym.device).font(.system(size: 18, weight: .semibold)).foregroundStyle(T.ink)
                (Text(a.sentNothing ? "The cloud couldn’t be reached, so this stranger ran on your device." : "The cloud didn’t answer, so this stranger ran on your device.").bold()
                 + Text(" Tell switched the text-only test to Apple’s on-device model. It knows far less about the world than the cloud stranger, so treat this as a weaker test and check again when you’re online."))
                    .font(T.text(16)).fixedSize(horizontal: false, vertical: true)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rControl))
            .overlay(RoundedRectangle(cornerRadius: T.rControl).strokeBorder(T.ruleStrong, lineWidth: 1.5))
            .accessibilityElement(children: .combine)
        }
    }
}

/// A part of the photo couldn't be read. Never looks safe.
struct IncompleteNotice: View {
    var parts: [String]
    var body: some View {
        if !parts.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                Label { Text("Tell couldn’t read part of this photo").font(T.text(17, bold: true)) } icon: { Image(systemName: "exclamationmark.triangle") }
                    .foregroundStyle(T.caution)
                Text("Not read: \(parts.joined(separator: ", ")). Something there could still give the place away, so Tell can’t call this photo safe. Hide that part, or check a smaller crop.")
                    .font(T.text(16)).foregroundStyle(T.ink).fixedSize(horizontal: false, vertical: true)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(T.cautionWash, in: RoundedRectangle(cornerRadius: T.rControl))
            .overlay(RoundedRectangle(cornerRadius: T.rControl).strokeBorder(T.caution, lineWidth: 1.5))
            .accessibilityElement(children: .combine)
        }
    }
}

private extension Text {
    func post() -> some View { font(T.text(19)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true) }
}

/// Google Maps sources, directly after the answer, only for photos with GPS and a Maps-grounded call.
struct MapsSourcesView: View {
    var m: MapsAnswer?
    var compact = false
    var body: some View {
        if let m {
            VStack(alignment: .leading, spacing: 8) {
                if !compact { Rectangle().fill(T.rule).frame(height: 1.5) }
                HStack(spacing: 4) {
                    Text("The stranger looked places up with").font(T.text(15)).foregroundStyle(T.ink2)
                    GoogleMapsText()
                    Text(".").font(T.text(15)).foregroundStyle(T.ink2)
                }
                if !m.placeName.isEmpty {
                    (Text("Its guess, in its own words: ") + Text(m.placeName).bold() + Text(".")).font(T.text(15)).foregroundStyle(T.ink2)
                }
                if m.sources.isEmpty {
                    Text("It found no matching places for this answer.").font(T.text(15)).foregroundStyle(T.ink2)
                }
                ForEach(m.sources, id: \.uri) { s in
                    HStack(spacing: 10) {
                        if let url = safeUri(s.uri) { Link(s.title, destination: url).font(T.text(15, bold: true)) }
                        GoogleMapsText()
                    }
                }
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Sources from Google Maps")
        }
    }
}

struct ClueRow<Trailing: View>: View {
    var c: ShownClue
    var tag: AnyView
    @ViewBuilder var trailing: Trailing
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            tag.frame(width: 36, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
                if c.n != nil {
                    Text(c.text).font(T.sign(25)).fixedSize(horizontal: false, vertical: true)
                    Text("\(typeName(c.type)). \(c.why).").font(T.text(15)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
                } else {
                    Text(c.text).font(T.text(17)).fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer(minLength: 4)
            trailing
        }
        .padding(.vertical, c.n == nil ? 8 : 12)
    }
}

// ---------- result ----------
struct ResultScreen: View {
    var model: AppModel
    var photo: Photo
    var a: Analysis

    var body: some View {
        let shown = model.shownBefore
        let strong = shown.filter { $0.n != nil }
        VStack(alignment: .leading, spacing: 22) {
            StandInNotice(steps: a.steps)
            DevNotice(a: a.attack)
            LocalStrangerNotice(a: a.attack)
            IncompleteNotice(parts: a.incompleteParts)
            PhotoView(image: photo.display, alt: photo.alt, tags: tagGroups(shown))
            if let s = photo.sample { Caption(t: s.credit) }
            VStack(alignment: .leading, spacing: 20) {
                Verdict(a: a.attack, strong: strong.count, incomplete: a.incomplete)
                if let d = a.attack.ringMeters {
                    RingView(reachM: d, safe: a.attack.isFar == true && looksSafe(a.attack, incomplete: a.incomplete),
                             neutral: a.attack.isFar == true && !looksSafe(a.attack, incomplete: a.incomplete), label: ringLabel(d, known: true))
                }
                MapsSourcesView(m: a.attack.maps)
                VStack(spacing: 12) {
                    if !strong.isEmpty {
                        Button { model.openFix() } label: { Label("Hide \(plural(strong.count, "clue"))", systemImage: Sym.hide) }.tellButton(.risk)
                    }
                    Button("See what was sent") { model.go(.proof(back: .result)) }.tellButton(.ghost)
                }
            }
            .sheet()
            SentStrip(a: a.attack)
            VStack(alignment: .leading, spacing: 6) {
                H3(t: strong.isEmpty ? "No strong clues found" : "What gives it away")
                VStack(spacing: 0) {
                    ForEach(Array(shown.enumerated()), id: \.element.id) { i, c in
                        if i > 0 { Rectangle().fill(T.rule).frame(height: 1) }
                        if c.n == nil && (i == 0 || shown[i - 1].n != nil) {
                            Text("Also noticed, low risk on its own").font(T.text(15, bold: true)).foregroundStyle(T.ink2)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
                        }
                        ClueRow(c: c, tag: c.n.map { AnyView(Tag(n: $0)) } ?? AnyView(Circle().strokeBorder(T.ruleStrong, lineWidth: 2).frame(width: 24, height: 24).padding(.leading, 3).accessibilityLabel("Low risk"))) {
                            if c.n != nil {
                                Text(c.sent ? "Gives it away" : "Not sent").font(T.text(15, bold: true))
                                    .foregroundStyle(c.sent ? T.overprint : T.ink2).fixedSize().padding(.top, 4)
                            }
                        }
                    }
                }
            }
        }
    }
}

struct SentStrip: View {
    var a: Attack
    var body: some View {
        let n = a.cluesSent.count
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: a.onDevice ? Sym.device : Sym.cloud).foregroundStyle(a.onDevice ? T.ink : T.water)
            Group {
                if a.onDevice && a.sentNothing {
                    Text("The stranger ran on this device: ") + Text("nothing was sent").bold() + Text(".")
                } else if a.onDevice {
                    Text("The stranger answered on this device. At most ") + Text("\(plural(n, "line")) of text").bold()
                        + Text(" reached the cloud first. Photo and location: ") + Text("not sent").bold() + Text(".")
                } else {
                    Text("Sent to the stranger: ") + Text("\(plural(n, "line")) of text").bold() + Text(". Photo and location: ") + Text("not sent").bold() + Text(".")
                }
            }
            .font(T.text(15)).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rControl))
        .accessibilityElement(children: .combine)
    }
}

// ---------- fix ----------
struct FixScreen: View {
    @Bindable var model: AppModel
    var photo: Photo
    @State private var pointAt: String?

    var body: some View {
        let shown = model.before != nil ? model.shownBefore : shownClues(model.partialClues ?? [])
        let strong = shown.filter { $0.n != nil }
        let parts = model.hidden.patches.count
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 10) {
                H2(t: "Hide what gives it away")
                Lede(t: "Then Tell reads the photo again and reruns the stranger test, so you see the real difference.")
            }
            PhotoView(image: photo.display, alt: photo.alt, tags: tagGroups(shown), mask: model.hidden,
                      brush: .init(began: model.brushBegan, paint: model.brush, ended: model.brushEnded),
                      highlight: strong.first { $0.id == pointAt }?.outline)
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Caption(t: "Brush over the photo to hide more; brush over your own grey again to wipe it. Untick a clue to show it. Hidden parts are flat grey, with no colour or texture left.")
                Spacer(minLength: 0)
                Button { model.undo() } label: { Label("Undo", systemImage: "arrow.uturn.backward") }
                    .tellButton(.quiet).disabled(model.undoStack.isEmpty).fixedSize()
            }
            if let note = model.hideNote { Caption(t: note) }
            VStack(spacing: 0) {
                ForEach(Array(strong.enumerated()), id: \.element.id) { i, c in
                    if i > 0 { Rectangle().fill(T.rule).frame(height: 1) }
                    let on = model.isHidden(c)
                    Button {
                        withAnimation(.easeOut(duration: 0.15)) { model.toggle(c) }
                        pointAt = c.fit == .exact ? nil : c.id
                    } label: {
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: on ? "checkmark.square.fill" : "square").font(.system(size: 26)).foregroundStyle(T.ink)
                            VStack(alignment: .leading, spacing: 2) {
                                HStack(alignment: .firstTextBaseline, spacing: 10) {
                                    Tag(n: c.n ?? 0)
                                    Text(c.text).font(T.sign(25)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                                }
                                Text("\(typeName(c.type)). \(c.why).").font(T.text(15)).foregroundStyle(T.ink2).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                                if let hint = fitHint(c, on: on) {
                                    Label { Text(hint) } icon: { Image(systemName: "hand.draw") }
                                        .font(T.text(15, bold: true)).foregroundStyle(T.ink).multilineTextAlignment(.leading)
                                        .fixedSize(horizontal: false, vertical: true).padding(.top, 4)
                                }
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, 12)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(on ? .isSelected : [])
                    .accessibilityHint(on ? "Shows it again" : "Hides it")
                }
                if strong.isEmpty {
                    Text("No strong clues were found. You can still hide parts of the photo by brushing over it.").font(T.text(15)).foregroundStyle(T.ink2).padding(.vertical, 8)
                }
            }
            .sheet()
            VStack(spacing: 12) {
                if model.canCheck {
                    Button { model.recheck() } label: { Label(model.hidden.isEmpty ? "Hide something first" : "Hide \(plural(parts, "part")) and check again", systemImage: Sym.hide) }
                        .tellButton(.primary).disabled(model.hidden.isEmpty)
                } else {
                    Button { model.save() } label: { Label("Save with these parts hidden", systemImage: Sym.download) }
                        .tellButton(.primary).disabled(model.hidden.isEmpty)
                }
                if !model.hidden.isEmpty { Button("Show everything") { model.showEverything() }.tellButton(.quiet) }
            }
            if !model.canCheck { Caption(t: "The stranger test is at today’s free limit, so this can’t be checked again until tomorrow. Saving still removes the location data.") }
            if model.saved { Caption(t: "Saved to your photos, without location data.") }
        }
    }

    /// What to tell the user when Tell can't be sure its box covers the clue.
    private func fitHint(_ c: ShownClue, on: Bool) -> String? {
        switch c.fit {
        case .exact: nil
        case .rough: "Rough spot. Check the photo and brush over anything still showing."
        case .none: on ? "Tell hid the whole rough area. Brush instead if you want less hidden."
            : "Tell only knows roughly where this is (the dashed box). Brush over it on the photo."
        }
    }
}

// ---------- after ----------
struct AfterScreen: View {
    var model: AppModel
    var photo: Photo
    var before: Analysis
    var after: Analysis

    var body: some View {
        let shownBefore = model.shownBefore
        let still = stillReadable(shownBefore, after.clues)
        let strongBefore = shownBefore.filter { $0.n != nil }
        let remaining = shownClues(after.clues).filter { $0.n != nil }.count // device re-check
        let m0 = before.attack.ringMeters, m1 = after.attack.ringMeters
        // safe = nothing strong left on the device, a far guess (with GPS), the CLOUD stranger, and a complete read
        let safe = safeToPost(after, remaining: remaining)
        let local = after.attack.onDevice
        VStack(alignment: .leading, spacing: 22) {
            StandInNotice(steps: after.steps)
            DevNotice(a: after.attack)
            LocalStrangerNotice(a: after.attack)
            IncompleteNotice(parts: after.incompleteParts)
            PhotoView(image: model.hiddenImage ?? photo.display, alt: photo.alt + ", with parts hidden", mask: model.hidden, labelsOnly: model.hiddenImage != nil)
            VStack(alignment: .leading, spacing: 20) {
                Verdict(a: after.attack, strong: remaining, prevM: before.attack.distanceM, after: true, incomplete: after.incomplete)
                if let m0, let m1 {
                    RingView(reachM: m1, fromM: m0, ghostM: m0, safe: after.attack.isFar == true && looksSafe(after.attack, incomplete: after.incomplete),
                             neutral: after.attack.isFar == true && !looksSafe(after.attack, incomplete: after.incomplete),
                             label: after.attack.distanceM != nil ? ringLabel(m1, known: true) : "The stranger made no guess",
                             caption: "The dashed ring is where the stranger’s guess landed before: \(fmtDistance(m0).n) \(fmtDistance(m0).u)." + (after.attack.distanceM != nil ? "" : " Now it has no guess, so the circle covers everything."))
                }
                MapsSourcesView(m: after.attack.maps)
                VStack(alignment: .leading, spacing: 4) {
                    let headline = safe ? "Safe to post"
                        : remaining == 0 && after.withheld > 0 ? "Coordinates still readable"
                        : after.incomplete ? "Tell couldn’t read part of this photo"
                        : remaining == 0 && local ? "Check again online"
                        : after.attack.isFar != false ? "Clues still readable" : "Still close"
                    H3(t: headline, color: safe ? T.safe : remaining == 0 && after.withheld > 0 ? T.overprint : (after.incomplete || (remaining == 0 && local)) ? T.ink : T.overprint)
                    Text(safe ? "Judged from the words in the photo. Faces, a well-known view or your caption can still give a place away."
                         : remaining > 0 ? "\(plural(remaining, "clue")) can still be read. Hide a little more around \(remaining == 1 ? "it" : "them")."
                         : after.withheld > 0 ? "Numbers that read like map coordinates are still visible. They were kept on this device, but anyone who sees the photo can read them. Hide them too."
                         : after.incomplete ? "Not read: \(after.incompleteParts.joined(separator: ", ")). Hide that part too, then check again."
                         : local ? "Nothing strong is left on the device, but only the weaker on-device stranger tried. Check again online before you post."
                         : "The guess still lands close by. Try hiding a little more.")
                        .font(T.text(17)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
                }
                VStack(spacing: 12) {
                    if safe {
                        Button { model.save() } label: { Label("Save cleaned photo", systemImage: Sym.download) }.tellButton(.safe)
                    } else {
                        Button { model.hideMore() } label: { Label("Hide more", systemImage: Sym.hide) }.tellButton(.risk)
                    }
                    Button("See what was sent") { model.go(.proof(back: .after)) }.tellButton(.ghost)
                    if !safe { Button("Save it anyway") { model.save() }.tellButton(.quiet) }
                }
                Caption(t: (model.saved ? "Saved to your photos. " : "") + "The saved copy has the hidden parts filled with grey and all its location data removed.")
                if let e = model.saveError { Caption(t: e) }
            }
            .sheet()
            VStack(alignment: .leading, spacing: 6) {
                H3(t: "After hiding")
                VStack(spacing: 0) {
                    ForEach(Array(strongBefore.enumerated()), id: \.element.id) { i, c in
                        if i > 0 { Rectangle().fill(T.rule).frame(height: 1) }
                        let gone = !still.contains(c.id)
                        HStack(alignment: .top, spacing: 12) {
                            (gone ? Tag(n: c.n ?? 0, bg: T.safe, fg: T.onSafe) : Tag(n: c.n ?? 0)).frame(width: 36, alignment: .leading)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(c.text).font(T.sign(25)).strikethrough(gone).fixedSize(horizontal: false, vertical: true)
                                Text(typeName(c.type)).font(T.text(15)).foregroundStyle(T.ink2)
                            }
                            Spacer(minLength: 4)
                            Text(gone ? "Gone" : "Still readable").font(T.text(15, bold: true)).foregroundStyle(gone ? T.safe : T.overprint).fixedSize().padding(.top, 4)
                        }
                        .padding(.vertical, 12)
                    }
                }
            }
            Button("Check another photo") { model.home() }.tellButton(.quiet)
        }
    }
}
