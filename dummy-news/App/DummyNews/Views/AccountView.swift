import SwiftUI
import DummyNewsCore

/// Account tab / profile sheet. Login and subscription follow in step 1.5.
struct AccountView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        List {
            Section {
                Label("Nicht angemeldet", systemImage: "person.fill")
                    .font(Theme.sans(17))
            }
            Section("Datenschutz") {
                NavigationLink {
                    ConsentSettingsView(onSaved: {})
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Label("Einwilligungen", systemImage: "hand.raised")
                            .font(Theme.sans(17))
                        Text(consentSummary)
                            .font(Theme.sans(14))
                            .foregroundStyle(Theme.secondaryText)
                    }
                    .frame(minHeight: 44)
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Profil")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var consentSummary: String {
        let granted = ConsentPurpose.allCases.filter { model.consent.isGranted($0) }.map(\.title)
        return "Aktiv: " + granted.joined(separator: ", ")
    }
}
