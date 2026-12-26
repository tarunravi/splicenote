import SwiftUI
import AVFoundation

// A separate test executable, never shipped in the application.
@main struct WindowCheck {
    @MainActor static func main() {
        checkDraftLinks()
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        let host = Host()
        let view = NSHostingView(rootView: Editor(host: host))
        let window = NSWindow(contentRect: NSRect(x: 80, y: 80, width: 1150, height: 740),
                          styleMask: [.titled, .resizable], backing: .buffered, defer: false)
        window.title = "Splicenote • synthetic review"
        window.contentView = view
        window.makeKeyAndOrderFront(nil)
        Task { @MainActor in
            let dir = URL(fileURLWithPath: CommandLine.arguments[1])
            host.library = dir.appendingPathComponent("window")
            host.open(dir.appendingPathComponent("source.mp4"))
            for _ in 0..<100 where host.loading { try? await Task.sleep(for: .milliseconds(100)) }
            guard let m = host.media else { fatalError(host.error ?? "Open timed out") }
            host.send("seek", at: 15*m.step)
            host.send("in")
            host.send("note", text: "Hold for one beat")
            host.send("next")
            host.send("play")
            try? await Task.sleep(for: .seconds(1))
            precondition(host.position > 16*m.step && host.playing)
            host.pause()
            precondition(host.images.count > 0)
            host.send("jump")
            precondition(host.position == 15*m.step)
            host.send("draft", text: "source.mp4")
            try? await Task.sleep(for: .milliseconds(400))
            precondition(host.composing && host.draft.contains("Hold for one beat"))
            host.threadLink = "t3code://threads/env-1/thread-1"
            host.draft = "Edited + reviewed"
            host.send("draft", text: "other.mp4")
            precondition(host.busy && host.draft == "Edited + reviewed")
            host.composing = false
            try? await Task.sleep(for: .milliseconds(400))
            precondition(host.error == nil && NSApp.windows.contains { $0.isVisible })
            host.send("draft", text: "source.mp4")
            precondition(host.threadLink == "t3code://threads/env-1/thread-1")
            host.composing = false
            host.open(m.url)
            for _ in 0..<100 where host.loading { try? await Task.sleep(for: .milliseconds(100)) }
            precondition(host.error == nil && !host.loading && host.threadLink.isEmpty)
            print("Window playback, thumbnails, note jump and draft sheet passed")
            exit(0)
        }
        app.run()
    }
}
