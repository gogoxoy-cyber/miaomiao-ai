import Foundation
import WebKit

/// In-process WKURLSchemeHandler (`beihetuan://app/...`) serving bundled WebDist directly from app storage.
/// Zero TCP sockets, zero loopback ports, 100% immune to iPhone VPN/proxy interception and iOS background socket suspension.
final class LocalBundleSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "beihetuan"
    static let entryURL = URL(string: "beihetuan://app/index.html")!

    private let rootURL: URL
    private let ioQueue = DispatchQueue(label: "com.jianguan.miaomiaoai.scheme.io", qos: .userInitiated)
    private let taskLock = NSLock()
    private var activeTasks: Set<ObjectIdentifier> = []

    init(rootURL: URL) {
        self.rootURL = rootURL
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let taskId = ObjectIdentifier(urlSchemeTask as AnyObject)
        taskLock.lock()
        activeTasks.insert(taskId)
        taskLock.unlock()

        let request = urlSchemeTask.request
        let url = request.url ?? Self.entryURL
        let method = (request.httpMethod ?? "GET").uppercased()
        let rangeHeader = request.value(forHTTPHeaderField: "Range")

        ioQueue.async { [weak self] in
            guard let self = self else { return }
            let result = self.buildResponse(for: url, method: method, rangeHeader: rangeHeader)

            DispatchQueue.main.async {
                self.taskLock.lock()
                let stillActive = self.activeTasks.remove(taskId) != nil
                self.taskLock.unlock()
                guard stillActive else { return }

                urlSchemeTask.didReceive(result.response)
                if method != "HEAD" && !result.body.isEmpty {
                    urlSchemeTask.didReceive(result.body)
                }
                urlSchemeTask.didFinish()
            }
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        let taskId = ObjectIdentifier(urlSchemeTask as AnyObject)
        taskLock.lock()
        activeTasks.remove(taskId)
        taskLock.unlock()
    }

    private func buildResponse(for url: URL, method: String, rangeHeader: String?) -> (response: URLResponse, body: Data) {
        if method == "OPTIONS" {
            let headers: [String: String] = [
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
                "Access-Control-Allow-Headers": "Range, Origin, Accept, Content-Type",
                "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
                "Content-Length": "0"
            ]
            let resp = HTTPURLResponse(url: url, statusCode: 204, httpVersion: "HTTP/1.1", headerFields: headers)!
            return (resp, Data())
        }

        let decodedPath = url.path.removingPercentEncoding ?? url.path
        let safeSegments = decodedPath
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

        if !FileManager.default.fileExists(atPath: targetURL.path), targetURL.pathExtension.isEmpty {
            targetURL = rootURL.appendingPathComponent("index.html")
        }

        if FileManager.default.fileExists(atPath: targetURL.path),
           let fileData = try? Data(contentsOf: targetURL) {
            let mime = Self.mimeType(for: targetURL.pathExtension.lowercased())
            if let range = Self.parseRangeHeader(rangeHeader, totalLength: fileData.count) {
                let slice = fileData.subdata(in: range.start..<(range.end + 1))
                let headers: [String: String] = [
                    "Content-Type": mime,
                    "Content-Length": "\(slice.count)",
                    "Content-Range": "bytes \(range.start)-\(range.end)/\(fileData.count)",
                    "Accept-Ranges": "bytes",
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
                    "Cache-Control": "no-cache"
                ]
                let resp = HTTPURLResponse(url: url, statusCode: 206, httpVersion: "HTTP/1.1", headerFields: headers)!
                return (resp, slice)
            } else {
                let headers: [String: String] = [
                    "Content-Type": mime,
                    "Content-Length": "\(fileData.count)",
                    "Accept-Ranges": "bytes",
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
                    "Cache-Control": "no-cache"
                ]
                let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
                return (resp, fileData)
            }
        }

        let notFoundData = Data("Not Found".utf8)
        let headers: [String: String] = [
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Length": "\(notFoundData.count)",
            "Access-Control-Allow-Origin": "*"
        ]
        let resp = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: headers)!
        return (resp, notFoundData)
    }

    private static func parseRangeHeader(_ rawHeader: String?, totalLength: Int) -> (start: Int, end: Int)? {
        guard let rawHeader = rawHeader, totalLength > 0 else { return nil }
        let val = rawHeader.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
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
        return nil
    }

    private static func mimeType(for ext: String) -> String {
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
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "task", "tflite", "bin": return "application/octet-stream"
        default: return "application/octet-stream"
        }
    }
}
