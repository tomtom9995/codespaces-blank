import SwiftUI
import DummyNewsCore

/// Account tab / profile sheet: login state, Plus subscription, privacy, credits.
struct AccountView: View {
    @Environment(AppModel.self) private var model
    @State private var loginMode: LoginSheet.Mode?
    /// True when shown as profile sheet: the page below is restored on close.
    var isSheet = false
    @State private var pageBelow: PageInfo?

    var body: some View {
        let account = model.account.state
        List {
            Section {
                if account.isLoggedIn {
                    VStack(alignment: .leading, spacing: 4) {
                        Label("Benutzerkonto", systemImage: "person.fill")
                            .font(Theme.sans(17, weight: .semibold))
                        Text("\(account.email ?? "") (\(account.isSubscribed ? "Plus-Abo" : "ohne Abo"))")
                            .font(Theme.sans(15))
                        Text("SSO-ID: \(account.ssoId ?? "")")
                            .font(.system(size: 13, design: .monospaced))
                            .foregroundStyle(Theme.secondaryText)
                            .textSelection(.enabled)
                    }
                    .padding(.vertical, 4)
                    Button("Abmelden", role: .destructive) { model.account.logout() }
                        .frame(minHeight: 44)
                } else {
                    Label("Nicht angemeldet", systemImage: "person")
                        .font(Theme.sans(17))
                    Button("Anmelden") { loginMode = .login }
                        .frame(minHeight: 44)
                    Button("Registrieren") { loginMode = .register }
                        .frame(minHeight: 44)
                }
            }
            Section {
                Toggle(isOn: Binding(
                    get: { model.account.state.isSubscribed },
                    set: { model.account.setSubscribed($0) }
                )) {
                    HStack(spacing: 8) {
                        PlusBadge()
                        Text("Plus-Abo aktiv").font(Theme.sans(17))
                    }
                }
                .frame(minHeight: 44)
            } footer: {
                Text("Simuliert ein Abo. Mit Abo sind Plus-Artikel ohne Paywall lesbar. Abmelden beendet das Abo.")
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
            Section("Über die App") {
                NavigationLink {
                    CreditsView()
                } label: {
                    Label("Bildnachweise", systemImage: "photo.on.rectangle")
                        .font(Theme.sans(17))
                        .frame(minHeight: 44)
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Profil")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $loginMode) { mode in
            LoginSheet(mode: mode)
        }
        .onAppear {
            if isSheet, pageBelow == nil { pageBelow = model.dataLayer.snapshot.page }
            if model.dataLayer.snapshot.page.type != .account { model.dataLayer.setPage(.account()) }
        }
        .onDisappear {
            if isSheet, let pageBelow { model.dataLayer.setPage(pageBelow, notify: false) }
        }
    }

    private var consentSummary: String {
        let granted = ConsentPurpose.allCases.filter { model.consent.isGranted($0) }.map(\.title)
        return "Aktiv: " + granted.joined(separator: ", ")
    }
}

/// Photographer credits for all bundled Picsum/Unsplash photos.
struct CreditsView: View {
    private let credits = ImageCredit.load()

    var body: some View {
        List {
            Section {
                ForEach(credits) { credit in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(credit.author ?? "Unbekannt").font(Theme.sans(16))
                        Text("\(credit.imageName) · Unsplash")
                            .font(Theme.sans(13))
                            .foregroundStyle(Theme.secondaryText)
                    }
                }
            } footer: {
                Text("Fotos über picsum.photos, Quelle: unsplash.com. Alle Artikel sind erfunden.")
            }
        }
        .navigationTitle("Bildnachweise")
        .navigationBarTitleDisplayMode(.inline)
    }
}
