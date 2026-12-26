import SwiftUI
import AVFoundation
import UniformTypeIdentifiers

@MainActor final class Host: ObservableObject {
    let player = AVPlayer()
    @Published var media: Media?
    @Published var position: Int64 = 0
    @Published var playing = false
    @Published var loading = false
    @Published var error: String?
    @Published var draft = ""
    @Published var threadLink = ""
    @Published var composing = false
    @Published var images: [Int: NSImage] = [:]
    @Published var job: AVAssetExportSession?
    @Published var result: URL?
    @Published var progress: Float = 0
    private var clock: Any?
    private var thumbs: Task<Void, Never>?
    var busy: Bool { composing || loading || job != nil }
    var library = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("Splicenote/Reviews")

    init() {
        clock = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 30), queue: .main) {
            [weak self] t in
            MainActor.assumeIsolated {
                guard let self, self.playing, let media = self.media, t.isNumeric else { return }
                self.position = max(0, min(media.duration, ticks(t)))
                if self.position >= media.cut.end || self.player.rate == 0 { self.pause() }
            }
        }
    }

    func choose() {
        guard !busy else { return }
        pause()
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.movie, .video]
        panel.allowsMultipleSelection = false
        if panel.runModal() == .OK, let url = panel.url { open(url) }
    }

    func open(_ url: URL) {
        guard !busy else { return }
        pause()
        loading = true
        Task {
            defer { loading = false }
            do {
                let m = try await Media(url, library: library)
                thumbs?.cancel()
                media = m
                images = [:]
                result = nil
                draft = ""
                threadLink = ""
                composing = false
                player.replaceCurrentItem(with: AVPlayerItem(asset: m.asset))
                seek(m.cut.first)
                thumbs = Task {
                    let generator = AVAssetImageGenerator(asset: m.asset)
                    generator.appliesPreferredTrackTransform = true
                    generator.maximumSize = CGSize(width: 300, height: 180)
                    for i in 0..<16 {
                        let t = time(m.duration * Int64(2*i+1) / 32)
                        guard !Task.isCancelled, media === m else { break }
                        if let (image, _) = try? await generator.image(at: t), media === m {
                            images[i] = NSImage(cgImage: image, size: .zero)
                        }
                    }
                }
            } catch { self.error = error.localizedDescription }
        }
    }

    func pause() {
        player.pause()
        playing = false
    }

    func seek(_ t: Int64) {
        pause()
        player.currentItem?.forwardPlaybackEndTime = .invalid
        position = t
        player.seek(to: time(t), toleranceBefore: .zero, toleranceAfter: .zero)
    }

    func send(_ op: String, _ index: Int = 0, at: Int64? = nil, text: String = "") {
        guard let m = media, !loading, !composing else { return }
        if op == "play" && playing { pause(); return }
        do {
            let reply = try m.command(op, at: at ?? position, index: index, text: text)
            switch reply.effect {
            case "play":
                if player.currentItem?.status == .failed {
                    throw player.currentItem?.error ?? Problem("Playback failed.")
                }
                seek(reply.target)
                player.currentItem?.forwardPlaybackEndTime = time(m.cut.end)
                playing = true
                player.play()
            case "draft":
                pause()
                draft = reply.draft
                composing = true
            case "refresh":
                objectWillChange.send()
            default:
                seek(reply.target)
                objectWillChange.send()
            }
        } catch { self.error = error.localizedDescription }
    }

    func save() {
        guard let m = media, !busy else { return }
        pause()
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.mpeg4Movie]
        panel.nameFieldStringValue = m.url.deletingPathExtension().lastPathComponent + " - cut.mp4"
        panel.message = "Export the selected range to a new MP4 filename."
        guard panel.runModal() == .OK, let dest = panel.url else { return }
        do {
            let session = try m.export(to: dest)
            job = session
            progress = 0
            result = nil
            Task {
                for await status in session.states(updateInterval: 0.2) {
                    guard job === session else { return }
                    if case .exporting(let p) = status { progress = Float(p.fractionCompleted) }
                }
            }
            Task {
                defer { job = nil }
                do {
                    try await session.export(to: dest, as: .mp4)
                    result = dest
                } catch is CancellationError {
                    return
                } catch { self.error = error.localizedDescription }
            }
        } catch { self.error = error.localizedDescription }
    }
}

final class Surface: NSView {
    override func makeBackingLayer() -> CALayer { AVPlayerLayer() }
}
struct Preview: NSViewRepresentable {
    let player: AVPlayer
    func makeNSView(context: Context) -> Surface {
        let view = Surface()
        view.wantsLayer = true
        (view.layer as? AVPlayerLayer)?.player = player
        return view
    }
    func updateNSView(_ view: Surface, context: Context) {}
}
