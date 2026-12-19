import Foundation
import AVFoundation
import QuartzCore
import Speech
import WebKit

/// Native iOS Full-Duplex Voice & Video Call Audio Engine (Build 15):
/// - Apple VPIO Hardware Acoustic Echo Cancellation (`setVoiceProcessingEnabled(true)` + `.voiceChat`)
/// - Full AirPods / Bluetooth HFP + A2DP + Speaker routing + automatic interruption & route-change recovery
/// - Plays Neural HD MP3 audio through `AVAudioPlayerNode` on the SAME `AVAudioEngine` so hardware AEC cancels AI's own speaker output
/// - Parallel TTS clause pre-fetching (`prefetchUrl`) -> ~0ms gap between consecutive AI sentences
/// - Separate `pauseListening` vs explicit `stopListening`/`setMuted` so auto barge-in stays active on EVERY turn!
final class NativeVoiceCallManager: NSObject, AVSpeechSynthesizerDelegate {
    static let shared = NativeVoiceCallManager()

    private weak var webView: WKWebView?
    private let audioEngine = AVAudioEngine()
    private let playerNode = AVAudioPlayerNode()
    private let ttsPlaybackFormat = AVAudioFormat(standardFormatWithSampleRate: 24000, channels: 1)!
    private var engineConfigured = false
    private var playerAttached = false

    private var speechRecognizer: SFSpeechRecognizer?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?

    private let synthesizer = AVSpeechSynthesizer()
    private var activeDownloadTask: URLSessionDataTask?
    private var activeTempAudioURL: URL?

    // Parallel TTS prefetch cache (decoded 24kHz mono PCM buffers ready for instant 0ms playback)
    private let prefetchLock = NSLock()
    private var prefetchedBuffers: [String: AVAudioPCMBuffer] = [:]
    private var prefetchOrder: [String] = []
    private var prefetchTasks: [String: URLSessionDataTask] = [:]

    private var silenceTimer: Timer?
    private var speakPulseTimer: Timer?
    private var lastTranscript: String = ""
    private var currentSpokenText: String = ""
    private var currentLocaleId: String = "zh-CN"
    private var isListening: Bool = false
    private var isMuted: Bool = false
    private var isSpeaking: Bool = false
    private(set) var isCallActive: Bool = false
    private var currentSpeakToken: String = ""
    private var lastMicMeterTs: TimeInterval = 0
    private var speakStartedAt: TimeInterval = 0

