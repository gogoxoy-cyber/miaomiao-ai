import Foundation
import AVFoundation
import QuartzCore
import Speech
import WebKit

/// Native iOS Voice & Video Call Audio Engine:
/// - Real-time Mandarin/English streaming ASR via Apple Speech.framework (`SFSpeechRecognizer` + `AVAudioEngine`)
/// - Hardware acoustic echo cancellation via `.voiceChat` audio mode + `.defaultToSpeaker`
/// - Real-time mic & AI speaker amplitude metering for Doubao-style reactive orb animation
/// - Auto end-of-speech silence detection (~1.1s pause) for hands-free continuous conversation
/// - Native `AVAudioPlayer` playback for neural HD MP3 TTS + zero-latency `AVSpeechSynthesizer` fast mode + 0ms interrupt
final class NativeVoiceCallManager: NSObject, AVAudioPlayerDelegate, AVSpeechSynthesizerDelegate {
    static let shared = NativeVoiceCallManager()

    private weak var webView: WKWebView?
    private let audioEngine = AVAudioEngine()
    private var speechRecognizer: SFSpeechRecognizer?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?

    private var audioPlayer: AVAudioPlayer?
    private let synthesizer = AVSpeechSynthesizer()
    private var activeDownloadTask: URLSessionDataTask?

    private var silenceTimer: Timer?
    private var speakMeterTimer: Timer?
    private var lastTranscript: String = ""
    private var currentLocaleId: String = "zh-CN"
    private var isListening: Bool = false
    private var isSpeaking: Bool = false
    private var callActive: Bool = false
    private var currentSpeakToken: String = ""
    private var lastMicMeterTs: TimeInterval = 0

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    func handleMessage(_ body: Any, webView: WKWebView?) {
        self.webView = webView
        guard let dict = body as? [String: Any],
              let action = dict["action"] as? String else {
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            switch action {
            case "startCall":
                let locale = (dict["locale"] as? String) ?? "zh-CN"
                self.startCall(localeId: locale)
            case "startListening":
                let locale = (dict["locale"] as? String) ?? self.currentLocaleId
                self.startListening(localeId: locale)
            case "stopListening":
                self.stopListeningInternal(emitFinalIfAny: false)
            case "commitListening":
                self.stopListeningInternal(emitFinalIfAny: true)
            case "speakUrl":
                let url = (dict["url"] as? String) ?? ""
                let token = (dict["token"] as? String) ?? ""
                let fallbackText = (dict["fallbackText"] as? String) ?? ""
                let fallbackLang = (dict["fallbackLang"] as? String) ?? "zh-CN"
                let fallbackRate = (dict["fallbackRate"] as? Double) ?? 0.52
                self.speakUrl(urlString: url, token: token, fallbackText: fallbackText, fallbackLang: fallbackLang, fallbackRate: fallbackRate)
            case "speakLocal":
                let text = (dict["text"] as? String) ?? ""
                let token = (dict["token"] as? String) ?? ""
                let lang = (dict["lang"] as? String) ?? "zh-CN"
                let rate = (dict["rate"] as? Double) ?? 0.53
                self.speakLocal(text: text, token: token, lang: lang, rate: rate)
            case "interrupt":
                self.interruptPlayback(notify: true)
            case "endCall":
                self.endCall()
            default:
                break
            }
        }
    }

    // MARK: - Permissions & Audio Session

