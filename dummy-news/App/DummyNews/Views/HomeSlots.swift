import SwiftUI
import DummyNewsCore

/// `top7`: lead story large, 2–4 medium cards, 5–7 compact rows.
struct Top7SlotView: View {
    let slotId = HomeSlot.top7.rawValue
    let items: [SlotItem]

    var body: some View {
        VStack(alignment: .leading, spacing: 36) {
            ForEach(Array(items.prefix(7).enumerated()), id: \.element.id) { index, item in
                switch index {
                case 0:
                    ArticleCard(article: item.article, source: slotId, recommendationId: item.recommendationId,
                                fullBleedImage: true, titleSize: 32)
                case 1...3:
                    ArticleCard(article: item.article, source: slotId, recommendationId: item.recommendationId)
                default:
                    CompactArticleRow(article: item.article, source: slotId, recommendationId: item.recommendationId)
                }
            }
        }
        .accessibilityIdentifier("slot-\(slotId)")
    }
}

/// `bildplatz`: horizontal carousel of large images with short titles.
struct BildplatzSlotView: View {
    let slotId = HomeSlot.bildplatz.rawValue
    let items: [SlotItem]

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            SectionHeader(title: "Bilder des Tages")
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: 12) {
                    ForEach(items) { item in
                        NavigationLink(value: ArticleRoute(articleId: item.article.id, source: slotId,
                                                           recommendationId: item.recommendationId)) {
                            ZStack(alignment: .bottomLeading) {
                                ArticleImage(article: item.article, aspectRatio: 3.0 / 4.0)
                                LinearGradient(colors: [.clear, .black.opacity(0.75)], startPoint: .center, endPoint: .bottom)
                                VStack(alignment: .leading, spacing: 6) {
                                    if item.article.isPlus { PlusBadge(size: 11) }
                                    Text(item.article.title)
                                        .font(Theme.serif(19, weight: .semibold))
                                        .foregroundStyle(.white)
                                        .lineLimit(3)
                                        .multilineTextAlignment(.leading)
                                }
                                .padding(14)
                            }
                            .frame(width: 260)
                            .clipShape(RoundedRectangle(cornerRadius: 6))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, Theme.margin)
            }
        }
        .accessibilityIdentifier("slot-\(slotId)")
    }
}

/// `nachrichtenzeile`: 8 text-only items (time · kicker, bold title).
struct NachrichtenzeileSlotView: View {
    let slotId = HomeSlot.nachrichtenzeile.rawValue
    let items: [SlotItem]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionHeader(title: "Nachrichten")
                .padding(.bottom, 12)
            ForEach(items.prefix(8)) { item in
                let article = item.article
                VStack(alignment: .leading, spacing: 4) {
                    KickerRow(article: article, showTime: true)
                    NavigationLink(value: ArticleRoute(articleId: article.id, source: slotId,
                                                       recommendationId: item.recommendationId)) {
                        VStack(alignment: .leading, spacing: 8) {
                            Text(article.title)
                                .font(Theme.sans(20, weight: .bold))
                                .multilineTextAlignment(.leading)
                            if article.isLiveblog {
                                Text(article.teaser)
                                    .font(Theme.serif(17))
                                    .multilineTextAlignment(.leading)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .foregroundStyle(Theme.ink)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, Theme.margin)
                .padding(.vertical, 14)
            }
        }
        .accessibilityIdentifier("slot-\(slotId)")
    }
}

/// `plusbox`: Plus articles only, under "Das Beste von Plus".
struct PlusboxSlotView: View {
    let slotId = HomeSlot.plusbox.rawValue
    let items: [SlotItem]

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            SectionHeader(title: "Das Beste von", withPlusBadge: true)
            ForEach(items.filter(\.article.isPlus)) { item in
                ArticleCard(article: item.article, source: slotId, recommendationId: item.recommendationId)
            }
        }
        .accessibilityIdentifier("slot-\(slotId)")
    }
}

/// Ressort block below the slots: header, one card, compact rows.
struct RessortBlockView: View {
    let ressort: Ressort
    let articles: [Article]

    var body: some View {
        VStack(alignment: .leading, spacing: 28) {
            NavigationLink(value: ressort) {
                HStack {
                    SectionHeader(title: ressort.title)
                    Image(systemName: "chevron.right")
                        .foregroundStyle(Theme.secondaryText)
                        .padding(.trailing, Theme.margin)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("Öffnet das Ressort")
            ForEach(Array(articles.enumerated()), id: \.element.id) { index, article in
                if index == 0 {
                    ArticleCard(article: article, source: "ressort-\(ressort.rawValue)")
                } else {
                    CompactArticleRow(article: article, source: "ressort-\(ressort.rawValue)")
                }
            }
        }
    }
}

/// Debug marker above a slot: "P" when personalized, otherwise the fallback reason.
struct SlotDebugBadge: View {
    let content: SlotContent

    var body: some View {
        HStack(spacing: 6) {
            switch content.status {
            case .personalized:
                Text("P")
                    .font(.system(size: 13, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                    .frame(width: 22, height: 22)
                    .background(Circle().fill(Color.green))
                Text(content.slot.rawValue)
            case .fallback(let reason):
                Text("Fallback: \(reason.rawValue)")
                    .foregroundStyle(.orange)
                Text(content.slot.rawValue)
            case .editorial:
                Text("Redaktion (lädt …)")
                Text(content.slot.rawValue)
            }
        }
        .font(.system(size: 12, weight: .semibold, design: .monospaced))
        .padding(.horizontal, Theme.margin)
        .accessibilityElement(children: .combine)
    }
}
