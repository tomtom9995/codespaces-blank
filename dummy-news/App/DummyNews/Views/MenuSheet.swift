import SwiftUI
import DummyNewsCore

/// Menu sheet opened from the header: search, "Aktuell", ressort list.
struct MenuSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    /// Ressort tapped, or nil for "Aktuell" (home).
    var onSelect: (Ressort?) -> Void
    var onOpenArticle: (ArticleRoute) -> Void

    var body: some View {
        NavigationStack {
            List {
                if query.trimmingCharacters(in: .whitespaces).isEmpty {
                    Button { onSelect(nil) } label: {
                        Label("Aktuell", systemImage: "house")
                    }
                    .menuRow()
                    ForEach(Ressort.allCases) { ressort in
                        Button(ressort.title) { onSelect(ressort) }
                            .menuRow()
                    }
                } else {
                    let results = model.store.search(query)
                    if results.isEmpty {
                        Text("Keine Treffer für „\(query)“")
                            .foregroundStyle(Theme.secondaryText)
                    }
                    ForEach(results) { article in
                        Button {
                            onOpenArticle(ArticleRoute(articleId: article.id, source: "suche"))
                        } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                HStack(spacing: 6) {
                                    if article.isPlus { PlusBadge(size: 11) }
                                    Text(article.kicker.uppercased()).font(Theme.sans(13))
                                }
                                Text(article.title).font(Theme.serif(18, weight: .semibold))
                            }
                            .foregroundStyle(Theme.ink)
                            .frame(minHeight: 44, alignment: .leading)
                        }
                    }
                }
            }
            .listStyle(.plain)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Suche")
            .navigationTitle("Dummy News")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Schließen")
                }
            }
        }
        .presentationDragIndicator(.visible)
    }
}

private extension View {
    func menuRow() -> some View {
        self.font(Theme.sans(18))
            .foregroundStyle(Theme.ink)
            .frame(minHeight: 44)
    }
}
