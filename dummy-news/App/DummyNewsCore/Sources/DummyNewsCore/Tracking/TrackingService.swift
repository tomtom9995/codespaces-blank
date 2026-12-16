import Foundation

/// Analytics tracking. Reads all context from the data layer, sends only with
/// `analytics` consent, fans events out to the destinations.
public final class TrackingService {
    public static let droppedNoConsent = "consent_missing"

    public let log: TrackingLog
    private let dataLayer: DataLayer
    private var destinations: [TrackingDestination]
    private let now: () -> Date
    private var observers: [(TrackingEvent) -> Void] = []

    public init(dataLayer: DataLayer, destinations: [TrackingDestination], log: TrackingLog,
                now: @escaping () -> Date = Date.init) {
        self.dataLayer = dataLayer
        self.destinations = destinations
        self.log = log
        self.now = now
    }

    /// Wires automatic events: page_view on every page change, login/registration/logout.
    public func bind(account: AccountManager) {
        dataLayer.addPageObserver { [weak self] _ in self?.track(.pageView) }
        account.addObserver { [weak self] event in
            switch event {
            case .login(let ssoId): self?.track(.login, ["ssoId": .string(ssoId)])
            case .registration(let ssoId): self?.track(.registration, ["ssoId": .string(ssoId)])
            case .logout: self?.track(.logout)
            case .subscriptionChanged: break
            }
        }
    }

    public var hasConsent: Bool { dataLayer.snapshot.consent[ConsentPurpose.analytics.rawValue] == true }

    /// Called for every tracked event *before* the analytics consent check.
    /// Used by the personalization adapter, which applies its own consent
    /// (`personalization`) inside the SDK.
    public func addObserver(_ observer: @escaping (TrackingEvent) -> Void) {
        observers.append(observer)
    }

    @discardableResult
    public func track(_ name: TrackingEventName, _ parameters: [String: JSONValue] = [:]) -> TrackingEvent {
        let event = TrackingEvent(name: name, timestamp: now(), parameters: parameters, dataLayer: dataLayer.snapshot)
        observers.forEach { $0(event) }
        guard hasConsent else {
            log.append(event, outcome: .dropped(reason: Self.droppedNoConsent))
            return event
        }
        destinations.forEach { $0.send(event) }
        return event
    }

    // MARK: Convenience

    public func articleOpen(_ article: Article, source: String?) {
        track(.articleOpen, [
            "articleId": .string(article.id),
            "ressort": .string(article.ressort.rawValue),
            "isPlus": .bool(article.isPlus),
            "source": .optional(source),
        ])
    }

    public func paywallView(articleId: String, type: PaywallType) {
        track(.paywallView, ["articleId": .string(articleId), "paywallType": .string(type.rawValue)])
    }

    public func articleRead(_ article: Article, readPercentage: Int, dwellTimeSeconds: Int) {
        track(.articleRead, [
            "articleId": .string(article.id),
            "ressort": .string(article.ressort.rawValue),
            "isPlus": .bool(article.isPlus),
            "readPercentage": .int(readPercentage),
            "dwellTimeSeconds": .int(dwellTimeSeconds),
        ])
    }
}
