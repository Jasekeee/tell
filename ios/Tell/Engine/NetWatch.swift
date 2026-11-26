import Foundation

/// One request seen leaving the app.
struct ObservedRequest: Identifiable, Sendable {
    let id: Int
    let time: Date
    let host: String
    let url: String
    let method: String
    /// Body size in bytes, when the system exposes it (nil = not visible to the monitor).
    let bytes: Int?
    /// True if the body looked like it carried image data (JPEG/PNG bytes or base64).
    let imageData: Bool
}

/// A passive request monitor, like src/netwatch.ts. It registers a URLProtocol that never handles
/// anything: the system asks it "can you load this?" for every request, it writes the request down
/// and answers no, so loading carries on untouched. Used only to fill in the proof screen.
final class NetWatch: @unchecked Sendable {
    static let shared = NetWatch()
    private let lock = NSLock()
    private var log: [ObservedRequest] = []

    func start() { URLProtocol.registerClass(NetWatchProtocol.self) }

    var count: Int { lock.withLock { log.count } }
    func since(_ i: Int) -> [ObservedRequest] { lock.withLock { Array(log.dropFirst(i)) } }
    var all: [ObservedRequest] { lock.withLock { log } }

    fileprivate func record(_ r: URLRequest) {
        guard let url = r.url, let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http" || scheme == "wss" || scheme == "ws" else { return }
        let body = r.httpBody
        lock.withLock {
            // the same request is offered more than once; keep the first sighting
            if let last = log.last, last.url == url.absoluteString, Date().timeIntervalSince(last.time) < 0.05 { return }
            log.append(ObservedRequest(id: log.count, time: Date(), host: url.host ?? "", url: url.absoluteString,
                                       method: r.httpMethod ?? "GET", bytes: body?.count, imageData: body.map(NetWatch.looksLikeImage) ?? false))
        }
    }

    /// The stranger test's own hosts (AI Logic + App Check).
    static func isStrangerHost(_ host: String) -> Bool {
        host.range(of: "firebasevertexai\\.googleapis\\.com|firebaseappcheck\\.googleapis\\.com|firebaselogging|firebase", options: .regularExpression) != nil
    }

    /// JPEG/PNG magic bytes, or their base64 forms ("/9j/" = JPEG, "iVBORw0KGgo" = PNG), or an inlineData part.
    nonisolated static func looksLikeImage(_ d: Data) -> Bool {
        if d.starts(with: [0xFF, 0xD8, 0xFF]) || d.starts(with: [0x89, 0x50, 0x4E, 0x47]) { return true }
        guard let s = String(data: d, encoding: .utf8) else { return false }
        return s.range(of: "inlineData|inline_data|\"data\"\\s*:\\s*\"/9j/|iVBORw0KGgo", options: .regularExpression) != nil
    }
}

private final class NetWatchProtocol: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool {
        NetWatch.shared.record(request)
        return false
    }
    override class func canInit(with task: URLSessionTask) -> Bool {
        if let r = task.currentRequest ?? task.originalRequest { NetWatch.shared.record(r) }
        return false
    }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {}
    override func stopLoading() {}
}