    override init() {
        super.init()
        synthesizer.delegate = self
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAudioInterruption(_:)),
            name: AVAudioSession.interruptionNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAudioRouteChange(_:)),
            name: AVAudioSession.routeChangeNotification,
            object: nil
        )
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    func resumeAfterForeground() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.isCallActive else { return }
            self.configureCallAudioSession()
            self.ensureAudioEngineRunning()
            if !self.isMuted && !self.isListening {
                self.startRecognitionSession(localeId: self.currentLocaleId)
            }
        }
    }

    @objc private func handleAudioInterruption(_ notification: Notification) {
        guard isCallActive,
              let info = notification.userInfo,
              let typeVal = info[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: typeVal) else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.isCallActive else { return }
            if type == .ended {
                self.configureCallAudioSession()
                self.ensureAudioEngineRunning()
                if !self.isMuted && !self.isListening {
                    self.startRecognitionSession(localeId: self.currentLocaleId)
                }
            }
        }
    }

    @objc private func handleAudioRouteChange(_ notification: Notification) {
        guard isCallActive,
              let info = notification.userInfo,
              let reasonVal = info[AVAudioSessionRouteChangeReasonKey] as? UInt,
              let reason = AVAudioSession.RouteChangeReason(rawValue: reasonVal) else { return }
        guard reason == .newDeviceAvailable || reason == .oldDeviceUnavailable else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.isCallActive else { return }
            self.configureCallAudioSession()
            if self.audioEngine.isRunning {
                self.audioEngine.stop()
            }
            self.audioEngine.inputNode.removeTap(onBus: 0)
            self.engineConfigured = false
            self.ensureAudioEngineRunning()
            if !self.isMuted {
                self.startRecognitionSession(localeId: self.currentLocaleId)
            }
        }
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
            case "setLocale":
                if let locale = dict["locale"] as? String, !locale.isEmpty {
                    let changed = locale != self.currentLocaleId
                    self.currentLocaleId = locale
                    if changed && self.isCallActive && self.isListening && !self.isMuted {
                        self.startRecognitionSession(localeId: locale)
                    }
                }
            case "startListening":
                let locale = (dict["locale"] as? String) ?? self.currentLocaleId
                self.isMuted = false
                self.startRecognitionSession(localeId: locale)
            case "pauseListening":
                // Temporarily pause recognition during AI thinking or settings modal WITHOUT marking user muted!
                self.stopRecognitionOnly(emitFinalIfAny: false)
            case "stopListening":
                // Explicit user mute
                self.isMuted = true
                self.stopRecognitionOnly(emitFinalIfAny: false)
            case "commitListening":
                self.stopRecognitionOnly(emitFinalIfAny: true)
            case "prefetchUrl":
                let url = (dict["url"] as? String) ?? ""
                if !url.isEmpty {
                    self.prefetchTts(urlString: url)
                }
            case "speakUrl":
                let url = (dict["url"] as? String) ?? ""
                let token = (dict["token"] as? String) ?? ""
                let fallbackText = (dict["fallbackText"] as? String) ?? ""
                let fallbackLang = (dict["fallbackLang"] as? String) ?? "zh-CN"
                let fallbackRate = (dict["fallbackRate"] as? Double) ?? 0.52
                let allowBargeIn = (dict["allowBargeIn"] as? Bool) ?? true
                self.speakUrl(
                    urlString: url,
                    token: token,
                    fallbackText: fallbackText,
                    fallbackLang: fallbackLang,
                    fallbackRate: fallbackRate,
                    allowBargeIn: allowBargeIn
                )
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

    // MARK: - Permissions & Full-Duplex VPIO Audio Engine

    private func startCall(localeId: String) {
        currentLocaleId = localeId
        isCallActive = true
        isMuted = false

        SFSpeechRecognizer.requestAuthorization { [weak self] speechStatus in
            AVAudioSession.sharedInstance().requestRecordPermission { micGranted in
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    guard self.isCallActive else { return }
                    guard micGranted else {
                        self.emit(["type": "error", "message": "未开启麦克风权限，请在 iPhone「设置 → 贝和团」开启麦克风后重试"])
                        return
                    }
                    guard speechStatus == .authorized else {
                        self.emit(["type": "error", "message": "未开启语音识别权限，请在 iPhone「设置 → 贝和团 → 语音识别」开启后即可免手动通话"])
                        return
                    }
                    self.configureCallAudioSession()
                    self.ensureAudioEngineRunning()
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
            try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, options: [.defaultToSpeaker, .allowBluetooth])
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

    private func ensureAudioEngineRunning() {
        if audioEngine.isRunning && engineConfigured {
            return
        }

        if !playerAttached {
            audioEngine.attach(playerNode)
            playerAttached = true
        }

        let inputNode = audioEngine.inputNode
        if !inputNode.isVoiceProcessingEnabled {
            do {
                try inputNode.setVoiceProcessingEnabled(true)
            } catch {
                // Continue with system .voiceChat AEC if VPIO fails on an unusual route
            }
        }

        audioEngine.connect(playerNode, to: audioEngine.mainMixerNode, format: ttsPlaybackFormat)

        inputNode.removeTap(onBus: 0)
        let format = inputNode.outputFormat(forBus: 0)
        if format.sampleRate > 0 && format.channelCount > 0 {
            inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                guard let self = self else { return }
                if self.isListening && !self.isMuted {
                    self.recognitionRequest?.append(buffer)
                }

                let now = CACurrentMediaTime()
                if now - self.lastMicMeterTs >= 0.085 {
                    self.lastMicMeterTs = now
                    let level = self.computeRMS(buffer: buffer)
                    DispatchQueue.main.async {
                        if self.isCallActive && !self.isMuted {
                            self.emit(["type": "level", "value": level])
                        }
                    }
                }
            }
        }

        audioEngine.prepare()
        do {
            try audioEngine.start()
            engineConfigured = true
        } catch {
            engineConfigured = false
            emit(["type": "error", "message": "启动通话音频引擎失败：\(error.localizedDescription)"])
        }
    }

    // MARK: - Full-Duplex Streaming Speech Recognition (Alive even while AI speaks!)

    private func startRecognitionSession(localeId: String) {
        guard isCallActive, !isMuted else { return }
        currentLocaleId = localeId

        stopRecognitionOnly(emitFinalIfAny: false)
        configureCallAudioSession()
        ensureAudioEngineRunning()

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

        if !isSpeaking {
            emit(["type": "listening"])
        }

        recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self = self, self.isListening, self.isCallActive else { return }
                if let result = result {
                    let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
                    if !text.isEmpty {
                        // If AI is currently speaking, check whether this is REAL user barge-in vs speaker echo!
                        if self.isSpeaking {
                            if self.isLikelyEchoOfAi(text) {
                                return
                            }
                            // Real human speech detected while AI is talking -> INSTANT AUTO BARGE-IN!
                            self.interruptPlayback(notify: false)
                            self.emit(["type": "autoInterrupt", "text": text])
                        }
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
                    if !self.lastTranscript.isEmpty && !self.isSpeaking {
                        self.finalizeCurrentUtterance()
                    } else {
                        self.stopRecognitionOnly(emitFinalIfAny: false)
                        if !self.isSpeaking && !self.isMuted {
                            self.emit(["type": "idle"])
                        }
                    }
                }
            }
        }
    }

    /// Filter out residual speaker echo if any leaks through AEC while AI is speaking.
    private func isLikelyEchoOfAi(_ heard: String) -> Bool {
        if CACurrentMediaTime() - speakStartedAt < 0.35 {
            return true
        }
        let cleanHeard = heard.replacingOccurrences(of: "[\\s，。！？,.!?~～]", with: "", options: .regularExpression)
        if cleanHeard.isEmpty { return true }

        let explicitStopWords = ["停", "等", "别", "不", "喂", "嗨", "哈", "闭"]
        if cleanHeard.count == 1 {
            return !explicitStopWords.contains(cleanHeard)
        }

        let cleanSpoken = currentSpokenText.replacingOccurrences(of: "[\\s，。！？,.!?~～]", with: "", options: .regularExpression)
        if !cleanSpoken.isEmpty && cleanSpoken.contains(cleanHeard) {
            return true
        }
        return false
    }

    private func resetSilenceTimer() {
        silenceTimer?.invalidate()
        silenceTimer = Timer.scheduledTimer(withTimeInterval: 0.9, repeats: false) { [weak self] _ in
            self?.finalizeCurrentUtterance()
        }
    }

    private func finalizeCurrentUtterance() {
        guard isListening else { return }
        let finalText = lastTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
        stopRecognitionOnly(emitFinalIfAny: false)
        if !finalText.isEmpty {
            emit(["type": "final", "text": finalText])
        } else if !isSpeaking {
            emit(["type": "idle"])
        }
    }

    private func stopRecognitionOnly(emitFinalIfAny: Bool) {
        let captured = lastTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
        silenceTimer?.invalidate()
        silenceTimer = nil
        isListening = false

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

    // MARK: - Parallel TTS Prefetch + Neural MP3 Playback via AVAudioPlayerNode

    private func prefetchTts(urlString: String) {
        guard isCallActive, let url = URL(string: urlString) else { return }
        prefetchLock.lock()
        let alreadyReady = prefetchedBuffers[urlString] != nil || prefetchTasks[urlString] != nil
        prefetchLock.unlock()
        if alreadyReady { return }

        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8.5)
        req.httpMethod = "GET"
        let task = URLSession.shared.dataTask(with: req) { [weak self] data, response, error in
            guard let self = self else { return }
            self.prefetchLock.lock()
            self.prefetchTasks.removeValue(forKey: urlString)
            self.prefetchLock.unlock()

            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard error == nil, status == 200, let audioData = data, !audioData.isEmpty else { return }

            let tempURL = FileManager.default.temporaryDirectory
                .appendingPathComponent("bht-pre-\(UUID().uuidString).mp3")
            do {
                try audioData.write(to: tempURL, options: .atomic)
                let pcmBuffer = try self.decodeAudioToCanonicalBuffer(from: tempURL)
                try? FileManager.default.removeItem(at: tempURL)

                self.prefetchLock.lock()
                if self.isCallActive {
                    self.prefetchedBuffers[urlString] = pcmBuffer
                    self.prefetchOrder.append(urlString)
                    while self.prefetchOrder.count > 8 {
                        let oldest = self.prefetchOrder.removeFirst()
                        self.prefetchedBuffers.removeValue(forKey: oldest)
                    }
                }
                self.prefetchLock.unlock()
            } catch {
                try? FileManager.default.removeItem(at: tempURL)
            }
        }
        prefetchLock.lock()
        prefetchTasks[urlString] = task
        prefetchLock.unlock()
        task.resume()
    }

    private func takePrefetchedBuffer(for urlString: String) -> AVAudioPCMBuffer? {
        prefetchLock.lock()
        let buf = prefetchedBuffers.removeValue(forKey: urlString)
        if let idx = prefetchOrder.firstIndex(of: urlString) {
            prefetchOrder.remove(at: idx)
        }
        prefetchLock.unlock()
        return buf
    }

    private func clearPrefetchCache() {
        prefetchLock.lock()
        let tasks = Array(prefetchTasks.values)
        prefetchTasks.removeAll()
        prefetchedBuffers.removeAll()
        prefetchOrder.removeAll()
        prefetchLock.unlock()
        tasks.forEach { $0.cancel() }
    }

    private func decodeAudioToCanonicalBuffer(from fileURL: URL) throws -> AVAudioPCMBuffer {
        let audioFile = try AVAudioFile(forReading: fileURL)
        let srcFormat = audioFile.processingFormat
        let estFrames = AVAudioFrameCount(max(4096, audioFile.length + 8192))
        guard let sourceBuffer = AVAudioPCMBuffer(pcmFormat: srcFormat, frameCapacity: estFrames) else {
            throw NSError(domain: "NativeVoiceCall", code: -10, userInfo: [NSLocalizedDescriptionKey: "Failed to allocate PCM buffer"])
        }
        try audioFile.read(into: sourceBuffer)
        guard sourceBuffer.frameLength > 0 else {
            throw NSError(domain: "NativeVoiceCall", code: -11, userInfo: [NSLocalizedDescriptionKey: "Decoded audio is empty"])
        }

        if srcFormat.sampleRate == ttsPlaybackFormat.sampleRate,
           srcFormat.channelCount == ttsPlaybackFormat.channelCount,
           srcFormat.commonFormat == ttsPlaybackFormat.commonFormat,
           srcFormat.isInterleaved == ttsPlaybackFormat.isInterleaved {
            return sourceBuffer
        }

        guard let converter = AVAudioConverter(from: srcFormat, to: ttsPlaybackFormat) else {
            throw NSError(domain: "NativeVoiceCall", code: -12, userInfo: [NSLocalizedDescriptionKey: "Failed to initialize AVAudioConverter"])
        }
        let ratio = ttsPlaybackFormat.sampleRate / max(1.0, srcFormat.sampleRate)
        let outCapacity = AVAudioFrameCount(ceil(Double(sourceBuffer.frameLength) * ratio)) + 1024
        guard let outBuffer = AVAudioPCMBuffer(pcmFormat: ttsPlaybackFormat, frameCapacity: outCapacity) else {
            throw NSError(domain: "NativeVoiceCall", code: -13, userInfo: [NSLocalizedDescriptionKey: "Failed to allocate converted PCM buffer"])
        }

        var consumed = false
        var convError: NSError?
        let convStatus = converter.convert(to: outBuffer, error: &convError) { _, outStatus in
            if consumed {
                outStatus.pointee = .endOfStream
                return nil
            }
            consumed = true
            outStatus.pointee = .haveData
            return sourceBuffer
        }
        if convStatus == .error, let convError = convError {
            throw convError
        }
        if let convError = convError {
            throw convError
        }
        guard outBuffer.frameLength > 0 else {
            throw NSError(domain: "NativeVoiceCall", code: -14, userInfo: [NSLocalizedDescriptionKey: "Converted audio is empty"])
        }
        return outBuffer
    }

    private func playDecodedBuffer(_ pcmBuffer: AVAudioPCMBuffer, token: String) throws {
        ensureAudioEngineRunning()
        guard audioEngine.isRunning else {
            throw NSError(domain: "NativeVoiceCall", code: -15, userInfo: [NSLocalizedDescriptionKey: "AudioEngine not running"])
        }
        playerNode.stop()
        playerNode.volume = 1.0
        emit(["type": "speakStart", "token": token])
        speakStartedAt = CACurrentMediaTime()
        startSpeakPulse()

        playerNode.scheduleBuffer(pcmBuffer, at: nil, options: [], completionCallbackType: .dataPlayedBack) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, self.currentSpeakToken == token else { return }
                self.finishSpeaking(token: token)
            }
        }
        playerNode.play()
    }

    private func speakUrl(
        urlString: String,
        token: String,
        fallbackText: String,
        fallbackLang: String,
        fallbackRate: Double,
        allowBargeIn: Bool
    ) {
        guard isCallActive else { return }
        interruptPlayback(notify: false, keepPrefetch: true)
        configureCallAudioSession()
        ensureAudioEngineRunning()

        currentSpeakToken = token
        currentSpokenText = fallbackText
        isSpeaking = true
        speakStartedAt = CACurrentMediaTime()

        // Keep recognition alive in full-duplex mode whenever user is NOT explicitly muted & barge-in is enabled!
        if allowBargeIn && !isMuted && (!isListening || lastTranscript.isEmpty) {
            startRecognitionSession(localeId: currentLocaleId)
        }

        // Fast 0ms path if parallel prefetch already decoded this clause!
        if let cachedBuffer = takePrefetchedBuffer(for: urlString) {
            do {
                try playDecodedBuffer(cachedBuffer, token: token)
                return
            } catch {
                // Fall through to fresh fetch
            }
        }

        guard let url = URL(string: urlString) else {
            if !fallbackText.isEmpty {
                speakLocal(text: fallbackText, token: token, lang: fallbackLang, rate: fallbackRate)
            } else {
                finishSpeaking(token: token)
            }
            return
        }

        fetchAndPlayTts(
            url: url,
            token: token,
            fallbackText: fallbackText,
            fallbackLang: fallbackLang,
            fallbackRate: fallbackRate,
            attempt: 1
        )
    }

    private func fetchAndPlayTts(
        url: URL,
        token: String,
        fallbackText: String,
        fallbackLang: String,
        fallbackRate: Double,
        attempt: Int
    ) {
        guard isCallActive, currentSpeakToken == token else { return }

        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 9.0)
        req.httpMethod = "GET"

        let task = URLSession.shared.dataTask(with: req) { [weak self] data, response, error in
            DispatchQueue.main.async {
                guard let self = self, self.isCallActive, self.currentSpeakToken == token else { return }
                let status = (response as? HTTPURLResponse)?.statusCode ?? 0

                if status == 400 || status == 204 {
                    self.finishSpeaking(token: token)
                    return
                }

                if error == nil, status == 200, let audioData = data, !audioData.isEmpty {
                    let tempURL = FileManager.default.temporaryDirectory
                        .appendingPathComponent("bht-tts-\(UUID().uuidString).mp3")
                    do {
                        try audioData.write(to: tempURL, options: .atomic)
                        let pcmBuffer = try self.decodeAudioToCanonicalBuffer(from: tempURL)
                        try? FileManager.default.removeItem(at: tempURL)
                        self.cleanupTempAudio()
                        try self.playDecodedBuffer(pcmBuffer, token: token)
                        return
                    } catch {
                        try? FileManager.default.removeItem(at: tempURL)
                    }
                }

                // Retry up to 2 times quickly before ever falling back to local Apple voice (prevents mid-call voice shifts!)
                if attempt < 3 {
                    let delay = attempt == 1 ? 0.25 : 0.5
                    DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                        self?.fetchAndPlayTts(
                            url: url,
                            token: token,
                            fallbackText: fallbackText,
                            fallbackLang: fallbackLang,
                            fallbackRate: fallbackRate,
                            attempt: attempt + 1
                        )
                    }
                    return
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
        guard isCallActive else { return }
        interruptPlayback(notify: false, keepPrefetch: true)
        configureCallAudioSession()

        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else {
            finishSpeaking(token: token)
            return
        }

        currentSpeakToken = token
        currentSpokenText = clean
        isSpeaking = true
        speakStartedAt = CACurrentMediaTime()

        if !isMuted && (!isListening || lastTranscript.isEmpty) {
            startRecognitionSession(localeId: currentLocaleId)
        }

        let utterance = AVSpeechUtterance(string: clean)
        let targetLang = lang.lowercased()
        let allVoices = AVSpeechSynthesisVoice.speechVoices()
        let exactMatches = allVoices.filter { $0.language.lowercased() == targetLang }
        let candidates = !exactMatches.isEmpty
            ? exactMatches
            : allVoices.filter { $0.language.lowercased().hasPrefix(String(targetLang.prefix(2))) }

        let sorted = candidates.sorted { a, b in
            if a.quality.rawValue != b.quality.rawValue {
                return a.quality.rawValue > b.quality.rawValue
            }
            return a.identifier < b.identifier
        }
        if let best = sorted.first {
            utterance.voice = best
        } else {
            utterance.voice = AVSpeechSynthesisVoice(language: lang)
        }
        utterance.rate = Float(min(0.65, max(0.38, rate)))
        utterance.pitchMultiplier = 1.03
        utterance.volume = 1.0

        emit(["type": "speakStart", "token": token])
        startSpeakPulse()
        synthesizer.speak(utterance)
    }

    private func startSpeakPulse() {
        speakPulseTimer?.invalidate()
        var tick = 0
        speakPulseTimer = Timer.scheduledTimer(withTimeInterval: 0.11, repeats: true) { [weak self] _ in
            guard let self = self, self.isSpeaking else { return }
            tick += 1
            let wave = 0.35 + 0.45 * abs(sin(Double(tick) * 0.72))
            self.emit(["type": "aiLevel", "value": (wave * 100).rounded() / 100])
        }
    }

    private func cleanupTempAudio() {
        if let url = activeTempAudioURL {
            try? FileManager.default.removeItem(at: url)
            activeTempAudioURL = nil
        }
    }

    private func finishSpeaking(token: String) {
        speakPulseTimer?.invalidate()
        speakPulseTimer = nil
        cleanupTempAudio()
        isSpeaking = false
        currentSpokenText = ""
        emit(["type": "speakEnd", "token": token])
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

    private func interruptPlayback(notify: Bool, keepPrefetch: Bool = false) {
        activeDownloadTask?.cancel()
        activeDownloadTask = nil
        if !keepPrefetch {
            clearPrefetchCache()
        }
        speakPulseTimer?.invalidate()
        speakPulseTimer = nil
        if playerNode.isPlaying {
            playerNode.stop()
        }
        cleanupTempAudio()
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }
        let wasSpeaking = isSpeaking
        isSpeaking = false
        currentSpeakToken = ""
        currentSpokenText = ""
        if notify && wasSpeaking {
            emit(["type": "interrupted"])
        }
    }

    private func endCall() {
        isCallActive = false
        stopRecognitionOnly(emitFinalIfAny: false)
        interruptPlayback(notify: false, keepPrefetch: false)
        if audioEngine.isRunning {
            audioEngine.stop()
        }
        audioEngine.inputNode.removeTap(onBus: 0)
        engineConfigured = false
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
