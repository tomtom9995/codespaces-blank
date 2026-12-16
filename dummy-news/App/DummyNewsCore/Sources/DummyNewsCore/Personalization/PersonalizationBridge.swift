import Foundation
import PersonalizationSDK

/// Connects the app to the PersonalizationSDK: configuration, consent, identity,
/// slots and signals. The app never calls the SDK from views directly, except
/// through this bridge and `HomeFeed`.
public final class PersonalizationBridge {
    public let client: PersonalizationClient

    public static func config(clientId: String) -> PersonalizationConfig {
        PersonalizationConfig(apiBaseURL: nil, clientId: clientId, environment: .mock, timeout: 1.5, logLevel: .debug)
    }

    /// Home slots as registered with the SDK.
    public static let slots: [SlotDefinition] = HomeSlot.allCases.map {
        SlotDefinition(id: $0.rawValue, capacity: $0.capacity, plusOnly: $0.plusOnly)
    }

    public init(client: PersonalizationClient, config: PersonalizationConfig, consent: ConsentManager,
                account: AccountManager, tracking: TrackingService) {
        self.client = client
        client.configure(config)
        client.registerSlots(Self.slots)
        client.setConsent(personalization: consent.isGranted(.personalization), analytics: consent.isGranted(.analytics))
        client.setUser(ssoId: account.state.ssoId)

        consent.addObserver { [weak client] state in
            client?.setConsent(personalization: state.personalization, analytics: state.analytics)
        }
        account.addObserver { [weak client] event in
            switch event {
            case .login(let ssoId), .registration(let ssoId): client?.setUser(ssoId: ssoId)
            case .logout: client?.setUser(ssoId: nil)
            case .subscriptionChanged: break
            }
        }
        // The adapter: every analytics event also goes to the SDK.
        tracking.addObserver { [weak client] event in
            if let signal = SignalMapper.signal(for: event) { client?.track(signal) }
        }
    }

    public func recommendationImpression(slotId: String, recommendationId: String, articleIds: [String]) {
        client.track(.recommendationImpression(slotId: slotId, recommendationId: recommendationId, articleIds: articleIds))
    }

    public func recommendationClick(slotId: String, recommendationId: String, articleId: String) {
        client.track(.recommendationClick(slotId: slotId, recommendationId: recommendationId, articleId: articleId))
    }

    public func flush() async { await client.flush() }
}

// MARK: - Mock backend setup

extension PersonalizationBridge {
    /// Remote config the mock backend starts with: all home slots on,
    /// the news ticker by recency, the rest by ressort affinity.
    public static let defaultMockSlots: [MockSlotSettings] = HomeSlot.allCases.map { slot in
        MockSlotSettings(slotId: slot.rawValue, enabled: true, maxItems: slot.capacity,
                         strategy: slot == .nachrichtenzeile ? "recency" : "affinity")
    }

    public static var defaultMockSettings: MockBackendSettings {
        MockBackendSettings(slots: defaultMockSlots)
    }

    /// Hands the article catalog to the mock backend and seeds its slot config on first start.
    public static func prepareMockBackend(store: ArticleStore) async {
        await PersonalizationSDK.Debug.setMockCatalog(store.articles.map {
            MockCatalogItem(articleId: $0.id, ressort: $0.ressort.rawValue, isPlus: $0.isPlus, publishedAt: $0.publishedAt)
        })
        await PersonalizationSDK.Debug.seedMockSlots(defaultMockSlots)
    }
}
