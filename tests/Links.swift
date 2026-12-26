import Foundation

// Pure construction only. Never open an application or touch the pasteboard.
func checkDraftLinks() {
    let prompt = "A+B & #1? 50% = yes\n🎬 नमस्ते\n&model=x&provider=y"
    func check(_ input: String, _ destination: String) {
        let result = T3Link.make(prompt, thread: input)
        guard case .success(let url) = result else { fatalError("Rejected a valid destination") }
        precondition(url.absoluteString.hasPrefix(destination + "?prompt="))
        precondition(!url.absoluteString.contains("+"))
        let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
        precondition(query == [URLQueryItem(name: "prompt", value: prompt)])
    }
    check("  ", "t3code://new")
    check(" https://app.t3.codes/threads/env-1/mcp%3A1/\n", "t3code://threads/env-1/mcp%3A1")
    check("t3code://threads/env-2/a_b.c", "t3code://threads/env-2/a_b.c")
    for suffix in ["", "a", "/b", "a/", "a//b", "a/b/c", "a/b?prompt=x", "a/b#x",
                   "a/%2e%2e", "a/%2F", "a/%5c", "a/%252F", "a/%00", "a/%", "a/b c"] {
        precondition(T3Link.make(prompt, thread: "t3code://threads/" + suffix) == .failure(.invalid))
    }
    for input in ["https://evil.test/threads/a/b", "https://app.t3.codes@evil.test/threads/a/b",
                  "file:///tmp/a", "t3code://new", "t3code-dev://threads/a/b"] {
        precondition(T3Link.make(prompt, thread: input) == .failure(.invalid))
    }
    let limit = String(repeating: "🎬", count: 4000)
    precondition((try? T3Link.make(limit, thread: "").get()) != nil)
    precondition(T3Link.make(limit + "!", thread: "") == .failure(.long))
    precondition(T3Link.make(" \n\u{200b}\u{202e}", thread: "") == .failure(.empty))
    print("Local T3 draft link checks passed")
}
