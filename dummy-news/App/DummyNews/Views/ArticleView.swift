import SwiftUI
import DummyNewsCore

/// Article page: kicker, title, meta, image with caption, lead, body, author box.
struct ArticleView: View {
    @Environment(AppModel.self) private var model
    let route: ArticleRoute
    @State private var isBookmarked = false

    var body: some View {
        Group {
            if let article = model.store.article(id: route.articleId) {
                content(article)
                    .onAppear { model.dataLayer.setPage(.article(article)) }
            } else {
                ContentUnavailableView("Artikel nicht gefunden", systemImage: "doc.questionmark")
            }
        }
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func content(_ article: Article) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 8) {
                        if article.isPlus { PlusBadge() }
                        Text(article.kicker.uppercased()).font(Theme.sans(15))
                    }
                    Text(article.title)
                        .font(Theme.serif(32, weight: .semibold))
                        .accessibilityAddTraits(.isHeader)
                    Text("Von \(article.author)")
                        .font(Theme.sans(17, weight: .semibold))
                    Text("\(Formatting.dateTime(article.publishedAt))   Lesezeit: \(article.readingTimeMinutes) Min.")
                        .font(Theme.sans(15))
                        .foregroundStyle(Theme.secondaryText)
                }
                .padding(.horizontal, Theme.margin)
                .padding(.top, 8)
                .padding(.bottom, 24)

                ArticleImage(article: article)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(article.imageCaption).font(Theme.sans(14))
                    Text(article.imageCredit).font(Theme.sans(14).italic()).foregroundStyle(Theme.secondaryText)
                }
                .padding(.horizontal, Theme.margin)
                .padding(.top, 8)
                .padding(.bottom, 28)

                let paywall = PaywallPolicy.decide(
                    article: article,
                    isSubscribed: model.account.state.isSubscribed,
                    type: model.paywallType
                )
                VStack(alignment: .leading, spacing: 24) {
                    Text(article.lead)
                        .font(Theme.sans(19, weight: .bold))
                        .lineSpacing(6)
                    ArticleBody(paragraphs: Array(article.body.prefix(paywall.visibleParagraphs)))
                        .overlay(alignment: .bottom) {
                            if paywall.isBlocked { PaywallFade() }
                        }
                }
                .padding(.horizontal, Theme.margin)
                .padding(.bottom, 24)

                if let paywallType = paywall.paywallType {
                    PaywallView(paywallType: paywallType)
                        .padding(.bottom, 120)
                } else {
                    AuthorBox(article: article)
                        .padding(.horizontal, Theme.margin)
                        .padding(.top, 24)
                        .padding(.bottom, 120)
                }
            }
            .foregroundStyle(Theme.ink)
        }
        .safeAreaInset(edge: .bottom) {
            ArticleActionBar(article: article, isBookmarked: $isBookmarked)
        }
    }
}

/// Body paragraphs in serif with generous line spacing.
struct ArticleBody: View {
    let paragraphs: [String]

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            ForEach(Array(paragraphs.enumerated()), id: \.offset) { _, paragraph in
                Text(paragraph)
                    .font(Theme.serif(19))
                    .lineSpacing(9)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

/// Author box at the end of an article (first author only).
struct AuthorBox: View {
    let article: Article
    @State private var isFollowing = false

    private var name: String {
        article.author.split(separator: ",").first.map { String($0).trimmingCharacters(in: .whitespaces) } ?? article.author
    }

    private var initials: String {
        name.split(separator: " ").compactMap(\.first).prefix(2).map(String.init).joined()
    }

    var body: some View {
        HStack(alignment: .top, spacing: 18) {
            Text(initials)
                .font(Theme.serif(28, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 80, height: 80)
                .background(Circle().fill(article.ressort.color))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 6) {
                Text(name).font(Theme.sans(20, weight: .bold))
                Text("Redaktion \(article.ressort.title), \(article.authorLocation).")
                    .font(Theme.sans(16))
                Button {
                    isFollowing.toggle()
                } label: {
                    Label(isFollowing ? "Folgst du" : "Folgen",
                          systemImage: isFollowing ? "checkmark.circle" : "plus.circle")
                        .font(Theme.sans(17, weight: .semibold))
                        .frame(minHeight: 44)
                }
                .buttonStyle(.plain)
            }
        }
    }
}

/// Floating action bar at the bottom of an article.
struct ArticleActionBar: View {
    let article: Article
    @Binding var isBookmarked: Bool

    var body: some View {
        HStack(spacing: 0) {
            ShareLink(item: "dummynews://article/\(article.id)", subject: Text(article.title)) {
                barIcon("square.and.arrow.up")
            }
            .accessibilityLabel("Teilen")
            Button {
                isBookmarked.toggle()
            } label: {
                barIcon(isBookmarked ? "bookmark.fill" : "bookmark")
            }
            .accessibilityLabel(isBookmarked ? "Gemerkt" : "Merken")
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, 8)
        .background(Capsule().fill(.ultraThinMaterial))
        .overlay(Capsule().stroke(Color.white.opacity(0.6), lineWidth: 1))
        .shadow(color: .black.opacity(0.12), radius: 12, y: 4)
        .padding(.bottom, 4)
    }

    private func barIcon(_ name: String) -> some View {
        Image(systemName: name)
            .font(.system(size: 20))
            .frame(width: 60, height: 52)
    }
}
