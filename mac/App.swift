import SwiftUI
import AVFoundation

final class Delegate: NSObject, NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

@main struct Splicenote: App {
    @NSApplicationDelegateAdaptor(Delegate.self) var delegate
    @StateObject private var host = Host()
    @State private var monitor: Any?
    var body: some Scene {
        Window("Splicenote", id: "editor") {
            Editor(host: host).onAppear {
                NSApp.activate(ignoringOtherApps: true)
                guard monitor == nil else { return }
                monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
                    guard host.media != nil, !host.composing, !host.loading,
                          NSApp.modalWindow == nil, !(NSApp.keyWindow?.firstResponder is NSTextView),
                          event.modifierFlags.intersection([.command,.control,.option]).isEmpty else { return event }
                    switch event.keyCode {
                    case 49: if !event.isARepeat { host.send("play") }
                    case 123: host.send("back")
                    case 124: host.send("next")
                    default:
                        switch event.charactersIgnoringModifiers?.lowercased() {
                        case "i", "q": host.send("in")
                        case "o", "w": host.send("out")
                        case "m": NotificationCenter.default.post(name: .pinNote, object: nil)
                        default: return event
                        }
                    }
                    return nil
                }
            }
        }.defaultSize(width: 1270, height: 810)
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("Open Movie…") { host.choose() }.keyboardShortcut("o").disabled(host.busy)
                Button("Export Selection…") { host.save() }.keyboardShortcut("e").disabled(host.busy || host.media == nil)
            }
            CommandGroup(replacing: .undoRedo) {
                Button("Undo Edit") { host.send("undo") }.keyboardShortcut("z")
                    .disabled(host.composing || host.media?.state.session.past.isEmpty != false)
                Button("Redo Edit") { host.send("redo") }.keyboardShortcut("z", modifiers: [.command, .shift])
                    .disabled(host.composing || host.media?.state.session.future.isEmpty != false)
            }
        }
    }
}
