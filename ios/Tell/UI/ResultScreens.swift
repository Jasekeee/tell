import SwiftUI

// ---------- verdict ----------
// Everything here is measured on the device: the distance (GPS vs guess) or, without GPS, the number of
// clues the on-device reader can still see. The stranger's own claimed level is never used here.
struct Verdict: View {
    var a: Attack
    var strong: Int
    var prevM: Double?
    var after = false

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if a.gpsKnown && a.distanceM == nil {
                pre(after ? "Now the stranger can’t place it at all" : "The stranger couldn’t place this photo")
                big("No guess", safe: true, level: true)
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
                .foregroundStyle(far ? T.safe : T.overprint)
                .accessibilityElement(children: .combine)
                (Text("from where this photo was taken, measured on this device" + (prevM.map { ". It was \(fmtDistance($0).n) \(fmtDistance($0).u)." } ?? "."))
                 + (far && strong > 0 ? Text(" The stranger was wrong this time, but ") + Text(plural(strong, "clue")).bold()
                    + Text(" can still be read, and a stranger with better tools could use \(strong == 1 ? "it" : "them").") : Text("")))
                    .post()
            } else {
                pre(after ? "After hiding, the reader on this device can still see" : "Tell can’t measure this photo: it has no location data to check the stranger’s guess against. On this device it found")
                big(strong == 0 ? (after ? "No clues left" : "No strong clues") : plural(strong, "clue"), safe: strong == 0, level: true)
                Text((strong > 0 ? "that a stranger can read and look up. " : "") + "Tell never shows where the stranger thinks it is.").post()
            }
        }
    }

    private func pre(_ t: String) -> some View { Text(t).font(T.text(19)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true) }
    private func big(_ t: String, safe: Bool, level: Bool) -> some View {
        Text(t).font(T.sign(level ? 52 : 84)).foregroundStyle(safe ? T.safe : T.overprint).fixedSize(horizontal: false, vertical: true)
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
            PhotoView(image: photo.display, alt: photo.alt, tags: tagGroups(shown))
            if let s = photo.sample { Caption(t: s.credit) }
            VStack(alignment: .leading, spacing: 20) {
                Verdict(a: a.attack, strong: strong.count)
                if let d = a.attack.ringMeters {
                    RingView(reachM: d, safe: a.attack.isFar == true, label: ringLabel(d, known: true))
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
            SentStrip(lines: a.attack.cluesSent.count)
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
    var lines: Int
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: Sym.cloud).foregroundStyle(T.water)
            (Text("Sent to the stranger: ") + Text("\(plural(lines, "line")) of text").bold() + Text(". Photo and location: ") + Text("not sent").bold() + Text("."))
                .font(T.text(15)).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rControl))
    }
}

// ---------- fix ----------
struct FixScreen: View {
    @Bindable var model: AppModel
    var photo: Photo

