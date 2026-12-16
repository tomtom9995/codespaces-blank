import Foundation
import PersonalizationSDK

/// The SDK calls the app makes. Production forwards to `PersonalizationSDK`;
/// tests use a spy.
public protocol PersonalizationClient: AnyObject {
    func configure(_ config: PersonalizationConfig)
    func setConsent(personalization: Bool, analytics: Bool)
    func setUser(ssoId: String?)
    func registerSlots(_ slots: [SlotDefinition])
    func track(_ signal: Signal)
    func recommendations(for slotIds: [String], context: RecommendationContext) async -> RecommendationResult
    func flush() async
}

/// Forwards to the real SDK.
public final class SDKPersonalizationClient: PersonalizationClient {
    public init() {}

    public func configure(_ config: PersonalizationConfig) { PersonalizationSDK.configure(config) }
    public func setConsent(personalization: Bool, analytics: Bool) {
        PersonalizationSDK.setConsent(personalization: personalization, analytics: analytics)
    }
    public func setUser(ssoId: String?) { PersonalizationSDK.setUser(ssoId: ssoId) }
    public func registerSlots(_ slots: [SlotDefinition]) { PersonalizationSDK.registerSlots(slots) }
    public func track(_ signal: Signal) { PersonalizationSDK.track(signal) }
    public func recommendations(for slotIds: [String], context: RecommendationContext) async -> RecommendationResult {
        await PersonalizationSDK.recommendations(for: slotIds, context: context)
    }
    public func flush() async { await PersonalizationSDK.flush() }
}
