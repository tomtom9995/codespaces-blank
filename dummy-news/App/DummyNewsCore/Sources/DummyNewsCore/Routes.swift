import Foundation

/// Navigation target for opening an article.
public struct ArticleRoute: Hashable, Sendable {
    public let articleId: String
    /// Slot ID of the home page surface the article was opened from, if any.
    public let source: String?
    /// Set when the article was shown as a personalized recommendation (click attribution).
    public let recommendationId: String?

    public init(articleId: String, source: String? = nil, recommendationId: String? = nil) {
        self.articleId = articleId
        self.source = source
        self.recommendationId = recommendationId
    }
}
