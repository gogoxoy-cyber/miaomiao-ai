import SwiftUI
import WebKit
import UIKit

struct ContentView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(context.coordinator, name: "appleHealth")

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.uiDelegate = context.coordinator
        webView.navigationDelegate = context.coordinator
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        let cream = UIColor(red: 1.0, green: 0.969, blue: 0.961, alpha: 1.0)
        webView.backgroundColor = cream
        webView.scrollView.backgroundColor = cream
        context.coordinator.webView = webView

        if let webDistURL = resolveWebDistRoot() {
            LocalWebServer.shared.start(rootURL: webDistURL, preferredPort: 43127) { baseURL in
                let entryURL = baseURL.appendingPathComponent("index.html")
                context.coordinator.currentEntryURL = entryURL
                webView.load(URLRequest(url: entryURL))
            }
        } else {
            let fallbackHTML = """
            <!doctype html><html lang="zh-CN"><meta charset="utf-8">
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <body style="margin:0;background:#FFF7F5;color:#3A2E33;font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;">
              <div>
                <h2 style="margin:0 0 8px;">贝和团 · 资源包未找到</h2>
                <p style="margin:0;color:#8E7F85;font-size:14px;">未能定位内置 WebDist 资源目录，请重新安装最新测试版。</p>
              </div>
            </body></html>
            """
            webView.loadHTMLString(fallbackHTML, baseURL: nil)
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    private func resolveWebDistRoot() -> URL? {
        if let bundleIndex = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "WebDist") {
            return bundleIndex.deletingLastPathComponent()
        }
        if let resourceWebDist = Bundle.main.resourceURL?.appendingPathComponent("WebDist", isDirectory: true),
           FileManager.default.fileExists(atPath: resourceWebDist.appendingPathComponent("index.html").path) {
            return resourceWebDist
        }
        return nil
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate {
        weak var webView: WKWebView?
        var currentEntryURL: URL?

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "appleHealth" else { return }
            HealthKitSleepManager.shared.fetchLastNightSleep { payload in
                guard let payload = payload,
                      let data = try? JSONSerialization.data(withJSONObject: payload),
                      let json = String(data: data, encoding: .utf8) else { return }
                DispatchQueue.main.async {
                    self.webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('appleHealthSleep', { detail: \(json) }))")
                }
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            showError(error, in: webView)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            LocalWebServer.shared.ensureRunning()
            showError(error, in: webView)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            LocalWebServer.shared.ensureRunning()
            if let entry = currentEntryURL {
                webView.load(URLRequest(url: entry))
            } else {
                webView.reload()
            }
        }

        private func showError(_ error: Error, in webView: WKWebView) {
            let nsErr = error as NSError
            if nsErr.domain == NSURLErrorDomain && nsErr.code == NSURLErrorCancelled { return }
            let escaped = error.localizedDescription
                .replacingOccurrences(of: "&", with: "&amp;")
                .replacingOccurrences(of: "<", with: "&lt;")
                .replacingOccurrences(of: ">", with: "&gt;")
            let retryHref = currentEntryURL?.absoluteString ?? ""
            let html = """
            <!doctype html><html lang="zh-CN"><meta charset="utf-8">
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <body style="margin:0;background:#FFF7F5;color:#3A2E33;font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;">
              <div style="background:#fff;border-radius:20px;padding:20px;max-width:320px;box-shadow:0 8px 24px rgba(0,0,0,0.06);">
                <h3 style="margin:0 0 8px;">贝和团页面加载异常</h3>
                <p style="margin:0 0 14px;color:#8E7F85;font-size:13px;">\(escaped)</p>
                <a href="\(retryHref)" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#FF6B93;color:#fff;text-decoration:none;font-weight:600;font-size:14px;">点击重试</a>
              </div>
            </body></html>
            """
            webView.loadHTMLString(html, baseURL: nil)
        }

        @available(iOS 15.0, *)
        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping (WKPermissionDecision) -> Void
        ) {
            decisionHandler(.grant)
        }
    }
}
