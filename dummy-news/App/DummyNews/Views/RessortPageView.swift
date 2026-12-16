import SwiftUI
import DummyNewsCore

/// Ressort page: all articles of one ressort, newest first.
struct RessortPageView: View {
    @Environment(AppModel.self) private var model
    let ressort: Ressort

    var body: some View {
        let articles = model.store.articles(in: ressort)
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 32) {
                SectionHeader(title: ressort.title)
                ForEach(Array(articles.enumerated()), id: \.element.id) { index, article in
                    if index < 3 {
                        ArticleCard(article: article, source: nil)
                    } else {
                        CompactArticleRow(article: article, source: nil)
                    }
                }
            }
            .padding(.top, 16)
            .padding(.bottom, 40)
        }
        .onAppear { model.dataLayer.setPage(.ressort(ressort)) }
        .navigationTitle(ressort.title)
        .navigationBarTitleDisplayMode(.inline)
    }
}
