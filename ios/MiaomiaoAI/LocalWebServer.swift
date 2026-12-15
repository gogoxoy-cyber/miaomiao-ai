import Foundation
import Network

final class LocalWebServer {
    static let shared = LocalWebServer()

    private let queue = DispatchQueue(label: "com.jianguan.miaomiaoai.localwebserver")
    private var listener: NWListener?
    private var rootURL: URL?
    private var readyCallbacks: [(URL) -> Void] = []
    private(set) var baseURL: URL?

    private init() {}

    func start(rootURL: URL, preferredPort: UInt16 = 43127, completion: @escaping (URL) -> Void) {
        queue.async {
            self.rootURL = rootURL
            if let existing = self.baseURL, self.listener?.state == .ready {
                DispatchQueue.main.async { completion(existing) }
                return
            }
            self.readyCallbacks.append(completion)
            if self.listener == nil {
                self.bootListener(port: preferredPort, allowEphemeralFallback: true)
            }
        }
    }

    func ensureRunning() {
        queue.async {
            guard let rootURL = self.rootURL else { return }
            if self.listener == nil || self.listener?.state != .ready {
                self.listener?.cancel()
                self.listener = nil
                self.baseURL = nil
                self.bootListener(port: 43127, allowEphemeralFallback: true)
                _ = rootURL
            }
        }
    }

