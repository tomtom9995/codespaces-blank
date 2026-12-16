import SwiftUI
import DummyNewsCore

/// Start page. Slots are filled in step 1.3a.
struct HomeView: View {
    var body: some View {
        VStack(spacing: 0) {
            RessortStrip(selected: nil, onSelect: { _ in })
            ScrollView {
                Text("Startseite")
                    .font(Theme.serif(28, weight: .semibold))
                    .padding(Theme.margin)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}
