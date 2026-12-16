import Foundation

/// Pure decision rules: which slots are requested, and how responses map to results.
enum SlotRules {
    /// Splits requested slots into immediate fallbacks and slots to request from the backend.
    static func evaluate(
        slotIds: [String],
        registered: [String: SlotDefinition],
        config: RemoteConfig,
        sdkVersion: String
    ) -> (results: [String: SlotResult], active: [RecommendationsRequest.Slot]) {
        var results: [String: SlotResult] = [:]
        var active: [RecommendationsRequest.Slot] = []
        let globalSupported = SemanticVersion.isSupported(current: sdkVersion, minimum: config.minSdkVersion)
        for slotId in unique(slotIds) {
            guard let definition = registered[slotId], let remote = config.slot(slotId), remote.enabled else {
                results[slotId] = .fallback(reason: .disabled)
                continue
            }
            guard globalSupported, SemanticVersion.isSupported(current: sdkVersion, minimum: remote.minSdkVersion) else {
                results[slotId] = .fallback(reason: .sdkVersionUnsupported)
                continue
            }
            let maxItems = min(definition.capacity, remote.maxItems ?? definition.capacity)
            guard maxItems > 0 else {
                results[slotId] = .fallback(reason: .disabled)
                continue
            }
            active.append(.init(slotId: slotId, maxItems: maxItems, plusOnly: definition.plusOnly, strategy: remote.strategy))
        }
        return (results, active)
    }

    /// Maps the backend answer onto the active slots: deduplicated, trimmed to `maxItems`.
    static func map(response: RecommendationsResponse, active: [RecommendationsRequest.Slot]) -> [String: SlotResult] {
        var results: [String: SlotResult] = [:]
        for slot in active {
            guard let answer = response.slots.first(where: { $0.slotId == slot.slotId }) else {
                results[slot.slotId] = .fallback(reason: .emptyResponse)
                continue
            }
            let ids = Array(unique(answer.articleIds.filter { !$0.isEmpty }).prefix(slot.maxItems))
            results[slot.slotId] = ids.isEmpty
                ? .fallback(reason: .emptyResponse)
                : .personalized(articleIds: ids, recommendationId: answer.recommendationId)
        }
        return results
    }

    static func unique(_ values: [String]) -> [String] {
        var seen = Set<String>()
        return values.filter { seen.insert($0).inserted }
    }
}
