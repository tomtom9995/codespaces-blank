import SwiftUI
import DummyNewsCore

/// Start page: four personalizable slots, then ressort blocks.
struct HomeView: View {
    @Environment(AppModel.self) private var model
    @Binding var path: NavigationPath

    var body: some View {
        let feed = model.homeFeed
        VStack(spacing: 0) {
            RessortStrip(selected: nil) { ressort in
                if let ressort { path.append(ressort) }
            }
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 56) {
                    slot(.top7) { Top7SlotView(items: $0) }
                    slot(.nachrichtenzeile) { NachrichtenzeileSlotView(items: $0) }
                    slot(.bildplatz) { BildplatzSlotView(items: $0) }
                    slot(.plusbox) { PlusboxSlotView(items: $0) }
                    ForEach(model.editorialHome.ressortBlocks) { block in
                        RessortBlockView(ressort: block.ressort, articles: block.articles)
                    }
                }
                .padding(.top, 20)
                .padding(.bottom, 100)
                .animation(.default, value: feed.lastLoadedAt)
            }
            .refreshable { await feed.load() }
        }
        .onAppear { model.dataLayer.setPage(.home()) }
    }

    /// Wraps a slot view with the debug badge and impression reporting.
    private func slot<Content: View>(_ slot: HomeSlot, @ViewBuilder _ view: ([SlotItem]) -> Content) -> some View {
        let content = model.homeFeed.content(for: slot)
        return VStack(alignment: .leading, spacing: 10) {
            if model.showDebugBadges { SlotDebugBadge(content: content) }
            view(content.items)
        }
        .onAppear { model.homeFeed.reportImpression(for: slot, bridge: model.personalization) }
        .onChange(of: content.status) { model.homeFeed.reportImpression(for: slot, bridge: model.personalization) }
    }
}
