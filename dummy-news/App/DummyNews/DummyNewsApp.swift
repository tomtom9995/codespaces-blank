import SwiftUI
import DummyNewsCore

@main
struct DummyNewsApp: App {
    @State private var model = AppModel(store: ArticleStore.load())
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .task { await model.startIfNeeded() }
        }
        .onChange(of: scenePhase) { _, phase in
            // Send buffered SDK signals before the app may be suspended.
            if phase == .background {
                let personalization = model.personalization
                Task { await personalization.flush() }
            }
        }
    }
}
