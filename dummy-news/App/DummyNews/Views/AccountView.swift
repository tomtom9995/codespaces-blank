import SwiftUI
import DummyNewsCore

/// Account tab / profile sheet. Login, subscription and consent follow in 1.4–1.5.
struct AccountView: View {
    var body: some View {
        List {
            Section {
                Label("Nicht angemeldet", systemImage: "person.fill")
                    .font(Theme.sans(17))
            }
        }
        .listStyle(.plain)
        .navigationTitle("Profil")
        .navigationBarTitleDisplayMode(.inline)
    }
}
