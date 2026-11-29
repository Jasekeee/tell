import SwiftUI

// ---------- proof ----------
struct ProofScreen: View {
    var photo: Photo
    var runs: [Analysis]
    var onBack: () -> Void
    @State private var showPrompt = false
    @State private var showRequests = false

    var body: some View {
        let reading = runs.flatMap(\.readingRequests)
        let cloudReqs = runs.flatMap(\.cloudRequests)
        let imageLeaked = (reading + cloudReqs).contains(where: \.imageData)
        let readMs = runs.flatMap(\.steps).filter { $0.whereRan == .device }.compactMap(\.ms).reduce(0, +)
        let last = runs[runs.count - 1]
        let sent = last.attack.cluesSent
        // number the sent lines like the result screen's tags (same clue, same number)
        let shownFirst = shownClues(runs[0].clues, reasoning: runs[0].attack.reasoning)
        // Everything read here that never left (Vision fallback text, printed coordinates), for the "not sent" list.
        // Another reading of a line that WAS sent ("REVOLUENI" for "REVOLÜN!") isn't "kept": it shows under that line.
        let allSent = runs.flatMap { $0.attack.cluesSent }
        let notSent = mergeClues(runs.map { r in
            // before de-duplication: a second spelling of a sent line was not "kept here"
            let out = Set(StrangerRequest.sendable(r.clues))
            return r.clues.filter { !out.contains($0) }
        })
        let keptText = notSent.filter { k in !allSent.contains { sameWords($0.text, k.text) } }
        let alsoRead = { (c: Clue) in notSent.filter { sameWords($0.text, c.text) && TextLocator.key($0.text) != TextLocator.key(c.text) }.map(\.text) }
        let local = last.attack.onDevice
        let anyDev = runs.contains { $0.attack.origin != .live }
        let deviceSource = runs[0].steps.first { $0.id == .full }?.source
        VStack(alignment: .leading, spacing: 22) {
            Button(action: onBack) { Label("Back", systemImage: Sym.back) }.tellButton(.quiet)
            // The monitor proves itself: it must have seen the stranger test's own request. If it saw none
            // although a real call happened (e.g. the Simulator's private connection), Tell shows no count.
            // a skipped stranger (no location data, nothing left) made no call at all
            let liveCalls = runs.filter { $0.attack.origin == .live && $0.attack.skipped == nil }.count
            let monitorSees = !cloudReqs.isEmpty
            if monitorSees || liveCalls == 0 {
                HStack(alignment: .center, spacing: 18) {
                    Text("\(reading.count)").font(T.sign(120)).foregroundStyle(reading.isEmpty ? T.safe : T.overprint).monospacedDigit()
                    Text("network requests while reading your photo").font(T.sign(30)).fixedSize(horizontal: false, vertical: true)
                }
                (Text("Counted by Tell’s request monitor over \(secs(readMs)) of reading on this device"
                      + devSuffix(deviceSource)
                      + (monitorSees ? ". It watches requests made through the system’s shared connection (URLSession.shared), which Firebase AI Logic uses on a phone, and it saw the stranger test’s \(plural(cloudReqs.count, "request")) there" : "")
                      + ". Requests that carried any image data: ")
                 + Text(imageLeaked ? "YES" : "0").bold() + Text("."))
                    .font(T.text(17)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
            } else {
                Text("Your photo was read on this device").font(T.sign(40)).foregroundStyle(T.safe).fixedSize(horizontal: false, vertical: true)
                Text("Tell’s request monitor only sees requests made through the system’s shared connection (URLSession.shared), and here it didn’t see the stranger test’s own request, so it shows no count rather than a 0 it can’t back up. What Tell can show: both reading steps ran in the phone’s on-device model (marked on_device below), and the only thing sent anywhere was the text listed under “Sent to the cloud”.")
                    .font(T.text(17)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
            }
            #if DEBUG
            if deviceSource == "stand-in" { DevBar(text: "DEV stand-in reader: no model read the photo in this run. On a real phone this row says on_device.") }
            if anyDev { DevBar(text: "Dev mode: the stranger-test rows below come from recorded results, so no cloud request was made just now.") }
            #endif

            VStack(alignment: .leading, spacing: 14) {
                Label { Text("Stayed on this device").font(T.sign(25)) } icon: { Image(systemName: Sym.device) }.foregroundStyle(T.safe)
                kept("The photo itself, \(photo.width) × \(photo.height) pixels")
                kept(photo.gps != nil ? "Its location data (GPS), used only to measure the distance" : "Its location data: this photo has none")
                if let d = last.attack.distanceM { kept("The distance, \(fmtDistance(d).n) \(fmtDistance(d).u), measured here") }
                if last.attack.skipped == .noGps {
                    kept("The clues Tell found: \(plural(runs[0].clues.count, "line")) of text, never sent")
                } else {
                    kept("Where the stranger guessed: used once to measure the distance, then dropped. Never shown, never stored.")
                }
            }
            .sheet()

            VStack(alignment: .leading, spacing: 12) {
                Label { Text("Sent to the cloud").font(T.sign(25)) } icon: { Image(systemName: Sym.cloud) }.foregroundStyle(T.water)
                Text(last.attack.skipped == .noGps
                     ? "Nothing. This photo has no location data, so Tell didn’t ask the stranger."
                     : last.attack.skipped == .nothingToSend
                     ? "Nothing in the last check: no line of text was left to send, so Tell didn’t ask the stranger."
                     : local
                     ? (last.attack.sentNothing
                        ? "Nothing in the last check. The cloud couldn’t be reached, so Tell ran the stranger test on this device with the phone’s on-device model. These \(plural(sent.count, "line")) of text stayed here:"
                        : "The cloud didn’t answer (for example a daily limit or a refused security check), so Tell ran the stranger test on this device. These \(plural(sent.count, "line")) of text may have reached the cloud first, and nothing else:")
                     : "\(plural(sent.count, "line")) of text, exactly as sent\(runs.count > 1 ? " in the last check (after hiding)" : ""). The numbers match the clues on the result screen:")
                    .font(T.text(17)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
                ForEach(Array(sent.enumerated()), id: \.offset) { _, c in
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Group {
                            if let n = shownNumber(c, shownFirst) {
                                Text("\(n)").font(T.sign(17)).foregroundStyle(.white)
                                    .frame(minWidth: 26, minHeight: 26).background(T.overprint, in: RoundedRectangle(cornerRadius: 6))
                                    .accessibilityLabel("Clue \(n)")
                            } else {
                                Text("·").font(T.text(15, bold: true)).foregroundStyle(T.ink2).accessibilityLabel("Not a numbered clue")
                            }
                        }
                        .frame(width: 28, alignment: .leading)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(clueTypeName(c)).font(T.text(14)).foregroundStyle(T.ink2)   // the same type name as the result screen
                            Text(c.text).font(T.sign(23)).fixedSize(horizontal: false, vertical: true)
                            ForEach(alsoRead(c), id: \.self) { v in
                                Text("The text recognizer also read this as “\(v)”").font(T.text(14)).foregroundStyle(T.ink2)
                            }
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 14).padding(.vertical, 10)
                    .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rControl))
                }
                if sent.isEmpty && last.attack.skipped == nil { Text("(no clues)").font(T.text(17)) }
                Text("Not sent: the photo, any part of it, where each clue is in the photo, the photo’s location, or anything about this phone.")
                    .font(T.text(15)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
                if !keptText.isEmpty {
                    Text("Read on this device, not sent").font(T.sign(23)).padding(.top, 8)
                    Text("Text the phone’s text recognition read where its model couldn’t (only house numbers and street names from it may be sent), and anything that looks like map coordinates, stays here. These \(plural(keptText.count, "line")) never left this device:")
                        .font(T.text(15)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
                    ForEach(Array(keptText.enumerated()), id: \.offset) { _, c in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Image(systemName: Sym.device).font(.system(size: 14)).foregroundStyle(T.safe)
                            Text(c.text).font(T.text(17)).fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 0)
                            Text("not sent").font(T.text(14, bold: true)).foregroundStyle(T.safe)
                        }
                        .padding(.horizontal, 14).padding(.vertical, 8)
                        .background(T.safeWash, in: RoundedRectangle(cornerRadius: T.rControl))
                    }
                }

                H3(t: "What came back").padding(.top, 10)
                ForEach(runs, id: \.phase) { r in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(runs.count > 1 ? (r.phase == .after ? "After hiding" : "Before hiding") : "Stranger test").font(T.text(15, bold: true)).foregroundStyle(T.ink2)
                        if let why = r.attack.skipped {
                            Text(why == .noGps ? "Not asked: no location data, so there was nothing to measure." : "Not asked: nothing readable was left to send.")
                                .font(T.text(17)).fixedSize(horizontal: false, vertical: true)
                        } else {
                        (Text(r.attack.onDevice ? "The on-device stranger thought: " : "The stranger thought: ") + Text("\(r.attack.claimedPrecision.name) level").bold()
                         + Text((photo.gps != nil && r.attack.claimedPrecision != .none ? ", within about \(fmtDistance(r.attack.claimedRadiusM).n) \(fmtDistance(r.attack.claimedRadiusM).u)" : "")
                                + (photo.gps != nil && r.attack.claimedPrecision != .none && r.attack.claimedRadiusM > ringMeters(r.attack.claimedPrecision) * 1.5
                                   ? ". Its level and its radius don’t even agree, which is why Tell doesn’t trust either."
                                   : ". Its own claim, not trusted.")))
                            .font(T.text(17)).fixedSize(horizontal: false, vertical: true)
                        measured(r.attack).font(T.text(17)).fixedSize(horizontal: false, vertical: true)
                        MapsSourcesView(m: r.attack.maps, compact: true)
                        }
                    }
                    .padding(.top, 6)
                }
                if last.attack.skipped == nil {
                DisclosureGroup(isExpanded: $showPrompt) {
                    Text(last.attack.sentPrompt).font(T.code).textSelection(.enabled)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rControl))
                } label: { Text("Show the full request text").font(T.text(17, bold: true)).foregroundStyle(T.ink) }
                .padding(.top, 8)
                Text(local
                     ? "The same text ran on \(last.attack.model) instead: Firebase AI Logic on this phone has no automatic on-device switch, so Tell makes it. No image, no location."
                     : "Sent as one text part to \(last.attack.model) through Firebase AI Logic, with App Check. No image part, no location, no tools that take a location.")
                    .font(T.text(14)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
                }
            }
            .sheet()

