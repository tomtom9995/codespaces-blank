import Foundation
import Observation

/// Root state object of the app, injected into the SwiftUI environment.
@Observable
public final class AppModel {
    public let store: ArticleStore
    public let editorialHome: EditorialHome
    public let consent: ConsentManager
    public let account: AccountManager

    public init(store: ArticleStore, storage: KeyValueStore = UserDefaultsStore()) {
        self.store = store
        self.editorialHome = EditorialHome(store: store)
        self.consent = ConsentManager(store: storage)
        self.account = AccountManager(store: storage)
    }
}
