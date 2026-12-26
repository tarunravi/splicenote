import AVFoundation
import AppKit

let dir = URL(fileURLWithPath: CommandLine.arguments[1])
let source = dir.appendingPathComponent("source.mp4")
let destination = dir.appendingPathComponent("result.mp4")
Task { @MainActor in
    do {
        let m = try await Media(source, library: dir)
        let frame = m.step
        precondition(frame == 25000)
        if CommandLine.arguments.count > 2 {
            precondition(m.cut.notes.count == 1 && m.cut.notes[0].done)
            precondition(m.cut.first == frame * 13 && m.cut.end == frame * 85)
            let result = try await Media(destination, library: dir)
            precondition(abs(result.duration - 72 * frame) < frame)
            print("Fresh process restored cut and note, reopened MP4")
            exit(0)
        }
        let player = AVPlayer(playerItem: AVPlayerItem(asset: m.asset))
        let pos = try m.command("seek", at: frame * 17 + 1).target
        let ok = await player.seek(to: time(pos), toleranceBefore: .zero, toleranceAfter: .zero)
        precondition(ok && ticks(player.currentTime()) == frame * 17)
        let note = "Hold this shot 🎬\n“Longer”"
        try m.command("note", at: frame * 5, text: note)
        try m.command("in", at: frame * 13)
        try m.command("out", at: frame * 85)
        precondition(m.state.trimmed == [true])
        do { try m.command("in", at: frame * 86); fatalError("Invalid trim accepted") } catch {}
        try m.command("resolve")
        try m.command("undo")
        precondition(!m.cut.notes[0].done)
        try m.command("redo")
        let draft = try m.command("draft", text: "source.mp4").draft
        precondition(draft.contains(note) && draft.contains("outside current cut"))
        do { _ = try m.export(to: source); fatalError("Unsafe output accepted") } catch {}
        let job = try m.export(to: destination)
        try await job.export(to: destination, as: .mp4)
        print("Seek, timed comment, trim, undo/redo, draft and export passed")
        exit(0)
    } catch {
        print("Failure", error)
        exit(1)
    }
}
dispatchMain()
