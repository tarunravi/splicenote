import SwiftUI

let lilac = Color(red: 0.73, green: 0.66, blue: 1)
let ink = Color(red: 0.078, green: 0.08, blue: 0.098)
let panel = Color(red: 0.108, green: 0.11, blue: 0.132)
let orange = Color(red: 1, green: 0.49, blue: 0.29)
func stamp(_ tick: Int64) -> String {
    let ms = tick / 600
    return String(format: "%02lld:%02lld:%02lld.%03lld", ms/3600000, ms/60000%60, ms/1000%60, ms%1000)
}

struct Timeline: View {
    @ObservedObject var host: Host
    let media: Media
    @State private var edge: UInt64?
    @State private var target: Int64 = 0

    var body: some View {
        VStack(spacing: 16) {
            HStack(spacing: 14) {
                Label("Source", systemImage: "film.stack").bold()
                Text(media.url.lastPathComponent).lineLimit(1).foregroundStyle(.secondary)
                Spacer()
                Text("IN   " + stamp(media.cut.first)).foregroundStyle(lilac)
                Text("OUT   " + stamp(media.cut.end)).foregroundStyle(lilac)
                Button("Reset") { host.send("reset") }
                    .disabled(media.cut.first == 0 && media.cut.end == media.duration)
            }.monospacedDigit()
            GeometryReader { geo in
                let w = geo.size.width
                let total = CGFloat(media.duration)
                let left = CGFloat(edge == 1 ? target : media.cut.first) / total * w
                let right = CGFloat(edge == 2 ? target : media.cut.end) / total * w
                let x = CGFloat(host.position) / total * w
                ZStack(alignment: .topLeading) {
                    ForEach(0..<41, id: \.self) { i in
                        VStack(alignment: .leading, spacing: 3) {
                            if i%5 == 0 && i < 40 {
                                Text(stamp(media.duration * Int64(i) / 40)).font(.system(size: 10, design: .monospaced))
                            } else { Color.clear.frame(width: 1, height: 12) }
                            Rectangle().frame(width: 1, height: i%5 == 0 ? 10 : 5)
                        }.foregroundStyle(.secondary).offset(x: w * CGFloat(i)/40)
                    }
                    HStack(spacing: 0) {
                        ForEach(0..<16, id: \.self) { i in
                            ZStack {
                                lilac.opacity(0.15)
                                if let image = host.images[i] {
                                    Image(nsImage: image).resizable().scaledToFill()
                                }
                            }.frame(width: w/16, height: 68).clipped()
                        }
                    }.clipShape(RoundedRectangle(cornerRadius: 6)).offset(y: 37)
                    Color.black.opacity(0.68).frame(width: left, height: 68).offset(y: 37)
                    Color.black.opacity(0.68).frame(width: max(0,w-right), height: 68).offset(x: right, y: 37)
                    RoundedRectangle(cornerRadius: 5).strokeBorder(lilac, lineWidth: 2)
                        .frame(width: max(1,right-left), height: 68).offset(x: left, y: 37)
                    ForEach([left,right], id: \.self) { p in
                        RoundedRectangle(cornerRadius: 3).fill(lilac).frame(width: 10,height: 68)
                            .overlay(Capsule().fill(ink).frame(width: 2,height: 20))
                            .offset(x: p-5, y: 37)
                    }
                    Rectangle().fill(orange).frame(width: 2, height: 115).offset(x: x-1)
                    Image(systemName: "arrowtriangle.down.fill").foregroundStyle(orange).offset(x:x-7,y:-4)
                    Color.clear.contentShape(Rectangle()).gesture(DragGesture(minimumDistance: 0)
                        .onChanged { event in
                            let first = UInt64(media.cut.first), end = UInt64(media.cut.end)
                            if edge == nil {
                                let start = UInt64(max(0, min(1,event.startLocation.x/w))*total)
                                edge = event.startLocation.y < 37 ? 0 :
                                    splice_handle(first, end, start, UInt64(10*total/w))
                            }
                            let t = UInt64(max(0,min(1,event.location.x/w))*total)
                            target = Int64(splice_drag(edge ?? 0, first, end, UInt64(media.step),
                                                       UInt64(media.duration), t))
                            host.seek(target)
                        }
                        .onEnded { _ in
                            if edge == 1 && target != media.cut.first { host.send("in", at: target) }
                            if edge == 2 && target != media.cut.end { host.send("out", at: target) }
                            edge = nil
                        })
                    ForEach(media.cut.notes.indices, id: \.self) { i in
                        let note = media.cut.notes[i]
                        Button { host.send("jump", i) } label: {
                            Image(systemName: "bookmark.fill").foregroundStyle(note.done ? Color.gray : .yellow)
                        }.buttonStyle(.plain).help(note.text).offset(x: w * CGFloat(note.at)/total-5, y: 21)
                    }
                }
            }.frame(height: 116)
            HStack {
                Text("Drag an edge to trim   ·   I / O to mark   ·   M to comment")
                Spacer()
                Label(stamp(media.cut.end-media.cut.first) + " selected", systemImage: "scissors")
            }.font(.caption).foregroundStyle(.secondary).monospacedDigit()
        }.padding(22).background(panel)
    }
}