    var body: some View {
        let shown = model.before != nil ? model.shownBefore : shownClues(model.partialClues ?? [])
        let strong = shown.filter { $0.n != nil }
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 10) {
                H2(t: "Hide what gives it away")
                Lede(t: "Then Tell reads the photo again and reruns the stranger test, so you see the real difference.")
            }
            PhotoView(image: photo.display, alt: photo.alt, tags: tagGroups(shown), hidden: model.hidden, onToggle: toggleCell)
            Caption(t: "Tap any square to hide or show it. Hidden parts are filled with flat grey, so no colour or texture is left to recognise.")
            VStack(spacing: 0) {
                ForEach(Array(strong.enumerated()), id: \.element.id) { i, c in
                    if i > 0 { Rectangle().fill(T.rule).frame(height: 1) }
                    Button { toggleClue(c) } label: {
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: isOn(c) ? "checkmark.square.fill" : "square").font(.system(size: 26)).foregroundStyle(T.ink)
                            VStack(alignment: .leading, spacing: 2) {
                                HStack(alignment: .firstTextBaseline, spacing: 10) {
                                    Tag(n: c.n ?? 0)
                                    Text(c.text).font(T.sign(25)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                                }
                                Text("\(typeName(c.type)). \(c.why).").font(T.text(15)).foregroundStyle(T.ink2).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, 12)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(isOn(c) ? .isSelected : [])
                }
                if strong.isEmpty {
                    Text("No strong clues were found. You can still hide parts of the photo by tapping it.").font(T.text(15)).foregroundStyle(T.ink2).padding(.vertical, 8)
                }
            }
            .sheet()
            VStack(spacing: 12) {
                if model.canCheck {
                    Button { model.recheck() } label: { Label("Hide \(plural(model.hidden.count, "part")) and check again", systemImage: Sym.hide) }
                        .tellButton(.primary).disabled(model.hidden.isEmpty)
                } else {
                    Button { model.save() } label: { Label("Save with these parts hidden", systemImage: Sym.download) }
                        .tellButton(.primary).disabled(model.hidden.isEmpty)
                }
                if !model.hidden.isEmpty { Button("Show everything") { model.hidden = [] }.tellButton(.quiet) }
            }
            if !model.canCheck { Caption(t: "The stranger test is at today’s free limit, so this can’t be checked again until tomorrow. Saving still removes the location data.") }
            if model.saved { Caption(t: "Saved to your photos, without location data.") }
        }
    }

    private func isOn(_ c: ShownClue) -> Bool { !c.hideCells.isEmpty && c.hideCells.allSatisfy(model.hidden.contains) }
    private func toggleClue(_ c: ShownClue) {
        if isOn(c) { c.hideCells.forEach { model.hidden.remove($0) } } else { c.hideCells.forEach { model.hidden.insert($0) } }
    }
    private func toggleCell(_ i: Int) {
        if model.hidden.contains(i) { model.hidden.remove(i) } else { model.hidden.insert(i) }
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
        // safe = the device re-check finds nothing strong left AND (with GPS) the measured guess is far away
        let safe = remaining == 0 && after.attack.isFar != false
        VStack(alignment: .leading, spacing: 22) {
            StandInNotice(steps: after.steps)
            DevNotice(a: after.attack)
            PhotoView(image: model.hiddenImage ?? photo.display, alt: photo.alt + ", with parts hidden", hidden: model.hiddenImage == nil ? model.hidden : [])
            VStack(alignment: .leading, spacing: 20) {
                Verdict(a: after.attack, strong: remaining, prevM: before.attack.distanceM, after: true)
                if let m0, let m1 {
                    RingView(reachM: m1, fromM: m0, ghostM: m0, safe: after.attack.isFar == true,
                             label: after.attack.distanceM != nil ? ringLabel(m1, known: true) : "The stranger made no guess",
                             caption: "The dashed ring is where the stranger’s guess landed before: \(fmtDistance(m0).n) \(fmtDistance(m0).u)." + (after.attack.distanceM != nil ? "" : " Now it has no guess, so the circle covers everything."))
                }
                MapsSourcesView(m: after.attack.maps)
                VStack(alignment: .leading, spacing: 4) {
                    H3(t: safe ? "Safe to post" : after.attack.isFar == true ? "Clues still readable" : "Still close", color: safe ? T.safe : T.overprint)
                    Text(safe ? "Judged from the words in the photo. Faces, a well-known view or your caption can still give a place away."
                         : remaining > 0 ? "\(plural(remaining, "clue")) can still be read. Hide a little more around \(remaining == 1 ? "it" : "them")."
                         : "The guess still lands close by. Try hiding a little more.")
                        .font(T.text(17)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
                }
                VStack(spacing: 12) {
                    if safe {
                        Button { model.save() } label: { Label("Save cleaned photo", systemImage: Sym.download) }.tellButton(.safe)
                    } else {
                        Button { model.go(.fix) } label: { Label("Hide more", systemImage: Sym.hide) }.tellButton(.risk)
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
