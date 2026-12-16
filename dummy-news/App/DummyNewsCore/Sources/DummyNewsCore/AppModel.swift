import Foundation
import Observation

/// Root state object of the app, injected into the SwiftUI environment.
@Observable
public final class AppModel {
    public static let clientId = "dummy-news-ios"

    public let store: ArticleStore
    public let editorialHome: EditorialHome
    public let consent: ConsentManager
    public let account: AccountManager
    public let dataLayer: DataLayer
    public let trackingLog: TrackingLog
    public let tracking: TrackingService
    /// Paywall variant used for Plus articles (switchable in the debug menu later).
    public var paywallType: PaywallType = .hard
    /// When `article_read` fires.
    public var readDefinition: ReadDefinition = .standard

    public init(store: ArticleStore, storage: KeyValueStore = UserDefaultsStore(), app: AppInfo = .from(bundle: .main),
                trackingDestinations: [TrackingDestination]? = nil) {
        self.store = store
        self.editorialHome = EditorialHome(store: store)
        self.consent = ConsentManager(store: storage)
        self.account = AccountManager(store: storage)
        // The data layer registers its observers first, so tracking always sees fresh data.
        self.dataLayer = DataLayer(consent: consent, account: account, app: app)
        let log = TrackingLog()
        self.trackingLog = log
        self.tracking = TrackingService(
            dataLayer: dataLayer,
            destinations: trackingDestinations ?? [
                ConsoleDestination(),
                DryRunDestination(log: log),
                MockHTTPDestination(clientId: Self.clientId),
            ],
            log: log
        )
        tracking.bind(account: account)
    }
}
