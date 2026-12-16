import SwiftUI
import DummyNewsCore

/// Small "Plus" badge shown before kickers of premium articles.
struct PlusBadge: View {
    var size: CGFloat = 13

    var body: some View {
        Text("Plus")
            .font(Theme.serif(size, weight: .bold))
            .foregroundStyle(Theme.navy)
            .padding(.horizontal, 5)
            .padding(.vertical, 2)
            .background(RoundedRectangle(cornerRadius: 4).fill(Theme.paywallGray))
            .accessibilityLabel("Plus-Artikel")
    }
}

/// Kicker line: optional time, Plus badge, uppercase kicker, optional "…" menu.
struct KickerRow: View {
    let article: Article
    var showTime = false
    var showMenu = true

    var body: some View {
        HStack(spacing: 8) {
            if article.isPlus { PlusBadge() }
            Text(kickerText)
                .font(Theme.sans(14))
                .foregroundStyle(Theme.ink)
                .lineLimit(1)
            Spacer(minLength: 8)
            if showMenu { ArticleMenu(article: article) }
        }
    }

    private var kickerText: String {
        let kicker = article.kicker.uppercased()
        return showTime ? "\(Formatting.time(article.publishedAt)) · \(kicker)" : kicker
    }
}

/// "…" button with share and bookmark actions.
struct ArticleMenu: View {
    let article: Article

    var body: some View {
        Menu {
            ShareLink(item: "dummynews://article/\(article.id)", subject: Text(article.title)) {
                Label("Teilen", systemImage: "square.and.arrow.up")
            }
            Button {
            } label: {
                Label("Merken", systemImage: "bookmark")
            }
        } label: {
            Image(systemName: "ellipsis.circle")
                .font(.system(size: 22, weight: .light))
                .foregroundStyle(Theme.ink)
                .frame(width: 44, height: 44)
        }
        .accessibilityLabel("Mehr zu diesem Artikel")
    }
}

/// Section header: large serif title, optional Plus badge, short gray bar.
struct SectionHeader: View {
    let title: String
    var withPlusBadge = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                Text(title).font(Theme.serif(30, weight: .semibold))
                if withPlusBadge { PlusBadge(size: 20) }
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            Theme.hairline.frame(width: 64, height: 3)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Theme.margin)
    }
}

/// Author line, bold sans.
struct AuthorLine: View {
    let article: Article
    var withLocation = false

    var body: some View {
        Text(withLocation ? "\(article.author), \(article.authorLocation)" : article.author)
            .font(Theme.sans(16, weight: .semibold))
            .foregroundStyle(Theme.ink)
    }
}
