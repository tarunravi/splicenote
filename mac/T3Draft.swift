import SwiftUI

// Foundation handles the URL boundary. The review text comes from Blood.
enum T3Link {
    static let limit = 8_000 // T3 v0.1.17 measures JavaScript string length in UTF-16 units.
    private static let unreserved = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~")
    static let application = URL(fileURLWithPath: "/Applications/T3 Code (Beta).app")

    enum Issue: String, Error {
        case empty = "Enter a visible prompt."
        case long = "T3 links allow 8,000 UTF-16 units. Shorten the draft or copy it."
        case invalid = "Paste a T3 thread share link without a query or fragment, or clear it for a new conversation."
    }

    static func make(_ draft: String, thread: String) -> Result<URL, Issue> {
        guard draft.utf16.count <= limit else { return .failure(.long) }
        guard draft.unicodeScalars.contains(where: {
            !$0.properties.isWhitespace && !$0.properties.isDefaultIgnorableCodePoint &&
                $0.properties.generalCategory != .control
        }) else { return .failure(.empty) }

        let input = thread.trimmingCharacters(in: .whitespacesAndNewlines)
        var base = "t3code://new"
        if !input.isEmpty {
            // Only reuse the two IDs. Never forward a supplied URL or its parameters.
            let prefixes = ["https://app.t3.codes/threads/", "t3code://threads/"]
            guard let prefix = prefixes.first(where: { input.hasPrefix($0) }) else { return .failure(.invalid) }
            var path = input.dropFirst(prefix.count)
            if path.last == "/" { path = path.dropLast() }
            let parts = path.split(separator: "/", omittingEmptySubsequences: false)
            guard parts.count == 2 else { return .failure(.invalid) }
            base = "t3code://threads"
            for part in parts {
                guard let id = part.removingPercentEncoding,
                      !id.isEmpty, id != ".", id != "..",
                      id.unicodeScalars.allSatisfy({ unreserved.contains($0) || $0 == ":" }),
                      let encoded = id.addingPercentEncoding(withAllowedCharacters: unreserved)
                else { return .failure(.invalid) }
                base += "/" + encoded
            }
        }
        // URLQueryItem leaves literal + intact, which URLSearchParams decodes as space.
        guard let prompt = draft.addingPercentEncoding(withAllowedCharacters: unreserved),
              let url = URL(string: base + "?prompt=" + prompt) else { return .failure(.invalid) }
        return .success(url)
    }
}

struct DraftSheet: View {
    @ObservedObject var host: Host
    @State private var failure: String?
    @State private var opening = false

    var body: some View {
        let link = T3Link.make(host.draft, thread: host.threadLink)
        VStack(alignment: .leading, spacing: 14) {
            Label("T3 draft", systemImage: "bubble.left.and.text.bubble.right").font(.title2.bold())
            TextEditor(text: $host.draft).font(.body).padding(8).frame(height: 180)
                .accessibilityLabel("Draft text")
            TextField("T3 thread share link (optional)", text: $host.threadLink)
                .textFieldStyle(.roundedBorder)
                .autocorrectionDisabled()
            if case .failure(let issue) = link {
                Text(issue.rawValue).foregroundStyle(.orange)
            } else if let failure {
                Text(failure).foregroundStyle(.orange)
            } else {
                Text(host.threadLink.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                     ? "Opens a new conversation. Paste a share link to continue a thread."
                     : "Opens the linked conversation for this movie.")
                    .foregroundStyle(.secondary)
            }
            Text("Only the text above goes to T3 Code. Choose a provider and model there, then review before sending.")
                .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            HStack {
                Button("Cancel") { host.composing = false }.keyboardShortcut(.cancelAction)
                Spacer()
                Button("Copy draft") {
                    NSPasteboard.general.clearContents()
                    if NSPasteboard.general.setString(host.draft, forType: .string) {
                        host.composing = false
                    } else { failure = "Couldn’t copy. Select the text and press ⌘C." }
                }
                Button("Open draft in T3 Code") {
                    if case .success(let url) = link { open(url) }
                }.buttonStyle(.borderedProminent).tint(lilac).foregroundStyle(ink)
                    .disabled((try? link.get()) == nil)
            }
        }
        .padding(24).frame(width: 550).disabled(opening)
        .onChange(of: host.draft) { failure = nil }
        .onChange(of: host.threadLink) { failure = nil }
    }

    private func open(_ url: URL) {
        guard Bundle(url: T3Link.application)?.bundleIdentifier == "com.t3tools.t3code" else {
            failure = "T3 Code (Beta) wasn’t found in Applications. Use Copy draft."
            return
        }
        opening = true
        Task { @MainActor in
            defer { opening = false }
            do {
                _ = try await NSWorkspace.shared.open([url], withApplicationAt: T3Link.application,
                                                      configuration: .init())
                // Keep the edited text available if T3 declines the link after launch.
            } catch {
                failure = "Couldn’t open T3 Code. Use Copy draft."
            }
        }
    }
}
