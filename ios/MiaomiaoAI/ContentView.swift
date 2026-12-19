import SwiftUI
import WebKit
import UIKit
import Photos

struct ContentView: UIViewRepresentable {
    final class ContainerView: UIView {
        let cameraHostView = UIView()
        let webView: WKWebView

        init(webView: WKWebView) {
            self.webView = webView
            super.init(frame: .zero)
            backgroundColor = UIColor(red: 1.0, green: 0.969, blue: 0.961, alpha: 1.0)
            cameraHostView.backgroundColor = .black
            cameraHostView.isHidden = true
            addSubview(cameraHostView)
            addSubview(webView)
        }

        required init?(coder: NSCoder) {
            fatalError("init(coder:) has not been implemented")
        }

        override func layoutSubviews() {
            super.layoutSubviews()
            cameraHostView.frame = bounds
            webView.frame = bounds
            NativeCameraManager.shared.updatePreviewFrame(cameraHostView.bounds)
        }
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> ContainerView {
        let webDistURL = resolveWebDistRoot()

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.allowsAirPlayForMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(context.coordinator, name: "appleHealth")
        config.userContentController.add(context.coordinator, name: "saveMedia")
        config.userContentController.add(context.coordinator, name: "voiceCall")
        config.userContentController.add(context.coordinator, name: "nativeCamera")
        config.userContentController.add(context.coordinator, name: "haptic")
        config.userContentController.add(context.coordinator, name: "notifications")

        if let webDistURL = webDistURL {
            let schemeHandler = LocalBundleSchemeHandler(rootURL: webDistURL)
            config.setURLSchemeHandler(schemeHandler, forURLScheme: LocalBundleSchemeHandler.scheme)
        }

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.uiDelegate = context.coordinator
        webView.navigationDelegate = context.coordinator
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        let cream = UIColor(red: 1.0, green: 0.969, blue: 0.961, alpha: 1.0)
        webView.backgroundColor = cream
        webView.scrollView.backgroundColor = cream
        context.coordinator.webView = webView
        context.coordinator.webDistURL = webDistURL

        let container = ContainerView(webView: webView)
        NativeCameraManager.shared.attach(previewHostView: container.cameraHostView, webView: webView)

        if webDistURL != nil {
            context.coordinator.startInitialLoad()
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
        return container
    }

    func updateUIView(_ uiView: ContainerView, context: Context) {}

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
        var webDistURL: URL?
        var currentEntryURL: URL?
        var usingOfflineScheme: Bool = false
        private var localRestartAttempted: Bool = false
        private var loadWatchdog: DispatchWorkItem?

        func startInitialLoad() {
            guard let webDistURL = webDistURL else { return }
            localRestartAttempted = false
            usingOfflineScheme = false
            LocalWebServer.shared.start(rootURL: webDistURL, preferredPort: 43127, timeout: 1.5) { [weak self] baseURL in
                guard let self = self else { return }
                if let baseURL = baseURL {
                    self.loadLocalServerEntry(baseURL: baseURL)
                } else {
                    self.switchToOfflineScheme()
                }
            }
        }

        private func loadLocalServerEntry(baseURL: URL) {
            guard let webView = webView else { return }
            let entryURL = baseURL.appendingPathComponent("index.html")
            currentEntryURL = entryURL
            usingOfflineScheme = false
            scheduleLoadWatchdog(seconds: 2.0)
            let req = URLRequest(url: entryURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2.5)
            webView.load(req)
        }

        private func switchToOfflineScheme() {
            cancelLoadWatchdog()
            guard let webView = webView else { return }
            usingOfflineScheme = true
            let offlineURL = LocalBundleSchemeHandler.entryURL
            currentEntryURL = offlineURL
            webView.stopLoading()
            webView.load(URLRequest(url: offlineURL))
        }

        private func scheduleLoadWatchdog(seconds: TimeInterval) {
            cancelLoadWatchdog()
            let item = DispatchWorkItem { [weak self] in
                guard let self = self, !self.usingOfflineScheme else { return }
                // If loopback hangs (e.g., iPhone VPN/proxy blackholing 127.0.0.1), switch immediately to in-memory bundle scheme
                self.switchToOfflineScheme()
            }
            loadWatchdog = item
            DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: item)
        }

