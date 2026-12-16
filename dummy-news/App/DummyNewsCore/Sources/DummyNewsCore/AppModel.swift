import Foundation
import Observation
import PersonalizationSDK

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
    public let personalization: PersonalizationBridge
    public let homeFeed: HomeFeed
    /// Debug menu option: mark personalized ("P") and fallback slots on the home page.
    public var showDebugBadges = false
    @ObservationIgnored private var started = false

    public init(store: ArticleStore, storage: KeyValueStore = UserDefaultsStore(), app: AppInfo = .from(bundle: .main),
                trackingDestinations: [TrackingDestination]? = nil,
                personalizationClient: PersonalizationClient = SDKPersonalizationClient()) {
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
        personalization = PersonalizationBridge(
            client: personalizationClient, config: PersonalizationBridge.config(clientId: Self.clientId),
            consent: consent, account: account, tracking: tracking
        )
        homeFeed = HomeFeed(store: store, editorial: editorialHome, client: personalizationClient)
        // Consent or identity changes change what the home page may show.
        consent.addObserver { [weak self] _ in self?.reloadHome() }
        account.addObserver { [weak self] event in
            if case .subscriptionChanged = event { return }
            self?.reloadHome()
        }
    }

    /// First launch work: prepare the mock backend, then personalize the home page.
    @MainActor
    public func startIfNeeded(prepareMock: Bool = true) async {
        guard !started else { return }
        started = true
        if prepareMock { await PersonalizationBridge.prepareMockBackend(store: store) }
        await homeFeed.load()
    }

    /// Debug: deletes consent, login, subscription, tracking log and all SDK data
    /// (including the mock backend), then restores the mock defaults.
    @MainActor
    public func resetAllLocalData(resetSDK: Bool = true) async {
        consent.reset()
        account.logout()
        trackingLog.clear()
        if resetSDK {
            await PersonalizationSDK.Debug.clearAllData(mockDefaults: PersonalizationBridge.defaultMockSettings)
            await PersonalizationBridge.prepareMockBackend(store: store)
        }
        await homeFeed.load()
    }

    /// Reloads the home slots in the background (after consent/login changes or debug edits).
    public func reloadHome() {
        guard started else { return }
        let feed = homeFeed
        Task { @MainActor in await feed.load() }
    }
}
