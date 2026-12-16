import Foundation

/// Navigation target for opening an article.
public struct ArticleRoute: Hashable, Sendable {
    public let articleId: String
    /// Slot ID of the home page surface the article was opened from, if any.
    public let source: String?

    public init(articleId: String, source: String? = nil) {
        self.articleId = articleId
        self.source = source
    }
}