        private func cancelLoadWatchdog() {
            loadWatchdog?.cancel()
            loadWatchdog = nil
        }

        private func recoverFromLocalLoadError() {
            cancelLoadWatchdog()
            if !localRestartAttempted {
                localRestartAttempted = true
                LocalWebServer.shared.restart(preferredPort: 43127, timeout: 1.5) { [weak self] freshBaseURL in
                    guard let self = self else { return }
                    if let freshBaseURL = freshBaseURL {
                        self.loadLocalServerEntry(baseURL: freshBaseURL)
                    } else {
                        self.switchToOfflineScheme()
                    }
                }
            } else {
                // Local TCP loopback is blocked (e.g., VPN/HTTP proxy) -> seamless zero-network failover
                switchToOfflineScheme()
            }
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            if message.name == "appleHealth" {
                HealthKitSleepManager.shared.fetchHealthSummary { payload in
                    guard let data = try? JSONSerialization.data(withJSONObject: payload),
                          let json = String(data: data, encoding: .utf8) else { return }
                    DispatchQueue.main.async {
                        self.webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('appleHealthData', { detail: \(json) }))")
                    }
                }
                return
            }

            if message.name == "saveMedia" {
                handleSaveMedia(message.body)
                return
            }

            if message.name == "voiceCall" {
                NativeVoiceCallManager.shared.handleMessage(message.body, webView: self.webView)
                return
            }

            if message.name == "nativeCamera" {
                NativeCameraManager.shared.handleMessage(message.body, webView: self.webView)
                return
            }

            if message.name == "haptic" {
                handleHaptic(message.body)
                return
            }

            if message.name == "notifications" {
                NotificationManager.shared.handleMessage(message.body, webView: self.webView)
            }
        }

        private func handleHaptic(_ body: Any) {
            let style = (body as? String) ?? ((body as? [String: Any])?["style"] as? String) ?? "light"
            DispatchQueue.main.async {
                switch style {
                case "success":
                    UINotificationFeedbackGenerator().notificationOccurred(.success)
                case "warning":
                    UINotificationFeedbackGenerator().notificationOccurred(.warning)
                case "medium":
                    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                default:
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                }
            }
        }

