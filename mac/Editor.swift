import SwiftUI
import AVFoundation

struct Action: View {
    let symbol: String, hint: String, run: () -> Void
    init(_ symbol: String, _ hint: String, _ run: @escaping () -> Void) {
        self.symbol = symbol; self.hint = hint; self.run = run
    }
    var body: some View {
        Button(action: run) {
            Image(systemName: symbol).frame(width: 24, height: 24).contentShape(Rectangle())
        }.buttonStyle(.plain).help(hint).accessibilityLabel(hint)
    }
}

struct Editor: View {
    @ObservedObject var host: Host
    @State private var note = ""
    @FocusState private var writing: Bool
    @State private var chat = true

    var body: some View {
        VStack(spacing: 0) {
            header
            Divider()
            if let m = host.media {
                HStack(spacing: 0) {
                    VStack(spacing: 0) {
                        Preview(player: host.player).background(.black)
                        transport(m)
                        Divider()
                        Timeline(host: host, media: m)
                    }
                    if chat {
                        Divider()
                        review(m).frame(width: 305)
                    }
                }
            } else {
                VStack(spacing: 18) {
                    Image(systemName: "film.stack").font(.system(size: 52)).foregroundStyle(lilac)
                    Text("Start a review").font(.largeTitle.bold())
                    Text("Drop a movie here to trim it and leave timed notes.").foregroundStyle(.secondary)
                    Button("Open movie…") { host.choose() }.buttonStyle(.borderedProminent)
                        .tint(lilac).foregroundStyle(ink).controlSize(.large)
                    Text("⌘ O     •     Local files only").foregroundStyle(.secondary).font(.caption)
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(ink).preferredColorScheme(.dark).tint(lilac)
        .frame(minWidth: 1020, minHeight: 650)
        .overlay { if host.loading { ProgressView("Opening…").padding(30).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 12)) } }
        .dropDestination(for: URL.self) { urls, _ in
            guard let url = urls.first, !host.busy else { return false }
            host.open(url); return true
        }
        .onChange(of: host.media?.url) { note = ""; writing = false }
        .onReceive(NotificationCenter.default.publisher(for: .pinNote)) { _ in
            chat = true; host.pause()
            DispatchQueue.main.async { writing = true }
        }
        .alert("Splicenote", isPresented: Binding(get: { host.error != nil }, set: { if !$0 { host.error = nil } })) {
            Button("OK") { host.error = nil }
        } message: { Text(host.error ?? "") }
        .sheet(isPresented: $host.composing) {
            VStack(alignment: .leading, spacing: 16) {
                Text("T3 draft").font(.title2.bold())
                TextEditor(text: $host.draft).font(.body).padding(8).frame(height: 180)
                Text("Copy this draft and paste it into T3. No media or messages are sent.")
                    .foregroundStyle(.secondary)
                HStack {
                    Spacer()
                    Button("Cancel") { host.composing = false }.keyboardShortcut(.cancelAction)
                    Button("Copy draft") {
                        NSPasteboard.general.clearContents()
                        NSPasteboard.general.setString(host.draft, forType: .string)
                        host.composing = false
                    }.keyboardShortcut(.defaultAction)
                }
            }.padding(24).frame(width: 510)
        }
    }

    var header: some View {
        HStack(spacing: 14) {
            Image(systemName: "rectangle.split.2x1.fill").foregroundStyle(lilac).font(.title2)
            Text("Splicenote").font(.headline)
            Divider().frame(height: 18)
            Button { host.choose() } label: { Label("Open", systemImage: "folder") }.disabled(host.busy)
            if let m = host.media {
                Text(m.details).foregroundStyle(.secondary)
                Spacer()
                if let url = host.result {
                    Button("Show export") { NSWorkspace.shared.activateFileViewerSelecting([url]) }
                }
                Action("arrow.uturn.backward","Undo  ⌘Z") { host.send("undo") }.disabled(m.state.session.past.isEmpty)
                Action("arrow.uturn.forward","Redo  ⇧⌘Z") { host.send("redo") }.disabled(m.state.session.future.isEmpty)
                Action("sidebar.right","Toggle review") { chat.toggle() }
                if let job = host.job {
                    ProgressView(value: host.progress).frame(width: 85)
                    Button("Cancel") { job.cancelExport() }
                } else {
                    Button { host.save() } label: { Label("Export", systemImage: "square.and.arrow.up") }
                        .buttonStyle(.borderedProminent).foregroundStyle(ink).disabled(host.busy)
                }
            } else { Spacer() }
        }.padding(.horizontal, 20).frame(height: 54).background(panel)
    }

    func transport(_ m: Media) -> some View {
        HStack(spacing: 12) {
            Text(stamp(host.position)).foregroundStyle(orange).monospacedDigit()
            Text("/  " + stamp(m.duration)).foregroundStyle(.secondary).monospacedDigit()
            Spacer()
            Action("backward.frame.fill","Previous frame  ←") { host.send("back") }
            Action(host.playing ? "pause.fill" : "play.fill","Play selection  Space") { host.send("play") }.font(.title3)
            Action("forward.frame.fill","Next frame  →") { host.send("next") }
            Spacer()
            Button("Set In") { host.send("in") }.help("I")
            Button("Set Out") { host.send("out") }.help("O")
        }.padding(.horizontal, 20).frame(height: 52)
    }

    func review(_ m: Media) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Label("Edit chat", systemImage: "bubble.left.and.bubble.right").font(.headline)
                Spacer()
                Text("\(m.cut.notes.filter { !$0.done }.count) open").foregroundStyle(.secondary)
            }.padding()
            Divider()
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        if m.cut.notes.isEmpty {
                            Text("Pause on a frame and press M to leave a note. Select a note’s time to return to the shot.")
                                .foregroundStyle(.secondary).lineSpacing(4).padding(8)
                        }
                        ForEach(m.cut.notes.indices, id: \.self) { i in
                            card(m, i).id(i)
                        }
                    }.padding(12)
                }.onChange(of: m.cut.notes.count) { old, new in
                    if new > old { proxy.scrollTo(new-1, anchor: .bottom) }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                TextField("Comment on this frame…", text: $note, axis: .vertical)
                    .textFieldStyle(.plain).lineLimit(2...6).focused($writing)
                    .onChange(of: writing) { if writing { host.pause() } }
                    .onKeyPress(.escape) { writing = false; return .handled }
                HStack {
                    Label(stamp(host.position), systemImage: "bookmark.fill").foregroundStyle(.yellow).monospacedDigit()
                    Spacer()
                    Button("Add note") {
                        let count = m.cut.notes.count
                        host.send("note", text: note.trimmingCharacters(in: .whitespacesAndNewlines))
                        if m.cut.notes.count > count { note = ""; writing = false }
                    }.keyboardShortcut(.return, modifiers: .command)
                        .disabled(note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || host.position >= m.duration)
                }
            }.padding(12).background(panel, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(writing ? lilac : .white.opacity(0.14))).padding(12)
        }.background(ink)
    }

    func card(_ m: Media, _ i: Int) -> some View {
        let n = m.cut.notes[i]
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Button { host.send("jump", i) } label: {
                    Label(stamp(n.at), systemImage: "bookmark.fill").foregroundStyle(.yellow).monospacedDigit()
                }.buttonStyle(.plain)
                Spacer()
                if m.state.trimmed[i] { Text("Trimmed").font(.caption).foregroundStyle(.secondary) }
            }
            Text(n.text).textSelection(.enabled).fixedSize(horizontal: false, vertical: true).strikethrough(n.done)
            HStack {
                Button("T3 draft ↗") { host.send("draft", i, text: m.url.lastPathComponent) }
                    .buttonStyle(.plain).foregroundStyle(lilac)
                Spacer()
                Button(n.done ? "Reopen" : "Resolve") { host.send("resolve", i) }
                Action("trash","Delete note") { host.send("delete", i) }
            }.font(.caption)
        }.padding(12).background(panel, in: RoundedRectangle(cornerRadius: 10))
    }
}

extension Notification.Name { static let pinNote = Notification.Name("Splicenote.Pin") }
