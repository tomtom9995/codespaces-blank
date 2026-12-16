import SwiftUI
import DummyNewsCore

/// Standard teaser card: inset image, kicker, serif title and teaser, author.
struct ArticleCard: View {
    let article: Article
    let source: String?
    var recommendationId: String? = nil
    var fullBleedImage = false
    var titleSize: CGFloat = 26

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            link {
                ArticleImage(article: article)
                    .padding(.horizontal, fullBleedImage ? 0 : Theme.margin)
            }
            VStack(alignment: .leading, spacing: 10) {
                // The menu sits outside the links so tapping it never opens the article.
                KickerRow(article: article)
                link {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(article.title)
                            .font(Theme.serif(titleSize, weight: .semibold))
                            .multilineTextAlignment(.leading)
                        Text(article.teaser)
                            .font(Theme.serif(17))
                            .lineSpacing(3)
                            .multilineTextAlignment(.leading)
                        AuthorLine(article: article, withLocation: fullBleedImage)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(.horizontal, Theme.margin)
        }
    }

    private func link<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        NavigationLink(value: ArticleRoute(articleId: article.id, source: source, recommendationId: recommendationId)) {
            content()
                .foregroundStyle(Theme.ink)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// Compact row: kicker and title left, small thumbnail right.
struct CompactArticleRow: View {
    let article: Article
    let source: String?
    var recommendationId: String? = nil

    var body: some View {
        NavigationLink(value: ArticleRoute(articleId: article.id, source: source, recommendationId: recommendationId)) {
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) {
                        if article.isPlus { PlusBadge(size: 11) }
                        Text(article.kicker.uppercased())
                            .font(Theme.sans(13))
                            .lineLimit(1)
                    }
                    Text(article.title)
                        .font(Theme.serif(18, weight: .semibold))
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                ArticleImage(article: article, aspectRatio: 1)
                    .frame(width: 88, height: 88)
                    .clipShape(RoundedRectangle(cornerRadius: 4))
            }
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, Theme.margin)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
