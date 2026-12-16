import SwiftUI
import DummyNewsCore

/// First-launch consent banner. Cannot be dismissed without a decision.
struct ConsentBannerView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("Deine Daten, deine Wahl")
                        .font(Theme.serif(26, weight: .semibold))
                    Text("Wir nutzen deine Daten, um die App zu messen und die Startseite für dich zu personalisieren. Du kannst deine Auswahl jederzeit im Konto ändern.")
                        .font(Theme.sans(16))
                        .foregroundStyle(Theme.secondaryText)
                    VStack(spacing: 10) {
                        PrimaryButton(title: "Alle akzeptieren") { model.consent.acceptAll() }
                        SecondaryButton(title: "Ablehnen") { model.consent.rejectAll() }
                        NavigationLink {
                            ConsentSettingsView(onSaved: {})
                        } label: {
                            Text("Einstellungen")
                                .font(Theme.sans(17, weight: .semibold))
                                .underline()
                                .foregroundStyle(Theme.ink)
                                .frame(maxWidth: .infinity, minHeight: 44)
                        }
                    }
                    .padding(.top, 8)
                }
                .padding(Theme.margin)
            }
            .toolbar(.hidden, for: .navigationBar)
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.hidden)
        .interactiveDismissDisabled()
    }
}

/// Per-purpose toggles. Used from the banner and from the account tab.
struct ConsentSettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var analytics = false
    @State private var personalization = false
    var onSaved: () -> Void

    var body: some View {
        Form {
            Section {
                toggleRow(.necessary, isOn: .constant(true))
                    .disabled(true)
                toggleRow(.analytics, isOn: $analytics)
                toggleRow(.personalization, isOn: $personalization)
            } footer: {
                Text("Ohne Einwilligung „Personalisierung“ zeigt die Startseite die redaktionelle Auswahl.")
            }
            Section {
                Button("Auswahl speichern") {
                    model.consent.save(analytics: analytics, personalization: personalization)
                    onSaved()
                    dismiss()
                }
                .font(Theme.sans(17, weight: .semibold))
                .frame(minHeight: 44)
            }
        }
        .navigationTitle("Datenschutz")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            analytics = model.consent.isGranted(.analytics)
            personalization = model.consent.isGranted(.personalization)
        }
    }

    private func toggleRow(_ purpose: ConsentPurpose, isOn: Binding<Bool>) -> some View {
        Toggle(isOn: isOn) {
            VStack(alignment: .leading, spacing: 4) {
                Text(purpose.title).font(Theme.sans(17, weight: .semibold))
                Text(purpose.explanation).font(Theme.sans(14)).foregroundStyle(Theme.secondaryText)
            }
        }
        .frame(minHeight: 44)
    }
}

/// Dark, full-width primary button ("WEITER" style).
struct PrimaryButton: View {
    let title: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(Theme.sans(17, weight: .bold))
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 50)
                .background(RoundedRectangle(cornerRadius: 3).fill(Theme.navy))
        }
    }
}

/// Outlined, full-width secondary button.
struct SecondaryButton: View {
    let title: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(Theme.sans(17, weight: .bold))
                .foregroundStyle(Theme.navy)
                .frame(maxWidth: .infinity, minHeight: 50)
                .overlay(RoundedRectangle(cornerRadius: 3).stroke(Theme.navy, lineWidth: 1.5))
        }
    }
}
