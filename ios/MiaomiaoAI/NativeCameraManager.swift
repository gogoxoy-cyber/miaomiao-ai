import Foundation
import AVFoundation
import UIKit
import CoreImage
import WebKit

/// Native iOS Live Camera Manager for AI Video Call:
/// - Runs `AVCaptureSession` directly behind the transparent `WKWebView` (zero WKWebView `getUserMedia` issues!)
/// - Sets `automaticallyConfiguresApplicationAudioSession = false` so it NEVER conflicts with `AVAudioEngine` voice call
/// - Supports front/rear camera switching & instant Portrait-oriented JPEG frame capture for DeepSeek Vision
final class NativeCameraManager: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    static let shared = NativeCameraManager()

    private weak var webView: WKWebView?
    private weak var previewHostView: UIView?
    private var previewLayer: AVCaptureVideoPreviewLayer?

    private let sessionQueue = DispatchQueue(label: "com.jianguan.miaomiaoai.camera.session")
    private let videoOutputQueue = DispatchQueue(label: "com.jianguan.miaomiaoai.camera.output")
    private let ciContext = CIContext(options: nil)
    private let frameLock = NSLock()

    private var captureSession: AVCaptureSession?
    private var currentPosition: AVCaptureDevice.Position = .front
    private var latestPixelBuffer: CVPixelBuffer?
    private var isRunning: Bool = false

    func attach(previewHostView: UIView, webView: WKWebView) {
        self.previewHostView = previewHostView
        self.webView = webView
    }

    func updatePreviewFrame(_ bounds: CGRect) {
        DispatchQueue.main.async { [weak self] in
            self?.previewLayer?.frame = bounds
        }
    }

    func handleMessage(_ body: Any, webView: WKWebView?) {
        self.webView = webView
        guard let dict = body as? [String: Any],
              let action = dict["action"] as? String else {
            return
        }

        switch action {
        case "startCamera":
            let facing = (dict["facing"] as? String) ?? "user"
            let pos: AVCaptureDevice.Position = (facing == "environment") ? .back : .front
            startCamera(position: pos)
        case "switchCamera":
            let facing = (dict["facing"] as? String)
            let nextPos: AVCaptureDevice.Position
            if let facing = facing {
                nextPos = (facing == "environment") ? .back : .front
            } else {
                nextPos = (currentPosition == .front) ? .back : .front
            }
            startCamera(position: nextPos)
        case "stopCamera":
            stopCamera()
        case "captureFrame":
            let reqId = (dict["requestId"] as? String) ?? ""
            captureLatestFrame(requestId: reqId)
        default:
            break
        }
    }

    private func startCamera(position: AVCaptureDevice.Position) {
        currentPosition = position
        let status = AVCaptureDevice.authorizationStatus(for: .video)
        switch status {
        case .authorized:
            configureAndStartSession(position: position)
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                if granted {
                    self?.configureAndStartSession(position: position)
                } else {
                    self?.emit(["type": "cameraError", "message": "未开启相机权限，请在 iPhone「设置 → 贝和团」开启相机权限"])
                }
            }
        default:
            emit(["type": "cameraError", "message": "未开启相机权限，请在 iPhone「设置 → 贝和团 → 相机」允许访问"])
        }
    }

    private func configureAndStartSession(position: AVCaptureDevice.Position) {
        sessionQueue.async { [weak self] in
            guard let self = self else { return }

            if let existing = self.captureSession {
                existing.stopRunning()
                self.captureSession = nil
            }

            let session = AVCaptureSession()
            session.automaticallyConfiguresApplicationAudioSession = false
            session.beginConfiguration()
            if session.canSetSessionPreset(.vga640x480) {
                session.sessionPreset = .vga640x480
            } else if session.canSetSessionPreset(.medium) {
                session.sessionPreset = .medium
            }

            let device =
                AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position)
                ?? AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
                ?? AVCaptureDevice.default(for: .video)

            guard let camDevice = device,
                  let input = try? AVCaptureDeviceInput(device: camDevice),
                  session.canAddInput(input) else {
                session.commitConfiguration()
                self.emit(["type": "cameraError", "message": "无法初始化 iPhone 摄像头，请稍后重试"])
                return
            }
            session.addInput(input)

            let output = AVCaptureVideoDataOutput()
            output.alwaysDiscardsLateVideoFrames = true
            output.videoSettings = [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
            ]
            output.setSampleBufferDelegate(self, queue: self.videoOutputQueue)
            if session.canAddOutput(output) {
                session.addOutput(output)
            }

            if let conn = output.connection(with: .video) {
                if #available(iOS 17.0, *) {
                    if conn.isVideoRotationAngleSupported(90) {
                        conn.videoRotationAngle = 90
                    }
                } else if conn.isVideoOrientationSupported {
                    conn.videoOrientation = .portrait
                }
                if conn.isVideoMirroringSupported {
                    conn.isVideoMirrored = (position == .front)
                }
            }

            session.commitConfiguration()
            self.captureSession = session
            self.isRunning = true

            DispatchQueue.main.async {
                self.installPreviewLayer(for: session)
                self.setWebViewTransparent(true)
            }

            session.startRunning()

            self.emit([
                "type": "cameraReady",
                "facing": position == .front ? "user" : "environment"
            ])
        }
    }

    private func installPreviewLayer(for session: AVCaptureSession) {
        guard let host = previewHostView else { return }
        previewLayer?.removeFromSuperlayer()
        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        layer.frame = host.bounds
        host.layer.insertSublayer(layer, at: 0)
        previewLayer = layer
        host.isHidden = false
    }

    private func setWebViewTransparent(_ transparent: Bool) {
        guard let wv = webView else { return }
        if transparent {
            wv.isOpaque = false
            wv.backgroundColor = .clear
            wv.scrollView.backgroundColor = .clear
        } else {
            let cream = UIColor(red: 1.0, green: 0.969, blue: 0.961, alpha: 1.0)
            wv.isOpaque = false
            wv.backgroundColor = cream
            wv.scrollView.backgroundColor = cream
        }
    }

    func stopCamera() {
        sessionQueue.async { [weak self] in
            guard let self = self else { return }
            self.isRunning = false
            self.captureSession?.stopRunning()
            self.captureSession = nil
            self.frameLock.lock()
            self.latestPixelBuffer = nil
            self.frameLock.unlock()
            DispatchQueue.main.async {
                self.previewLayer?.removeFromSuperlayer()
                self.previewLayer = nil
                self.previewHostView?.isHidden = true
                self.setWebViewTransparent(false)
            }
            self.emit(["type": "cameraStopped"])
        }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard isRunning, let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        frameLock.lock()
        latestPixelBuffer = pixelBuffer
        frameLock.unlock()
    }

    private func captureLatestFrame(requestId: String) {
        videoOutputQueue.async { [weak self] in
            guard let self = self else { return }
            self.frameLock.lock()
            let buffer = self.latestPixelBuffer
            self.frameLock.unlock()

            guard let pb = buffer else {
                self.emit(["type": "cameraFrame", "requestId": requestId, "ok": false])
                return
            }

            let ciImage = CIImage(cvPixelBuffer: pb)
            let extent = ciImage.extent
            guard extent.width > 0 && extent.height > 0,
                  let cgImage = self.ciContext.createCGImage(ciImage, from: extent) else {
                self.emit(["type": "cameraFrame", "requestId": requestId, "ok": false])
                return
            }

            let uiImage = UIImage(cgImage: cgImage)
            guard let jpegData = uiImage.jpegData(compressionQuality: 0.72) else {
                self.emit(["type": "cameraFrame", "requestId": requestId, "ok": false])
                return
            }

            let b64 = jpegData.base64EncodedString()
            let dataUrl = "data:image/jpeg;base64,\(b64)"
            self.emit([
                "type": "cameraFrame",
                "requestId": requestId,
                "ok": true,
                "dataUrl": dataUrl
            ])
        }
    }

    private func emit(_ payload: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('nativeCameraEvent', { detail: \(json) }))")
        }
    }
}