    private func bootListener(port: UInt16, allowEphemeralFallback: Bool) {
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        if port > 0, let nwPort = NWEndpoint.Port(rawValue: port) {
            params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: nwPort)
        } else {
            params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: .any)
        }

        do {
            let newListener = try NWListener(using: params)
            newListener.stateUpdateHandler = { [weak self] state in
                guard let self = self else { return }
                switch state {
                case .ready:
                    if let actualPort = newListener.port?.rawValue,
                       let url = URL(string: "http://127.0.0.1:\(actualPort)") {
                        self.baseURL = url
                        let callbacks = self.readyCallbacks
                        self.readyCallbacks.removeAll()
                        DispatchQueue.main.async {
                            callbacks.forEach { $0(url) }
                        }
                    }
                case .failed:
                    newListener.cancel()
                    self.listener = nil
                    if allowEphemeralFallback && port != 0 {
                        self.bootListener(port: 0, allowEphemeralFallback: false)
                    }
                default:
                    break
                }
            }
            newListener.newConnectionHandler = { [weak self] conn in
                self?.handle(connection: conn)
            }
            self.listener = newListener
            newListener.start(queue: self.queue)
        } catch {
            if allowEphemeralFallback && port != 0 {
                bootListener(port: 0, allowEphemeralFallback: false)
            }
        }
    }

    private func handle(connection: NWConnection) {
        connection.start(queue: queue)
        receiveRequest(on: connection, accumulated: Data())
    }

    private func receiveRequest(on connection: NWConnection, accumulated: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self = self else {
                connection.cancel()
                return
            }
            var buffer = accumulated
            if let data = data {
                buffer.append(data)
            }
            if error != nil || (buffer.isEmpty && isComplete) {
                connection.cancel()
                return
            }
            if let headerEnd = buffer.range(of: Data("\r\n\r\n".utf8)) {
                let headerData = buffer.subdata(in: 0..<headerEnd.lowerBound)
                let requestText = String(data: headerData, encoding: .utf8) ?? ""
                self.serve(requestText: requestText, on: connection)
            } else if isComplete || buffer.count > 65536 {
                let requestText = String(data: buffer, encoding: .utf8) ?? ""
                self.serve(requestText: requestText, on: connection)
            } else {
                self.receiveRequest(on: connection, accumulated: buffer)
            }
        }
    }

    private func serve(requestText: String, on connection: NWConnection) {
        guard let rootURL = rootURL else {
            send(status: "500 Internal Server Error", mime: "text/plain; charset=utf-8", body: Data("Missing WebDist".utf8), headOnly: false, on: connection)
            return
        }

        let firstLine = requestText.components(separatedBy: "\r\n").first ?? ""
        let parts = firstLine.components(separatedBy: " ")
        let method = parts.first ?? "GET"
        let rawTarget = parts.count >= 2 ? parts[1] : "/"
        let pathNoQuery = rawTarget.components(separatedBy: "?").first ?? "/"
        let decoded = pathNoQuery.removingPercentEncoding ?? pathNoQuery
        let safeSegments = decoded
            .split(separator: "/")
            .map(String.init)
            .filter { !$0.isEmpty && $0 != "." && $0 != ".." }

        var targetURL = rootURL
        if safeSegments.isEmpty {
            targetURL.appendPathComponent("index.html")
        } else {
            for seg in safeSegments {
                targetURL.appendPathComponent(seg)
            }
        }

        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: targetURL.path, isDirectory: &isDir), isDir.boolValue {
            targetURL.appendPathComponent("index.html")
        }

        if FileManager.default.fileExists(atPath: targetURL.path),
           let fileData = try? Data(contentsOf: targetURL) {
            let mime = mimeType(for: targetURL.pathExtension.lowercased())
            if let rangeHeader = parseRangeHeader(requestText: requestText, totalLength: fileData.count) {
                let slice = fileData.subdata(in: rangeHeader.start..<(rangeHeader.end + 1))
                sendPartial(
                    start: rangeHeader.start,
                    end: rangeHeader.end,
                    total: fileData.count,
                    mime: mime,
                    body: slice,
                    headOnly: method == "HEAD",
                    on: connection
                )
            } else {
                send(status: "200 OK", mime: mime, body: fileData, headOnly: method == "HEAD", on: connection)
            }
            return
        }

        // SPA fallback only for non-asset routes
        if targetURL.pathExtension.isEmpty {
            let fallback = rootURL.appendingPathComponent("index.html")
            if let fileData = try? Data(contentsOf: fallback) {
                send(status: "200 OK", mime: "text/html; charset=utf-8", body: fileData, headOnly: method == "HEAD", on: connection)
                return
            }
        }

        send(status: "404 Not Found", mime: "text/plain; charset=utf-8", body: Data("Not Found".utf8), headOnly: method == "HEAD", on: connection)
    }

    private func parseRangeHeader(requestText: String, totalLength: Int) -> (start: Int, end: Int)? {
        guard totalLength > 0 else { return nil }
        for line in requestText.components(separatedBy: "\r\n") {
            let lower = line.lowercased()
            if lower.hasPrefix("range:") {
                let val = line.dropFirst(6).trimmingCharacters(in: .whitespaces).lowercased()
                guard val.hasPrefix("bytes=") else { return nil }
                let spec = String(val.dropFirst(6)).components(separatedBy: ",").first ?? ""
                let bounds = spec.components(separatedBy: "-")
                guard bounds.count == 2 else { return nil }
                let sStr = bounds[0].trimmingCharacters(in: .whitespaces)
                let eStr = bounds[1].trimmingCharacters(in: .whitespaces)
                if sStr.isEmpty, let suffix = Int(eStr), suffix > 0 {
                    let start = max(0, totalLength - suffix)
                    return (start, totalLength - 1)
                }
                if let start = Int(sStr), start >= 0, start < totalLength {
                    let end = eStr.isEmpty ? (totalLength - 1) : min(totalLength - 1, Int(eStr) ?? (totalLength - 1))
                    if start <= end {
                        return (start, end)
                    }
                }
            }
        }
        return nil
    }

    private func sendPartial(start: Int, end: Int, total: Int, mime: String, body: Data, headOnly: Bool, on connection: NWConnection) {
        let header = "HTTP/1.1 206 Partial Content\r\nContent-Type: \(mime)\r\nContent-Length: \(body.count)\r\nContent-Range: bytes \(start)-\(end)/\(total)\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n"
        var response = Data(header.utf8)
        if !headOnly {
            response.append(body)
        }
        connection.send(content: response, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    private func send(status: String, mime: String, body: Data, headOnly: Bool, on connection: NWConnection) {
        let header = "HTTP/1.1 \(status)\r\nContent-Type: \(mime)\r\nContent-Length: \(body.count)\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n"
        var response = Data(header.utf8)
        if !headOnly {
            response.append(body)
        }
        connection.send(content: response, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    private func mimeType(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "wasm": return "application/wasm"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "svg": return "image/svg+xml"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "task", "tflite", "bin": return "application/octet-stream"
        default: return "application/octet-stream"
        }
    }
}
