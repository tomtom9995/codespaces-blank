import Foundation

/// Read-only access to all articles, newest first.
public struct ArticleStore: Sendable {
    public let articles: [Article]
    private let byId: [String: Article]

    public init(articles: [Article]) {
        self.articles = articles.sorted { $0.publishedAt > $1.publishedAt }
        var index: [String: Article] = [:]
        for article in articles { index[article.id] = article }
        self.byId = index
    }

    /// Decodes `articles.json` data. Throws on malformed data.
    public init(jsonData: Data) throws {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        self.init(articles: try decoder.decode([Article].self, from: jsonData))
    }

    /// Loads `articles.json` from a bundle; returns an empty store if missing or broken.
    public static func load(from bundle: Bundle = .main) -> ArticleStore {
        guard let url = bundle.url(forResource: "articles", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let store = try? ArticleStore(jsonData: data) else {
            return ArticleStore(articles: [])
        }
        return store
    }

    public func article(id: String) -> Article? { byId[id] }

    /// Resolves IDs in order, skipping unknown ones.
    public func articles(ids: [String]) -> [Article] { ids.compactMap { byId[$0] } }

    public func articles(in ressort: Ressort) -> [Article] {
        articles.filter { $0.ressort == ressort }
    }

    public var plusArticles: [Article] { articles.filter(\.isPlus) }
}