            VStack(alignment: .leading, spacing: 12) {
                H3(t: "Every step, and where it ran")
                ForEach(runs, id: \.phase) { r in
                    ForEach(r.steps.filter { $0.status != .waiting }) { s in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(alignment: .firstTextBaseline) {
                                Text((r.phase == .after ? "After hiding: " : "") + s.what).font(T.text(17, bold: true)).fixedSize(horizontal: false, vertical: true)
                                Spacer()
                                Text(s.status == .done ? secs(s.ms) : s.status == .skipped ? "Skipped" : s.status.rawValue).font(T.text(15)).foregroundStyle(T.ink2).monospacedDigit()
                            }
                            HStack(spacing: 8) {
                                if let src = s.source, src != "none" { SourceBadge(source: src) } else { Text(s.status == .skipped ? "not run" : "…").font(T.text(15)).foregroundStyle(T.ink2) }
                                if let m = s.model { Text(m).font(T.text(14)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true) }
                            }
                            if let n = s.note, s.status != .done { Caption(t: n) }
                            if let d = s.detail { Caption(t: d + ".") }
                            // the stranger's fallback chain, in order: which tries failed and why, and which one answered
                            let tries = !s.attempts.isEmpty ? s.attempts : s.id == answeringStep(r) ? r.attack.attempts : []
                            if !tries.isEmpty {
                                VStack(alignment: .leading, spacing: 4) {
                                    ForEach(Array(tries.enumerated()), id: \.offset) { k, t in
                                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                                            Text("\(k + 1).").font(T.text(14)).foregroundStyle(T.ink2).monospacedDigit()
                                            (Text(t.model).bold() + Text(" " + t.label)).font(T.text(14))
                                                .foregroundStyle(t.status == .ok ? T.ink : T.ink2).fixedSize(horizontal: false, vertical: true)
                                            Spacer(minLength: 4)
                                            Text(secs(t.ms)).font(T.text(14)).foregroundStyle(T.ink2).monospacedDigit()
                                        }
                                        .accessibilityElement(children: .combine)
                                    }
                                }
                                .padding(10)
                                .background(T.sunken, in: RoundedRectangle(cornerRadius: T.rControl))
                            }
                        }
                        .padding(.vertical, 8)
                        Rectangle().fill(T.rule).frame(height: 1)
                    }
                }
                DisclosureGroup(isExpanded: $showRequests) {
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(cloudReqs.map { ($0, "Stranger test") } + reading.map { ($0, "Reading (should never happen)") }, id: \.0.id) { r, part in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(r.method + " " + r.url).font(T.code).fixedSize(horizontal: false, vertical: true)
                                Text(part + (r.bytes.map { " · \(String(format: "%.1f", Double($0) / 1024)) KB" } ?? "")).font(T.text(14)).foregroundStyle(T.ink2)
                            }
                        }
                        if cloudReqs.isEmpty && reading.isEmpty { Text("None seen.").font(T.text(15)).foregroundStyle(T.ink2) }
                    }
                    .padding(.top, 8)
                } label: { Text("Every request the monitor saw during the checks (\(cloudReqs.count + reading.count))").font(T.text(17, bold: true)).foregroundStyle(T.ink).multilineTextAlignment(.leading) }
            }
            .sheet()
        }
    }

    private func devSuffix(_ source: String?) -> String {
        #if DEBUG
        source == "stand-in" ? " (DEV stand-in reader)" : ""
        #else
        ""
        #endif
    }

    private func kept(_ t: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: Sym.check).font(.system(size: 17, weight: .bold)).foregroundStyle(T.safe).frame(width: 22)
            Text(t).font(T.text(19)).fixedSize(horizontal: false, vertical: true)
        }
    }

    /// The step whose answer the check used: the re-test when it ran, else the first test.
    private func answeringStep(_ r: Analysis) -> Step.ID {
        let a2 = r.steps.first { $0.id == .attack2 }
        return a2?.status == .done && a2?.source != "none" ? .attack2 : .attack1
    }

    private func measured(_ a: Attack) -> Text {
        if a.gpsKnown && a.distanceM == nil {
            return Text("Measured on this device: ") + Text("no guess").bold() + Text(" to measure. The stranger couldn’t place it.")
        }
        if let d = a.distanceM {
            return Text("Measured on this device: ") + Text("\(fmtDistance(d).n) \(fmtDistance(d).u)").bold()
                + Text(" from the real place (\((a.measuredLevel ?? .none).name) level). This is what Tell shows you.")
        }
        return Text("Not checked: this photo has no location data, so Tell doesn’t show a level or distance for it.")
    }
}

