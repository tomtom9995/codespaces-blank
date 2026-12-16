import Foundation
import Observation
import PersonalizationSDK

/// One article on a home slot; `recommendationId` is set only for articles
/// that came from personalization (not for editorial fill-ups).
public struct SlotItem: Identifiable, Hashable, Sendable {
    public let article: Article
    public let recommendationId: String?
    public var id: String { article.id }
}

/// What the home page shows on one slot.
public struct SlotContent: Equatable, Sendable {
    public enum Status: Equatable, Sendable {
        case editorial
        case personalized(recommendationId: String)
        case fallback(FallbackReason)
    }

    public let slot: HomeSlot
    public let items: [SlotItem]
    public let status: Status

    public var articles: [Article] { items.map(\.article) }
    public var isPersonalized: Bool {
        if case .personalized = status { return true }
        return false
    }
}

/// Home page state. Starts with the editorial default and swaps in
/// personalized slots when the SDK answers.
@Observable
public final class HomeFeed {
    public private(set) var slots: [HomeSlot: SlotContent]
    public private(set) var isLoading = false
    public private(set) var lastLoadedAt: Date?

    @ObservationIgnored private let store: ArticleStore
    @ObservationIgnored private let editorial: EditorialHome
    @ObservationIgnored private let client: PersonalizationClient
    @ObservationIgnored private var impressionsSent = Set<String>()

    public init(store: ArticleStore, editorial: EditorialHome, client: PersonalizationClient) {
        self.store = store
        self.editorial = editorial
        self.client = client
        slots = Self.assemble(results: [:], store: store, editorial: editorial)
    }

    public func content(for slot: HomeSlot) -> SlotContent {
        slots[slot] ?? SlotContent(slot: slot, items: [], status: .editorial)
    }

    /// Asks the SDK and rebuilds all slots.
    @MainActor
    public func load() async {
        isLoading = true
        let result = await client.recommendations(for: HomeSlot.allCases.map(\.rawValue), context: .home)
        var byslot: [HomeSlot: SlotResult] = [:]
        for slot in HomeSlot.allCases { byslot[slot] = result[slot.rawValue] }
        slots = Self.assemble(results: byslot, store: store, editorial: editorial)
        impressionsSent.removeAll()
        isLoading = false
        lastLoadedAt = Date()
    }

    /// Reports an impression once per load for a personalized slot.
    public func reportImpression(for slot: HomeSlot, bridge: PersonalizationBridge) {
        let content = content(for: slot)
        guard case .personalized(let recommendationId) = content.status,
              impressionsSent.insert(slot.rawValue + recommendationId).inserted else { return }
        let ids = content.items.filter { $0.recommendationId != nil }.map(\.article.id)
        bridge.recommendationImpression(slotId: slot.rawValue, recommendationId: recommendationId, articleIds: ids)
    }

    /// Slot assembly rules:
    /// - personalized slots first: resolve IDs, ignore unknown ones and ones that
    ///   break `plusOnly`, then fill up with the slot's editorial default;
    /// - fallback slots: editorial default;
    /// - no article twice on the page's slots; gaps are filled from the newest articles.
    static func assemble(results: [HomeSlot: SlotResult], store: ArticleStore, editorial: EditorialHome) -> [HomeSlot: SlotContent] {
        var used = Set<String>()
        var contents: [HomeSlot: SlotContent] = [:]
        let order: [HomeSlot] = [.top7, .nachrichtenzeile, .bildplatz, .plusbox]
        let personalizedFirst = order.filter { results[$0]?.isPersonalized == true } + order.filter { results[$0]?.isPersonalized != true }

        for slot in personalizedFirst {
            func fits(_ article: Article) -> Bool {
                !used.contains(article.id) && (!slot.plusOnly || article.isPlus) && (slot == .nachrichtenzeile || !article.isLiveblog)
            }
            var items: [SlotItem] = []
            func add(_ article: Article, recommendationId: String?) {
                guard items.count < slot.capacity, fits(article) else { return }
                items.append(SlotItem(article: article, recommendationId: recommendationId))
                used.insert(article.id)
            }
            let status: SlotContent.Status
            switch results[slot] {
            case .personalized(let ids, let recommendationId):
                store.articles(ids: ids).forEach { add($0, recommendationId: recommendationId) }
                status = items.isEmpty ? .fallback(.emptyResponse) : .personalized(recommendationId: recommendationId)
            case .fallback(let reason):
                status = .fallback(reason)
            case nil:
                status = .editorial
            }
            editorial.articles(for: slot).forEach { add($0, recommendationId: nil) }
            store.articles.forEach { add($0, recommendationId: nil) }
            contents[slot] = SlotContent(slot: slot, items: items, status: status)
        }
        return contents
    }
}