        private func handleSaveMedia(_ body: Any) {
            guard let dict = body as? [String: Any] else {
                notifySaveMedia(ok: false, message: "未能识别媒体文件路径")
                return
            }

            // Native iOS PNG/JPEG image save (e.g. Weekly Report analysis chart -> Photos)
            if (dict["type"] as? String) == "image",
               let dataUrl = dict["dataUrl"] as? String,
               let commaIdx = dataUrl.firstIndex(of: ",") {
                let b64 = String(dataUrl[dataUrl.index(after: commaIdx)...])
                guard let imgData = Data(base64Encoded: b64),
                      let uiImage = UIImage(data: imgData) else {
                    notifySaveMedia(ok: false, message: "图片解码失败，请重试")
                    return
                }
                saveImageToPhotos(image: uiImage)
                return
            }

            let rawPath = (dict["url"] as? String) ?? (dict["path"] as? String) ?? ""
            guard !rawPath.isEmpty else {
                notifySaveMedia(ok: false, message: "未能识别视频文件路径")
                return
            }

            if (rawPath.hasPrefix("http://") || rawPath.hasPrefix("https://")),
               !rawPath.hasPrefix("http://127.0.0.1"),
               let remoteURL = URL(string: rawPath) {
                notifySaveMedia(ok: true, message: "正在下载高清真人视频到相册，请稍候...")
                let task = URLSession.shared.downloadTask(with: remoteURL) { tempLocation, response, error in
                    if let error = error {
                        DispatchQueue.main.async {
                            self.notifySaveMedia(ok: false, message: "视频下载失败：\(error.localizedDescription)")
                        }
                        return
                    }
                    guard let tempLocation = tempLocation else {
                        DispatchQueue.main.async {
                            self.notifySaveMedia(ok: false, message: "视频下载结果为空")
                        }
                        return
                    }
                    let tempDir = FileManager.default.temporaryDirectory
                    let destURL = tempDir.appendingPathComponent("beihetuan-\(UUID().uuidString).mp4")
                    do {
                        if FileManager.default.fileExists(atPath: destURL.path) {
                            try FileManager.default.removeItem(at: destURL)
                        }
                        try FileManager.default.copyItem(at: tempLocation, to: destURL)
                        self.saveVideoToPhotos(videoURL: destURL, cleanupAfter: true)
                    } catch {
                        DispatchQueue.main.async {
                            self.notifySaveMedia(ok: false, message: "临时视频处理失败：\(error.localizedDescription)")
                        }
                    }
                }
                task.resume()
                return
            }

            var cleaned = rawPath
            if let parsed = URL(string: rawPath),
               (parsed.scheme == LocalBundleSchemeHandler.scheme || parsed.host == "127.0.0.1") {
                cleaned = parsed.path
            }
            cleaned = cleaned
                .replacingOccurrences(of: "./", with: "")
                .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
            guard let root = Bundle.main.resourceURL?.appendingPathComponent("WebDist", isDirectory: true) else {
                notifySaveMedia(ok: false, message: "未找到内置视频目录")
                return
            }
            let videoURL = root.appendingPathComponent(cleaned)
            guard FileManager.default.fileExists(atPath: videoURL.path) else {
                notifySaveMedia(ok: false, message: "内置示范视频不存在：\(cleaned)")
                return
            }
            saveVideoToPhotos(videoURL: videoURL, cleanupAfter: false)
        }

        private func saveVideoToPhotos(videoURL: URL, cleanupAfter: Bool) {
            let finishCleanup = {
                if cleanupAfter {
                    try? FileManager.default.removeItem(at: videoURL)
                }
            }
            let saveBlock = {
                PHPhotoLibrary.shared().performChanges({
                    PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: videoURL)
                }) { success, error in
                    DispatchQueue.main.async {
                        if success {
                            self.notifySaveMedia(ok: true, message: "高清真人舞蹈视频已保存到 iPhone 相册 ✓")
                            finishCleanup()
                        } else {
                            self.presentShareSheet(for: videoURL)
                            if let error = error {
                                self.notifySaveMedia(ok: true, message: "已打开系统分享面板保存视频（\(error.localizedDescription)）")
                            }
                        }
                    }
                }
            }

