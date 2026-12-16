import SwiftUI
import DummyNewsCore
import PersonalizationSDK

/// Hidden debug menu (5× tap on the app title).
struct DebugMenuView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var confirmWipe = false
    @State private var notice: String?

    var body: some View {
        @Bindable var model = model
        NavigationStack {
            List {
                Section {
                    Toggle("Flächen markieren („P“ / Fallback)", isOn: $model.showDebugBadges)
                        .frame(minHeight: 44)
                    Picker("Paywall-Typ", selection: $model.paywallType) {
                        ForEach(PaywallType.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }
                    Stepper("Gelesen ab \(model.readDefinition.minReadPercentage) %",
                            value: $model.readDefinition.minReadPercentage, in: 10...100, step: 5)
                    Stepper("Gelesen ab \(model.readDefinition.minDwellTimeSeconds) s",
                            value: $model.readDefinition.minDwellTimeSeconds, in: 0...120, step: 5)
                } header: {
                    Text("Anzeige und Regeln")
                } footer: {
                    Text("„metered“ verhält sich in dieser Version wie „hard“.")
                }

                Section("Personalisierung") {
                    NavigationLink("Mock-Backend steuern") { MockBackendView() }
                    NavigationLink("SDK-Zustand") { SDKStateView() }
                    Button("Startseite neu laden") {
                        model.reloadHome()
                        notice = "Startseite wird neu geladen."
                    }
                }

                Section("Live-Daten") {
                    NavigationLink("Data Layer") { DataLayerDebugView() }
                    NavigationLink("Tracking-Log (Dry Run)") { TrackingLogView() }
                    NavigationLink("SDK-Signale") { SDKSignalLogView() }
                    NavigationLink("SDK-Requests und -Responses") { NetworkLogView() }
                }

                Section("Zurücksetzen") {
                    Button("Consent zurücksetzen") {
                        model.consent.reset()
                        dismiss()
                    }
                    Button("Geräte-ID zurücksetzen") {
                        Task {
                            await PersonalizationSDK.Debug.resetDeviceId()
                            notice = "Neue Geräte-ID erzeugt."
                        }
                    }
                    Button("Alle lokalen Daten löschen", role: .destructive) { confirmWipe = true }
                }

                Section {
                    LabeledContent("SDK-Version", value: PersonalizationSDK.version)
                    LabeledContent("App", value: "\(model.dataLayer.snapshot.app.version) (\(model.dataLayer.snapshot.app.build))")
                }
            }
            .navigationTitle("Debug")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Fertig") { dismiss() }
                }
            }
            .confirmationDialog("Alle lokalen Daten löschen?", isPresented: $confirmWipe, titleVisibility: .visible) {
                Button("Löschen", role: .destructive) {
                    Task {
                        await model.resetAllLocalData()
                        dismiss()
                    }
                }
            } message: {
                Text("Löscht Consent, Anmeldung, Abo, Tracking-Log und alle SDK-Daten inklusive Mock-Backend.")
            }
            .alert(notice ?? "", isPresented: Binding(get: { notice != nil }, set: { if !$0 { notice = nil } })) {
                Button("OK", role: .cancel) {}
            }
        }
        .onDisappear { model.reloadHome() }
    }
}

/// Live JSON view of the data layer snapshot.
struct DataLayerDebugView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        PayloadView(title: "Data Layer", json: model.dataLayer.snapshot.jsonString())
    }
}