    private func startCall(localeId: String) {
        currentLocaleId = localeId
        callActive = true

        SFSpeechRecognizer.requestAuthorization { [weak self] speechStatus in
            AVAudioSession.sharedInstance().requestRecordPermission { micGranted in
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    guard micGranted else {
                        self.emit(["type": "error", "message": "未开启麦克风权限，请在 iPhone「设置 → 贝和团」开启麦克风后重试"])
                        return
                    }
                    guard speechStatus == .authorized else {
                        self.emit(["type": "error", "message": "未开启语音识别权限，请在 iPhone「设置 → 贝和团 → 语音识别」开启后即可免手动通话"])
                        return
                    }
                    self.configureCallAudioSession()
                    self.emit(["type": "ready"])
                }
            }
        }
    }

    private func configureCallAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(
                .playAndRecord,
                mode: .voiceChat,
                options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP]
            )
            try session.setActive(true, options: .notifyOthersOnDeactivation)
        } catch {
            // Fallback to standard playAndRecord if voiceChat fails on a specific audio route
            try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, options: [.defaultToSpeaker])
            try? AVAudioSession.sharedInstance().setActive(true)
        }
    }

    private func restorePlaybackAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .moviePlayback, options: [.mixWithOthers])
            try session.setActive(true)
        } catch {
            // Best-effort restore
        }
    }

    // MARK: - Streaming Speech Recognition

    private func startListening(localeId: String) {
        guard callActive else { return }
        currentLocaleId = localeId

        // Ensure AI playback is stopped cleanly before listening
        interruptPlayback(notify: false)
        stopListeningInternal(emitFinalIfAny: false)
        configureCallAudioSession()

        let preferred = SFSpeechRecognizer(locale: Locale(identifier: localeId))
        let recognizer = preferred ?? SFSpeechRecognizer(locale: Locale(identifier: "zh-CN")) ?? SFSpeechRecognizer()
        guard let recognizer = recognizer, recognizer.isAvailable else {
            emit(["type": "error", "message": "当前系统语音识别暂不可用，请检查网络或稍后再试"])
            return
        }
        speechRecognizer = recognizer

        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        if #available(iOS 16.0, *) {
            request.addsPunctuation = true
        }
        recognitionRequest = request
        lastTranscript = ""
        isListening = true

        let inputNode = audioEngine.inputNode
        inputNode.removeTap(onBus: 0)
        let format = inputNode.outputFormat(forBus: 0)
        guard format.sampleRate > 0 && format.channelCount > 0 else {
            isListening = false
            emit(["type": "error", "message": "麦克风音频格式初始化失败，请重新点击连麦"])
            return
        }

        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
            guard let self = self else { return }
            self.recognitionRequest?.append(buffer)

            // Throttle mic RMS amplitude updates to ~11Hz for smooth orb visualizer
            let now = CACurrentMediaTime()
            if now - self.lastMicMeterTs >= 0.09 {
                self.lastMicMeterTs = now
                let level = self.computeRMS(buffer: buffer)
                DispatchQueue.main.async {
                    if self.isListening {
                        self.emit(["type": "level", "value": level])
                    }
                }
            }
        }

        audioEngine.prepare()
        do {
            try audioEngine.start()
        } catch {
            isListening = false
            emit(["type": "error", "message": "启动麦克风失败：\(error.localizedDescription)"])
            return
        }

        emit(["type": "listening"])

        recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self = self, self.isListening else { return }
                if let result = result {
                    let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
                    if !text.isEmpty {
                        self.lastTranscript = text
                        self.emit(["type": "partial", "text": text])
                        self.resetSilenceTimer()
                    }
                    if result.isFinal {
                        self.finalizeCurrentUtterance()
                        return
                    }
                }
                if error != nil && self.isListening {
                    if !self.lastTranscript.isEmpty {
                        self.finalizeCurrentUtterance()
                    } else {
                        self.stopListeningInternal(emitFinalIfAny: false)
                        self.emit(["type": "idle"])
                    }
                }
            }
        }
    }

    private func resetSilenceTimer() {
        silenceTimer?.invalidate()
        silenceTimer = Timer.scheduledTimer(withTimeInterval: 1.05, repeats: false) { [weak self] _ in
            self?.finalizeCurrentUtterance()
        }
    }

    private func finalizeCurrentUtterance() {
        guard isListening else { return }
        let finalText = lastTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
        stopListeningInternal(emitFinalIfAny: false)
        if !finalText.isEmpty {
            emit(["type": "final", "text": finalText])
        } else {
            emit(["type": "idle"])
        }
    }

    private func stopListeningInternal(emitFinalIfAny: Bool) {
        let captured = lastTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
        silenceTimer?.invalidate()
        silenceTimer = nil
        isListening = false

        if audioEngine.isRunning {
            audioEngine.stop()
        }
        audioEngine.inputNode.removeTap(onBus: 0)
        recognitionRequest?.endAudio()
        recognitionRequest = nil
        recognitionTask?.cancel()
        recognitionTask = nil
        lastTranscript = ""

        if emitFinalIfAny && !captured.isEmpty {
            emit(["type": "final", "text": captured])
        }
    }

    private func computeRMS(buffer: AVAudioPCMBuffer) -> Double {
        guard let channelData = buffer.floatChannelData?[0] else { return 0.0 }
        let count = Int(buffer.frameLength)
        guard count > 0 else { return 0.0 }
        var sum: Float = 0.0
        for i in 0..<count {
            let s = channelData[i]
            sum += s * s
        }
        let rms = sqrt(sum / Float(count))
        let normalized = min(1.0, max(0.0, Double(rms * 6.5)))
        return (normalized * 100).rounded() / 100
    }

    // MARK: - Neural MP3 & Fast Local Speech Playback

    private func speakUrl(urlString: String, token: String, fallbackText: String, fallbackLang: String, fallbackRate: Double) {
        guard callActive else { return }
        stopListeningInternal(emitFinalIfAny: false)
        interruptPlayback(notify: false)
        configureCallAudioSession()

        currentSpeakToken = token
        isSpeaking = true

        guard let url = URL(string: urlString) else {
            if !fallbackText.isEmpty {
                speakLocal(text: fallbackText, token: token, lang: fallbackLang, rate: fallbackRate)
            } else {
                finishSpeaking(token: token)
            }
            return
        }

        let task = URLSession.shared.dataTask(with: url) { [weak self] data, response, error in
            DispatchQueue.main.async {
                guard let self = self, self.callActive, self.currentSpeakToken == token else { return }
                let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                if error == nil, status == 200, let audioData = data, !audioData.isEmpty {
                    do {
                        let player = try AVAudioPlayer(data: audioData)
                        player.delegate = self
                        player.isMeteringEnabled = true
                        player.volume = 1.0
                        player.prepareToPlay()
                        self.audioPlayer = player
                        self.emit(["type": "speakStart", "token": token])
                        player.play()
                        self.startSpeakMetering()
                        return
                    } catch {
                        // Fall through to local voice fallback
                    }
                }
                if !fallbackText.isEmpty {
                    self.speakLocal(text: fallbackText, token: token, lang: fallbackLang, rate: fallbackRate)
                } else {
                    self.finishSpeaking(token: token)
                }
            }
        }
        activeDownloadTask = task
        task.resume()
    }

    private func speakLocal(text: String, token: String, lang: String, rate: Double) {
        guard callActive else { return }
        stopListeningInternal(emitFinalIfAny: false)
        interruptPlayback(notify: false)
        configureCallAudioSession()

        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else {
            finishSpeaking(token: token)
            return
        }

        currentSpeakToken = token
        isSpeaking = true

        let utterance = AVSpeechUtterance(string: clean)
        // Prefer enhanced / premium iOS voice matching requested language
        let prefix2 = String(lang.lowercased().prefix(2))
        let matchingVoices = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.language.lowercased().hasPrefix(prefix2)
        }
        if let best = matchingVoices.sorted(by: { $0.quality.rawValue > $1.quality.rawValue }).first {
            utterance.voice = best
        } else {
            utterance.voice = AVSpeechSynthesisVoice(language: lang)
        }
        utterance.rate = Float(min(0.65, max(0.38, rate)))
        utterance.pitchMultiplier = 1.03
        utterance.volume = 1.0

        emit(["type": "speakStart", "token": token])
        synthesizer.speak(utterance)
    }

    private func startSpeakMetering() {
        speakMeterTimer?.invalidate()
        speakMeterTimer = Timer.scheduledTimer(withTimeInterval: 0.085, repeats: true) { [weak self] _ in
            guard let self = self, let player = self.audioPlayer, player.isPlaying else { return }
            player.updateMeters()
            let db = player.averagePower(forChannel: 0) // -160 .. 0 dB
            let norm = min(1.0, max(0.0, Double((db + 50.0) / 45.0)))
            self.emit(["type": "aiLevel", "value": (norm * 100).rounded() / 100])
        }
    }

    private func finishSpeaking(token: String) {
        speakMeterTimer?.invalidate()
        speakMeterTimer = nil
        audioPlayer = nil
        isSpeaking = false
        emit(["type": "speakEnd", "token": token])
    }

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.finishSpeaking(token: self.currentSpeakToken)
        }
    }

    func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.finishSpeaking(token: self.currentSpeakToken)
        }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.finishSpeaking(token: self.currentSpeakToken)
        }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.isSpeaking = false
        }
    }

    private func interruptPlayback(notify: Bool) {
        activeDownloadTask?.cancel()
        activeDownloadTask = nil
        speakMeterTimer?.invalidate()
        speakMeterTimer = nil
        if let player = audioPlayer, player.isPlaying {
            player.stop()
        }
        audioPlayer = nil
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }
        let wasSpeaking = isSpeaking
        isSpeaking = false
        currentSpeakToken = ""
        if notify && wasSpeaking {
            emit(["type": "interrupted"])
        }
    }

    private func endCall() {
        callActive = false
        stopListeningInternal(emitFinalIfAny: false)
        interruptPlayback(notify: false)
        restorePlaybackAudioSession()
        emit(["type": "ended"])
    }

    // MARK: - JS Event Bridge

    private func emit(_ payload: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('nativeVoiceEvent', { detail: \(json) }))")
    }
}
