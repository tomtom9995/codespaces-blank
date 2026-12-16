import Foundation

/// Public entry point of the Personalization SDK.
///
/// The SDK is thin: it collects signals, asks the backend which articles to show
/// in which slot and returns article IDs. It never crashes the app: every problem
/// ends in a fallback result. All methods are thread-safe and may be called from
/// any thread; calls take effect in the order they were made.
public enum PersonalizationSDK {
    static let shared = Client()

    /// SDK version (Semantic Versioning), sent as `X-SDK-Version`.
    public static var version: String { SDKInfo.version }

    /// Call once at app start, before any other method.
    public static func configure(_ config: PersonalizationConfig) {
        shared.configure(config)
    }

    /// Hand over the user's consent. Without `personalization` the SDK stores and
    /// sends nothing and `recommendations` returns `.fallback(.consentMissing)`.
    /// Revoking `personalization` deletes buffered signals and the device ID.
    /// Recommendation impressions and clicks additionally need `analytics`.
    public static func setConsent(personalization: Bool, analytics: Bool) {
        shared.setConsent(personalization: personalization, analytics: analytics)
    }

    /// SSO ID after login/registration, `nil` after logout.
    public static func setUser(ssoId: String?) {
        shared.setUser(ssoId: ssoId)
    }

    /// Slots (surfaces) the app offers, at most 10. Whether a slot is personalized
    /// is decided by the remote config.
    public static func registerSlots(_ slots: [SlotDefinition]) {
        shared.registerSlots(slots)
    }

    /// Report a signal. Place the call next to the existing analytics call.
    /// Signals are buffered and sent in batches.
    public static func track(_ signal: Signal) {
        shared.track(signal)
    }

    /// Recommendations for the given slots. Always returns within
    /// `PersonalizationConfig.timeout` (plus a few milliseconds).
    public static func recommendations(for slotIds: [String], context: RecommendationContext) async -> RecommendationResult {
        await shared.recommendations(for: slotIds, context: context)
    }

    /// Send buffered signals now, e.g. when the app moves to the background.
    public static func flush() async {
        await shared.flush()
    }
}
