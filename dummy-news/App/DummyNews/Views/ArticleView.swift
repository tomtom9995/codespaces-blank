import SwiftUI
import DummyNewsCore

/// Article page: kicker, title, meta, image with caption, lead, body, author box.
struct ArticleView: View {
    @Environment(AppModel.self) private var model
    let route: ArticleRoute
    @State private var isBookmarked = false
    @State private var didTrackOpen = false
    @State private var didTrackPaywall = false
    @State private var readTracker: ReadTracker?
    @State private var viewportHeight: CGFloat = 0

    var body: some View {
        Group {
            if let article = model.store.article(id: route.articleId) {
                content(article)
                    .onAppear {
                        model.dataLayer.setPage(.article(article))
                        trackOpenOnce(article)
                    }
                    .task(id: article.id) {
                        // Dwell time can complete the read condition without further scrolling.
                        while !Task.isCancelled {
                            try? await Task.sleep(for: .seconds(1))
                            if let result = readTracker?.tick(now: Date()) { reportRead(article, result) }
                        }
                    }
            } else {
                ContentUnavailableView("Artikel nicht gefunden", systemImage: "doc.questionmark")
            }
        }
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func content(_ article: Article) -> some View {
        let paywall = PaywallPolicy.decide(
            article: article,
            isSubscribed: model.account.state.isSubscribed,
            type: model.paywallType
        )
        return ScrollView {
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
                .reportPosition("text")
                .padding(.bottom, 24)

                if let paywallType = paywall.paywallType {
                    PaywallView(paywallType: paywallType)
                        .reportPosition("paywall")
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
        .coordinateSpace(.named(ArticleScroll.space))
        .background {
            GeometryReader { proxy in
                Color.clear
                    .onAppear { viewportHeight = proxy.size.height }
                    .onChange(of: proxy.size.height) { viewportHeight = proxy.size.height }
            }
        }
        .onPreferenceChange(ArticleScroll.PositionsKey.self) { positions in
            MainActor.assumeIsolated {
                handleScroll(positions, article: article, paywall: paywall)
            }
        }
        .safeAreaInset(edge: .bottom) {
            ArticleActionBar(article: article, isBookmarked: $isBookmarked)
        }
    }
}

// MARK: - Tracking

extension ArticleView {
    private func trackOpenOnce(_ article: Article) {
        guard !didTrackOpen else { return }
        didTrackOpen = true
        readTracker = ReadTracker(definition: model.readDefinition, startedAt: Date())
        model.tracking.articleOpen(article, source: route.source)
        // Click on a personalized recommendation: one extra line next to the analytics call.
        if let recommendationId = route.recommendationId, let slotId = route.source {
            model.personalization.recommendationClick(slotId: slotId, recommendationId: recommendationId, articleId: article.id)
        }
    }

    private func handleScroll(_ positions: [String: ArticleScroll.Frame], article: Article, paywall: PaywallDecision) {
        guard viewportHeight > 0 else { return }
        if let paywallFrame = positions["paywall"], let type = paywall.paywallType,
           !didTrackPaywall, paywallFrame.minY < viewportHeight, paywallFrame.maxY > 0 {
            didTrackPaywall = true
            model.tracking.paywallView(articleId: article.id, type: type)
        }
        // Blocked articles cannot be read completely, so they never count as read.
        guard !paywall.isBlocked, let text = positions["text"] else { return }
        let fraction = ScrollDepth.fraction(textTop: text.minY, textBottom: text.maxY, viewportHeight: viewportHeight)
        if let result = readTracker?.update(fraction: fraction, now: Date()) { reportRead(article, result) }
    }

    private func reportRead(_ article: Article, _ result: ReadTracker.Result) {
        guard !PaywallPolicy.decide(article: article, isSubscribed: model.account.state.isSubscribed).isBlocked else { return }
        model.tracking.articleRead(article, readPercentage: result.readPercentage, dwellTimeSeconds: result.dwellTimeSeconds)
    }
}

/// Positions of marked views inside the article scroll view.
enum ArticleScroll {
    static let space = "articleScroll"

    struct Frame: Equatable {
        let minY: CGFloat
        let maxY: CGFloat
    }

    struct PositionsKey: PreferenceKey {
        static let defaultValue: [String: Frame] = [:]
        static func reduce(value: inout [String: Frame], nextValue: () -> [String: Frame]) {
            value.merge(nextValue()) { $1 }
        }
    }
}

private extension View {
    /// Reports this view's vertical position in the article scroll view.
    func reportPosition(_ key: String) -> some View {
        background {
            GeometryReader { proxy in
                let frame = proxy.frame(in: .named(ArticleScroll.space))
                Color.clear.preference(
                    key: ArticleScroll.PositionsKey.self,
                    value: [key: ArticleScroll.Frame(minY: frame.minY, maxY: frame.maxY)]
                )
            }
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
        name.split(separator: " ").compactMap(\.first).prefix(2).map { String($0) }.joined()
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
