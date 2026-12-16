import Foundation

/// Slot IDs of the home page. Shared with the PersonalizationSDK slot contract.
public enum HomeSlot: String, CaseIterable, Sendable {
    case top7, bildplatz, nachrichtenzeile, plusbox

    public var capacity: Int {
        switch self {
        case .top7: 7
        case .bildplatz: 6
        case .nachrichtenzeile: 8
        case .plusbox: 4
        }
    }

    public var plusOnly: Bool { self == .plusbox }
}

/// Default editorial assignment of the home page (used when not personalized).
/// Every article appears at most once across all slots and ressort blocks.
public struct EditorialHome: Sendable {
    public let slots: [HomeSlot: [Article]]
    public let ressortBlocks: [(ressort: Ressort, articles: [Article])]

    public static let ressortBlockSize = 4

    public init(store: ArticleStore) {
        var used = Set<String>()
        func take(_ candidates: [Article], _ count: Int) -> [Article] {
            var picked: [Article] = []
            for article in candidates where picked.count < count && !used.contains(article.id) {
                picked.append(article)
                used.insert(article.id)
            }
            return picked
        }

        let regular = store.articles.filter { !$0.isLiveblog }
        var slots: [HomeSlot: [Article]] = [:]
        slots[.top7] = take(regular, HomeSlot.top7.capacity)
        // Liveblogs lead the news ticker.
        slots[.nachrichtenzeile] = take(store.articles.filter(\.isLiveblog) + regular, HomeSlot.nachrichtenzeile.capacity)
        slots[.bildplatz] = take(regular, HomeSlot.bildplatz.capacity)
        slots[.plusbox] = take(store.plusArticles, HomeSlot.plusbox.capacity)
        self.slots = slots
        self.ressortBlocks = Ressort.allCases.map { ressort in
            (ressort, take(store.articles(in: ressort), Self.ressortBlockSize))
        }
    }

    public func articles(for slot: HomeSlot) -> [Article] { slots[slot] ?? [] }
}
