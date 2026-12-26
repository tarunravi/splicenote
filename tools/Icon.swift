// Render the two clips and playhead directly at each macOS icon size.
import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let ink = NSColor(srgbRed: 0.09, green: 0.08, blue: 0.16, alpha: 1)
let violet = NSColor(srgbRed: 0.47, green: 0.33, blue: 0.98, alpha: 1)
let lilac = NSColor(srgbRed: 0.85, green: 0.79, blue: 1, alpha: 1)
let mint = NSColor(srgbRed: 0.48, green: 1, blue: 0.83, alpha: 1)

func tile(_ x: Int, _ y: Int, _ w: Int, _ h: Int, _ radius: Int) -> NSBezierPath {
    NSBezierPath(roundedRect: NSRect(x: x, y: y, width: w, height: h),
                 xRadius: CGFloat(radius), yRadius: CGFloat(radius))
}

for points in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let size = points * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size,
                                      bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                                      isPlanar: false, colorSpaceName: .deviceRGB,
                                      bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        let context = NSGraphicsContext(bitmapImageRep: bitmap)!
        NSGraphicsContext.current = context
        let factor = CGFloat(size) / 1024
        context.cgContext.scaleBy(x: factor, y: factor)
        let base = tile(100, 100, 824, 824, 186)
        NSGradient(starting: ink, ending: NSColor(srgbRed: 0.25, green: 0.21, blue: 0.43, alpha: 1))!
            .draw(in: base, angle: 75)
        lilac.withAlphaComponent(0.32).setStroke()
        base.lineWidth = 10
        base.stroke()
        let clips = NSGradient(starting: violet, ending: lilac)!
        clips.draw(in: tile(222, 534, 456, 168, 48), angle: 28)
        clips.draw(in: tile(346, 322, 456, 168, 48), angle: 208)
        ink.setFill()
        tile(470, 255, 84, 510, 32).fill()
        mint.setFill()
        tile(492, 238, 40, 526, 20).fill()
        tile(437, 718, 150, 76, 28).fill()
        NSGraphicsContext.restoreGraphicsState()
        let name = "icon_\(points)x\(points)" + (scale == 2 ? "@2x" : "") + ".png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
    }
}
