import SwiftUI
import AVFoundation

@main
struct MiaomiaoAIApp: App {
    @Environment(\.scenePhase) private var scenePhase

    init() {
        Self.configureAudioSession()
        NotificationManager.shared.configureDelegate()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .ignoresSafeArea()
        }
        .onChange(of: scenePhase) { newPhase in
            if newPhase == .active {
                if NativeVoiceCallManager.shared.isCallActive {
                    NativeVoiceCallManager.shared.resumeAfterForeground()
                } else {
                    Self.configureAudioSession()
                }
                LocalWebServer.shared.ensureRunning()
            }
        }
    }

    private static func configureAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .moviePlayback, options: [.mixWithOthers])
            try session.setActive(true)
        } catch {
            // Best-effort playback audio configuration
        }
    }
}
