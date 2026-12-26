import AVFoundation
import AppKit
import CryptoKit

let scale: CMTimeScale = 600000
func time(_ ticks: Int64) -> CMTime { CMTime(value: ticks, timescale: scale) }
func ticks(_ t: CMTime) -> Int64 { t.convertScale(scale, method: .roundHalfAwayFromZero).value }

struct Note: Codable { var at: Int64, text: String, done: Bool }
struct Cut: Codable { var first: Int64, end: Int64, notes: [Note] }
struct Session: Codable { var cut: Cut, past = [Cut](), future = [Cut]() }
struct Request: Encodable {
    let op: String, duration: Int64, step: Int64, at: Int64, index: Int, text: String, session: Session
}
struct Reply: Decodable {
    let session: Session, target: Int64, draft: String, trimmed: [Bool], save: Bool, effect: String
}
struct Problem: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
}

final class Media {
    let url: URL, asset: AVURLAsset, duration: Int64, step: Int64, record: URL
    let details: String
    private(set) var state: Reply
    var cut: Cut { state.session.cut }

    init(_ file: URL, library: URL) async throws {
        guard file.isFileURL else { throw Problem("Choose a local movie.") }
        url = file.standardizedFileURL.resolvingSymlinksInPath()
        let a = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
        asset = a
        guard let video = try await a.loadTracks(withMediaType: .video).first,
              try await a.load(.isPlayable), try await a.load(.isExportable) else {
            throw Problem("Choose a playable, unprotected video file.")
        }
        let length = try await a.load(.duration)
        guard length.isNumeric, length.seconds > 0, length.seconds <= 604800 else {
            throw Problem("Invalid or unsupported duration.")
        }
        duration = ticks(length)
        let (rate, size, transform) = try await video.load(.nominalFrameRate, .naturalSize, .preferredTransform)
        let rect = size.applying(transform)
        step = max(1, Int64((Double(scale) / Double(rate > 0 ? rate : 30)).rounded()))
        details = String(format: "%.0f × %.0f   ·   %.2f fps", abs(rect.width), abs(rect.height), rate)
        let info = try url.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey])
        let identity = "\(url.path)|\(info.fileSize ?? 0)|\(info.contentModificationDate?.timeIntervalSince1970 ?? 0)|\(duration)"
        let key = SHA256.hash(data: Data(identity.utf8)).map { String(format: "%02x", $0) }.joined()
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        record = library.appendingPathComponent(key + ".json")
        let initial = FileManager.default.fileExists(atPath: record.path)
            ? try JSONDecoder().decode(Cut.self, from: Data(contentsOf: record))
            : Cut(first: 0, end: duration, notes: [])
        state = Reply(session: Session(cut: initial), target: 0, draft: "", trimmed: [], save: false, effect: "")
        state = try command("load")
    }

    // Only the Blood reducer can change a cut. Publish a revision after its atomic write.
    @discardableResult
    func command(_ op: String, at: Int64 = 0, index: Int = 0, text: String = "") throws -> Reply {
        let edit = Array(op.utf8).withUnsafeBufferPointer { splice_writes($0.baseAddress, $0.count) != 0 }
        let input = try JSONEncoder().encode(Request(op: op, duration: duration, step: step,
            at: at, index: index, text: text, session: edit ? state.session : Session(cut: cut)))
        var output = Data(count: input.count * 2 + 2048)
        while true {
            let count = input.withUnsafeBytes { src in
                output.withUnsafeMutableBytes { dst in
                    Int(splice_edit(src.bindMemory(to: UInt8.self).baseAddress, src.count,
                                    dst.bindMemory(to: UInt8.self).baseAddress, dst.count))
                }
            }
            guard blood_last_trap_code() == 0, count > 0 else {
                throw Problem("Edit unavailable. Check the in and out points or the saved review.")
            }
            if count > output.count { output.count = count; continue }
            let reply = try JSONDecoder().decode(Reply.self, from: output.prefix(count))
            if reply.save {
                try JSONEncoder().encode(reply.session.cut).write(to: record, options: .atomic)
                state = reply
            }
            return reply
        }
    }

    func export(to dest: URL) throws -> AVAssetExportSession {
        let plan = try command("export").session.cut
        guard !FileManager.default.fileExists(atPath: dest.path),
              dest.standardizedFileURL.resolvingSymlinksInPath() != url else {
            throw Problem("Choose a new filename. Existing files are protected.")
        }
        guard let job = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetHighestQuality),
              job.supportedFileTypes.contains(.mp4) else { throw Problem("MP4 export unavailable for this format.") }
        job.timeRange = CMTimeRange(start: time(plan.first), end: time(plan.end))
        job.shouldOptimizeForNetworkUse = true
        return job
    }
}
