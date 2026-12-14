import Cocoa
import WebKit

class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    var serverProcess: Process?

    func applicationDidFinishLaunching(_ notification: Notification) {
        startEmbeddedServerIfNeeded()

        let windowRect = NSRect(x: 0, y: 0, width: 430, height: 860)
        window = NSWindow(
            contentRect: windowRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "喵喵 AI · 治愈系陪伴软件"
        window.center()
        window.minSize = NSSize(width: 375, height: 680)
        window.backgroundColor = NSColor(calibratedRed: 1.0, green: 0.97, blue: 0.96, alpha: 1.0)

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.mediaTypesRequiringUserActionForPlayback = []

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.uiDelegate = self
        webView.navigationDelegate = self
        window.contentView?.addSubview(webView)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) {
            if let url = URL(string: "http://localhost:3001") {
                self.webView.load(URLRequest(url: url))
            }
        }
    }

    func startEmbeddedServerIfNeeded() {
        let bundlePath = Bundle.main.bundlePath
        let appDir = (bundlePath as NSString).deletingLastPathComponent
        let serverScript = (appDir as NSString).appendingPathComponent("server/index.mjs")
        guard FileManager.default.fileExists(atPath: serverScript) else { return }

        let checkTask = Process()
        checkTask.executableURL = URL(fileURLWithPath: "/usr/sbin/lsof")
        checkTask.arguments = ["-i", ":3001", "-sTCP:LISTEN"]
        let pipe = Pipe()
        checkTask.standardOutput = pipe
        try? checkTask.run()
        checkTask.waitUntilExit()
        let out = String(data: pipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""
        if !out.isEmpty { return }

        let nodeCandidates = ["/usr/local/bin/node", "/opt/homebrew/bin/node", "/usr/bin/node"]
        let nodePath = nodeCandidates.first { FileManager.default.fileExists(atPath: $0) }
            ?? "/usr/bin/env"

        let proc = Process()
        proc.currentDirectoryURL = URL(fileURLWithPath: appDir)
        if nodePath == "/usr/bin/env" {
            proc.executableURL = URL(fileURLWithPath: "/usr/bin/env")
            proc.arguments = ["node", serverScript]
        } else {
            proc.executableURL = URL(fileURLWithPath: nodePath)
            proc.arguments = [serverScript]
        }
        try? proc.run()
        self.serverProcess = proc
    }

    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.begin { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    @available(macOS 12.0, *)
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.grant)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        serverProcess?.terminate()
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
