import SwiftUI
import DummyNewsCore

/// Gray paywall box shown below the preview of a Plus article.
struct PaywallView: View {
    @Environment(AppModel.self) private var model
    let paywallType: PaywallType
    @State private var showLogin = false

    private let benefits = [
        "Mit einem Klick wieder kündbar",
        "Exklusive Berichte zu allen aktuellen Themen",
        "Alle Plus-Artikel in App und Web",
    ]

    var body: some View {
        VStack(spacing: 20) {
            PlusBadge(size: 28)
                .padding(.top, 8)
            VStack(spacing: 6) {
                Text(Formatting.euro(PlusOffer.regularMonthlyPrice))
                    .font(Theme.serif(24, weight: .semibold))
                    .strikethrough()
                    .foregroundStyle(Theme.navy)
                    .accessibilityLabel("Statt \(Formatting.euro(PlusOffer.regularMonthlyPrice))")
                Text("Zugang zu allen Plus-Artikeln für nur \(Formatting.euro(PlusOffer.introMonthlyPrice))")
                    .font(Theme.serif(26, weight: .semibold))
                    .multilineTextAlignment(.center)
                    .foregroundStyle(Theme.navy)
            }
            VStack(alignment: .leading, spacing: 12) {
                ForEach(benefits, id: \.self) { benefit in
                    Label {
                        Text(benefit).font(Theme.sans(17))
                    } icon: {
                        Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.navy)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            PrimaryButton(title: "WEITER") {
                model.account.setSubscribed(true)
            }
            .accessibilityHint("Schließt ein simuliertes Plus-Abo ab")
            Button("Login") { showLogin = true }
                .font(Theme.sans(18, weight: .semibold))
                .underline()
                .foregroundStyle(Theme.ink)
                .frame(minHeight: 44)
            Text("Das Angebot kostet \(Formatting.euro(PlusOffer.introMonthlyPrice)) im ersten Monat und danach \(Formatting.euro(PlusOffer.regularMonthlyPrice)) pro Monat. In dieser Test-App wird nichts berechnet.")
                .font(Theme.sans(14))
                .foregroundStyle(Theme.secondaryText)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 28)
        .padding(.vertical, 32)
        .frame(maxWidth: .infinity)
        .background(Theme.paywallGray)
        .accessibilityIdentifier("paywall-\(paywallType.rawValue)")
        .sheet(isPresented: $showLogin) {
            LoginSheet(mode: .login)
        }
    }
}

/// Fades the last visible preview paragraph into the background.
struct PaywallFade: View {
    var body: some View {
        LinearGradient(colors: [.white.opacity(0), .white], startPoint: .top, endPoint: .bottom)
            .frame(height: 90)
            .allowsHitTesting(false)
    }
}
