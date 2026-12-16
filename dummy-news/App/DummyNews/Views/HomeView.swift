import SwiftUI
import DummyNewsCore

/// Start page: four personalizable slots, then ressort blocks.
struct HomeView: View {
    @Environment(AppModel.self) private var model
    @Binding var path: NavigationPath

    var body: some View {
        let home = model.editorialHome
        VStack(spacing: 0) {
            RessortStrip(selected: nil) { ressort in
                if let ressort { path.append(ressort) }
            }
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 56) {
                    Top7SlotView(articles: home.articles(for: .top7))
                    NachrichtenzeileSlotView(articles: home.articles(for: .nachrichtenzeile))
                    BildplatzSlotView(articles: home.articles(for: .bildplatz))
                    PlusboxSlotView(articles: home.articles(for: .plusbox))
                    ForEach(home.ressortBlocks) { block in
                        RessortBlockView(ressort: block.ressort, articles: block.articles)
                    }
                }
                .padding(.top, 20)
                .padding(.bottom, 100)
            }
        }
        .onAppear { model.dataLayer.setPage(.home()) }
    }
}
