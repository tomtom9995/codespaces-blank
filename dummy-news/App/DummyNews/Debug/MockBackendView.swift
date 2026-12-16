import SwiftUI
import DummyNewsCore
import PersonalizationSDK

/// Edits the mock backend: what developers or the backend control would switch on.
struct MockBackendView: View {
    @Environment(AppModel.self) private var model
    @State private var settings: MockBackendSettings?
    @State private var saved = false

    var body: some View {
        Form {
            if let binding = Binding($settings) {
                Section {
                    Picker("Empfehlungen", selection: binding.failure) {
                        Text("Normal").tag(MockFailure.none)
                        Text("Timeout").tag(MockFailure.timeout)
                        Text("Fehler 500").tag(MockFailure.serverError)
                        Text("Leere Antwort").tag(MockFailure.emptyResponse)
                    }
                    Stepper("Latenz bis \(binding.wrappedValue.latencyMs.upperBound) ms",
                            value: Binding(
                                get: { binding.wrappedValue.latencyMs.upperBound },
                                set: { binding.wrappedValue.latencyMs = min(200, $0)...$0 }
                            ), in: 0...3000, step: 100)
                } header: {
                    Text("Fehler simulieren")
                } footer: {
                    Text("Das SDK wartet höchstens 1,5 s. Bei längerer Latenz kommt der Fallback „timeout“.")
                }

                Section {
                    TextField("leer = keine", text: optionalText(binding.minSdkVersion))
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Stepper("Cache-Dauer \(binding.wrappedValue.ttlSeconds / 60) min",
                            value: binding.ttlSeconds, in: 60...3600, step: 60)
                } header: {
                    Text("Global: minSdkVersion (SDK \(PersonalizationSDK.version))")
                }

                ForEach(binding.slots) { $slot in
                    Section(slot.slotId) {
                        Toggle("Personalisieren", isOn: $slot.enabled)
                        Stepper("maxItems: \(slot.maxItems)", value: $slot.maxItems, in: 0...10)
                        Picker("Strategie", selection: Binding(
                            get: { slot.strategy ?? "affinity" }, set: { slot.strategy = $0 })) {
                            Text("Ressort-Vorlieben").tag("affinity")
                            Text("Neueste zuerst").tag("recency")
                        }
                        TextField("minSdkVersion (leer = keine)", text: optionalText($slot.minSdkVersion))
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    }
                }

                Section {
                    Button("Übernehmen und Startseite neu laden") { Task { await save() } }
                        .font(.headline)
                        .frame(minHeight: 44)
                    Button("Auf Standard zurücksetzen") {
                        settings = PersonalizationBridge.defaultMockSettings
                    }
                }
            } else {
                ProgressView()
            }
        }
        .navigationTitle("Mock-Backend")
        .navigationBarTitleDisplayMode(.inline)
        .task { settings = await PersonalizationSDK.Debug.mockSettings() }
        .alert("Übernommen", isPresented: $saved) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Die Remote-Konfiguration ist geändert. Die Startseite lädt neu.")
        }
    }

    private func save() async {
        guard let settings else { return }
        await PersonalizationSDK.Debug.updateMockSettings(settings)
        model.reloadHome()
        saved = true
    }

    /// Edits an optional string; empty text means nil.
    private func optionalText(_ value: Binding<String?>) -> Binding<String> {
        Binding(get: { value.wrappedValue ?? "" }, set: { value.wrappedValue = $0.isEmpty ? nil : $0 })
    }
}
