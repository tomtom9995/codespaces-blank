import SwiftUI
import DummyNewsCore

@main
struct DummyNewsApp: App {
    @State private var model = AppModel(store: ArticleStore.load())

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
        }
    }
}
