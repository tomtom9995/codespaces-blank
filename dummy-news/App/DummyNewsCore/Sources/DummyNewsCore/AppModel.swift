import Foundation
import Observation

/// Root state object of the app, injected into the SwiftUI environment.
@Observable
public final class AppModel {
    public let store: ArticleStore
    public let editorialHome: EditorialHome

    public init(store: ArticleStore) {
        self.store = store
        self.editorialHome = EditorialHome(store: store)
    }
}