            if #available(iOS 14, *) {
                PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                    DispatchQueue.main.async {
                        if status == .authorized || status == .limited {
                            saveBlock()
                        } else {
                            self.presentShareSheet(for: videoURL)
                            self.notifySaveMedia(ok: true, message: "已唤起系统保存/分享窗口，请点击「存储视频」")
                        }
                    }
                }
            } else {
                PHPhotoLibrary.requestAuthorization { status in
                    DispatchQueue.main.async {
                        if status == .authorized {
                            saveBlock()
                        } else {
                            self.presentShareSheet(for: videoURL)
                            self.notifySaveMedia(ok: true, message: "已唤起系统保存/分享窗口，请点击「存储视频」")
                        }
                    }
                }
            }
        }

        private func saveImageToPhotos(image: UIImage) {
            let saveBlock = {
                PHPhotoLibrary.shared().performChanges({
                    PHAssetChangeRequest.creationRequestForAsset(from: image)
                }) { success, error in
                    DispatchQueue.main.async {
                        if success {
                            self.notifySaveMedia(ok: true, message: "分析长图已保存到 iPhone 相册 ✓")
                        } else {
                            self.presentShareSheet(items: [image])
                            if let error = error {
                                self.notifySaveMedia(ok: true, message: "已打开系统分享面板保存图片（\(error.localizedDescription)）")
                            }
                        }
                    }
                }
            }

            if #available(iOS 14, *) {
                PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                    DispatchQueue.main.async {
                        if status == .authorized || status == .limited {
                            saveBlock()
                        } else {
                            self.presentShareSheet(items: [image])
                            self.notifySaveMedia(ok: true, message: "已唤起系统分享面板，点击「存储图像」即可保存到相册")
                        }
                    }
                }
            } else {
                PHPhotoLibrary.requestAuthorization { status in
                    DispatchQueue.main.async {
                        if status == .authorized {
                            saveBlock()
                        } else {
                            self.presentShareSheet(items: [image])
                            self.notifySaveMedia(ok: true, message: "已唤起系统分享面板，点击「存储图像」即可保存到相册")
                        }
                    }
                }
            }
        }

        private func presentShareSheet(for url: URL) {
            presentShareSheet(items: [url])
        }

        private func presentShareSheet(items: [Any]) {
            guard let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
                  let rootVC = scene.windows.first?.rootViewController else { return }
            let vc = UIActivityViewController(activityItems: items, applicationActivities: nil)
            if let pop = vc.popoverPresentationController {
                pop.sourceView = rootVC.view
                pop.sourceRect = CGRect(x: rootVC.view.bounds.midX, y: rootVC.view.bounds.midY, width: 1, height: 1)
            }
            rootVC.present(vc, animated: true)
        }

        private func notifySaveMedia(ok: Bool, message: String) {
            let payload: [String: Any] = ["ok": ok, "message": message]
            guard let data = try? JSONSerialization.data(withJSONObject: payload),
                  let json = String(data: data, encoding: .utf8) else { return }
            webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('saveMediaResult', { detail: \(json) }))")
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            cancelLoadWatchdog()
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            handleNavigationError(error, in: webView)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            handleNavigationError(error, in: webView)
        }

        private func handleNavigationError(_ error: Error, in webView: WKWebView) {
            let nsErr = error as NSError
            if nsErr.domain == NSURLErrorDomain && nsErr.code == NSURLErrorCancelled { return }
            if nsErr.domain == "WebKitErrorDomain" && nsErr.code == 102 { return }

            let failedURLString = (nsErr.userInfo[NSURLErrorFailingURLStringErrorKey] as? String) ?? ""
            let isLocalServerFailure = failedURLString.isEmpty
                || failedURLString.hasPrefix("http://127.0.0.1")
                || failedURLString.hasPrefix("http://localhost")

            if !usingOfflineScheme && isLocalServerFailure {
                recoverFromLocalLoadError()
                return
            }

            if !isLocalServerFailure && !failedURLString.hasPrefix("\(LocalBundleSchemeHandler.scheme)://") {
                return
            }

            showError(error, in: webView)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            cancelLoadWatchdog()
            if usingOfflineScheme {
                webView.load(URLRequest(url: LocalBundleSchemeHandler.entryURL))
                return
            }
            localRestartAttempted = false
            LocalWebServer.shared.restart(preferredPort: 43127, timeout: 1.5) { [weak self] freshBaseURL in
                guard let self = self else { return }
                if let freshBaseURL = freshBaseURL {
                    self.loadLocalServerEntry(baseURL: freshBaseURL)
                } else {
                    self.switchToOfflineScheme()
                }
            }
        }

        private func showError(_ error: Error, in webView: WKWebView) {
            let escaped = error.localizedDescription
                .replacingOccurrences(of: "&", with: "&amp;")
                .replacingOccurrences(of: "<", with: "&lt;")
                .replacingOccurrences(of: ">", with: "&gt;")
            let retryHref = LocalBundleSchemeHandler.entryURL.absoluteString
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

        // Open target="_blank" external links (e.g., AI live web search citations) in Safari!
        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = navigationAction.request.url,
               let scheme = url.scheme?.lowercased(),
               (scheme == "http" || scheme == "https") {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            return nil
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
