import Foundation

/// Paywall variants. Only `hard` is implemented; `metered` (n free articles)
/// is reserved for later and currently behaves exactly like `hard`.
public enum PaywallType: String, Codable, CaseIterable, Sendable {
    case hard, metered
}

/// Result of the paywall check for one article.
public struct PaywallDecision: Equatable, Sendable {
    /// nil = article fully readable.
    public let paywallType: PaywallType?
    /// Body paragraphs shown above the paywall (all when not blocked).
    public let visibleParagraphs: Int

    public var isBlocked: Bool { paywallType != nil }
}

public enum PaywallPolicy {
    /// Paragraphs visible below the lead before the paywall.
    public static let previewParagraphs = 1

    public static func decide(article: Article, isSubscribed: Bool, type: PaywallType = .hard) -> PaywallDecision {
        guard article.isPlus, !isSubscribed else {
            return PaywallDecision(paywallType: nil, visibleParagraphs: article.body.count)
        }
        return PaywallDecision(paywallType: type, visibleParagraphs: min(previewParagraphs, article.body.count))
    }
}

/// Dummy offer shown in the paywall.
public enum PlusOffer {
    public static let regularMonthlyPrice: Decimal = 21.99
    public static let introMonthlyPrice: Decimal = 0.99
}
