import Foundation

/// A surface of the app that can be personalized. Registered by the app;
/// whether it is actually personalized is decided by the remote config.
public struct SlotDefinition: Codable, Hashable, Sendable {
    public let id: String
    /// Number of articles the surface shows.
    public let capacity: Int
    /// Surface shows only premium (Plus) articles.
    public let plusOnly: Bool

    public init(id: String, capacity: Int, plusOnly: Bool) {
        self.id = id
        self.capacity = max(0, capacity)
        self.plusOnly = plusOnly
    }
}

/// Where recommendations are requested.
public enum RecommendationContext: Hashable, Sendable {
    case home
    case ressort(String)
    case article(String)

    var pageType: String {
        switch self {
        case .home: "home"
        case .ressort: "ressort"
        case .article: "article"
        }
    }
}

/// Why a slot is not personalized. The app shows its editorial default then.
public enum FallbackReason: String, Codable, Sendable, CaseIterable {
    /// Slot not registered, not in the remote config, or switched off there.
    case disabled
    /// No `personalization` consent.
    case consentMissing
    /// No answer within `PersonalizationConfig.timeout`.
    case timeout
    /// Transport error or HTTP status outside 2xx.
    case networkError
    /// SDK older than `minSdkVersion` of the remote config.
    case sdkVersionUnsupported
    /// Backend returned no usable article IDs for the slot.
    case emptyResponse
    /// `configure` was not called.
    case notConfigured
}

/// Outcome for one slot.
public enum SlotResult: Equatable, Sendable {
    case personalized(articleIds: [String], recommendationId: String)
    case fallback(reason: FallbackReason)

    public var isPersonalized: Bool {
        if case .personalized = self { return true }
        return false
    }
}

/// Outcome of one `recommendations` call, per requested slot.
public struct RecommendationResult: Equatable, Sendable {
    public let slots: [String: SlotResult]

    public init(slots: [String: SlotResult]) {
        self.slots = slots
    }

    /// Result for a slot; `.fallback(.disabled)` for slots that were not requested.
    public subscript(slotId: String) -> SlotResult {
        slots[slotId] ?? .fallback(reason: .disabled)
    }

    static func allFallback(_ slotIds: [String], _ reason: FallbackReason) -> RecommendationResult {
        RecommendationResult(slots: Dictionary(slotIds.map { ($0, .fallback(reason: reason)) }, uniquingKeysWith: { a, _ in a }))
    }
}

/// Signals the app reports to the SDK. Call `track` next to the existing analytics call.
public enum Signal: Equatable, Sendable {
    case articleOpened(articleId: String, ressort: String, source: String?)
    case articleRead(articleId: String, readPercentage: Int, dwellTimeSeconds: Int)
    case pageView(pageType: String, ressort: String?)
    case login(ssoId: String)
    case registration(ssoId: String)
    case logout
    case paywallView(articleId: String)
    /// A personalized slot was shown with these articles.
    case recommendationImpression(slotId: String, recommendationId: String, articleIds: [String])
    /// A personalized article was tapped.
    case recommendationClick(slotId: String, recommendationId: String, articleId: String)

    /// Wire name of the signal.
    public var type: String {
        switch self {
        case .articleOpened: "article_opened"
        case .articleRead: "article_read"
        case .pageView: "page_view"
        case .login: "login"
        case .registration: "registration"
        case .logout: "logout"
        case .paywallView: "paywall_view"
        case .recommendationImpression: "recommendation_impression"
        case .recommendationClick: "recommendation_click"
        }
    }

    /// Impressions and clicks measure recommendations and also need `analytics` consent.
    var requiresAnalyticsConsent: Bool {
        switch self {
        case .recommendationImpression, .recommendationClick: true
        default: false
        }
    }
}