struct SourceBadge: View {
    var source: String
    var body: some View {
        let (fg, bg): (Color, Color) = switch source {
        case "on_device": (T.safe, T.safeWash)
        case "in_cloud": (T.water, T.waterWash)
        default: (T.caution, T.cautionWash)
        }
        Text(source).font(.system(size: 14, weight: .bold, design: .monospaced)).foregroundStyle(fg)
            .padding(.horizontal, 8).padding(.vertical, 5)
            .background(bg, in: RoundedRectangle(cornerRadius: 6))
    }
}

// ---------- calm states ----------
struct StateScreen: View {
    var model: AppModel
    var kind: StateKind
    var msg: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            switch kind {
            case .nomodel:
                icon(Sym.stop, T.overprint, T.overprintWash)
                H2(t: "This phone can’t read photos on the device")
                Lede(t: "Tell only reads photos on your device, so we stopped. We won’t upload your photo.", color: T.ink)
                steps(["Tell needs a phone with on-device AI (a 2023 Pro model or newer) and the latest system update.",
                       "Open Settings, turn on the phone’s on-device AI, and wait until its model has finished downloading.",
                       "Then come back and try again."])
                buttons(primary: ("Try again", model.retry), secondary: ("Back to start", model.home))
                if let msg { Caption(t: "Details: \(msg)") }
            case .download:
                icon(Sym.download, T.safe, T.safeWash)
                H2(t: "The photo reader is still getting ready")
                Lede(t: "The phone is downloading its on-device AI model. Your photo waits here and isn’t uploaded.", color: T.ink)
                steps(["Keep the phone connected to the internet and charging for a few minutes.", "The on-device AI section in Settings shows the progress."])
                buttons(primary: ("Try again", model.retry), secondary: ("Not now", model.home))
            case .limit:
                icon(Sym.hourglass, T.caution, T.cautionWash)
                H2(t: "Daily limit reached")
                Lede(t: "Today’s free stranger tests are used up. Try again tomorrow." + (hasClues ? " The clues were already found on your device, so you can hide them now." : ""), color: T.ink)
                if hasClues {
                    buttons(primary: ("Hide the clues we found", model.hideFoundAfterError), secondary: ("Back to start", model.home))
                } else {
                    Button("Back to start", action: model.home).tellButton(.ghost)
                }
            case .offline:
                icon(Sym.offline, T.caution, T.cautionWash)
                H2(t: "You’re offline")
                Lede(t: "Reading works on this device, but the stranger test needs a connection.", color: T.ink)
                if hasClues {
                    buttons(primary: ("Try again", model.retry), secondary: ("Hide the clues we found", model.hideFoundAfterError))
                } else {
                    Button("Try again", action: model.retry).tellButton(.primary)
                }
            case .notconfigured:
                icon("gearshape", T.caution, T.cautionWash)
                H2(t: "Tell isn’t set up for the stranger test yet")
                Lede(t: "This build has no Firebase settings file (GoogleService-Info.plist), so the cloud stranger can’t run. Nothing was uploaded.", color: T.ink)
                steps(["Ask whoever built Tell to add GoogleService-Info.plist to the Xcode project.", "Then run Tell again from Xcode."])
                if hasClues {
                    buttons(primary: ("Hide the clues we found", model.hideFoundAfterError), secondary: ("Back to start", model.home))
                } else {
                    Button("Back to start", action: model.home).tellButton(.ghost)
                }
            case .error:
                icon(Sym.stop, T.overprint, T.overprintWash)
                H2(t: "That didn’t work")
                Lede(t: (msg ?? "Something went wrong.") + " Nothing was uploaded.", color: T.ink)
                buttons(primary: ("Try again", model.retry), secondary: ("Back to start", model.home))
            }
        }
        .padding(.top, 24)
    }

    private var hasClues: Bool { !(model.partialClues ?? []).isEmpty }

    private func icon(_ s: String, _ fg: Color, _ bg: Color) -> some View {
        Image(systemName: s).font(.system(size: 30, weight: .semibold)).foregroundStyle(fg)
            .frame(width: 64, height: 64).background(bg, in: RoundedRectangle(cornerRadius: 16))
    }
    private func steps(_ items: [String]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(Array(items.enumerated()), id: \.offset) { i, t in
                HStack(alignment: .top, spacing: 8) {
                    Text("\(i + 1).").font(T.text(17)).foregroundStyle(T.ink2)
                    Text(t).font(T.text(17)).foregroundStyle(T.ink2).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }
    private func buttons(primary: (String, () -> Void), secondary: (String, () -> Void)) -> some View {
        VStack(spacing: 12) {
            Button(primary.0, action: primary.1).tellButton(.primary)
            Button(secondary.0, action: secondary.1).tellButton(.ghost)
        }
    }
}
