import SwiftUI

@main
struct MiaomiaoAIApp: App {
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            ContentView()
                .ignoresSafeArea()
        }
        .onChange(of: scenePhase) { newPhase in
            if newPhase == .active {
                LocalWebServer.shared.ensureRunning()
            }
        }
    }
}
