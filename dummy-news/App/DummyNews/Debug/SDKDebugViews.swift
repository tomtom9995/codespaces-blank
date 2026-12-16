import SwiftUI
import DummyNewsCore
import PersonalizationSDK

/// Live SDK state, refreshed every second.
struct SDKStateView: View {
    @State private var state: SDKDebugState?
    @State private var profile: [String: Double] = [:]

    var body: some View {
        List {
            if let state {
                Section("Status") {
                    LabeledContent("Konfiguriert", value: state.isConfigured ? "ja" : "nein")
                    LabeledContent("Modus", value: state.usesMock ? "Mock" : "Netzwerk")
                    LabeledContent("Consent Personalisierung", value: state.personalizationConsent ? "ja" : "nein")
                    LabeledContent("Consent Analyse", value: state.analyticsConsent ? "ja" : "nein")
                    LabeledContent("Gepufferte Signale", value: "\(state.bufferedSignals)")
                }
                Section("Identität") {
                    monoRow("Geräte-ID", state.deviceId ?? "keine (ohne Consent)")
                    monoRow("SSO-ID", state.ssoId ?? "nicht angemeldet")
                }
                Section("Remote-Konfiguration") {
                    LabeledContent("Geladen", value: state.configFetchedAt.map(timeText) ?? "noch nicht")
                    LabeledContent("Gültig bis", value: state.configValidUntil.map(timeText) ?? "–")
                    Button("Cache leeren") { Task { await PersonalizationSDK.Debug.invalidateRemoteConfig() } }
                }
                Section("Registrierte Slots") {
                    ForEach(state.registeredSlots, id: \.id) { slot in
                        LabeledContent(slot.id, value: "\(slot.capacity) Artikel\(slot.plusOnly ? ", nur Plus" : "")")
                    }
                }
                Section {
                    if profile.isEmpty { Text("Noch keine Lese-Signale.").foregroundStyle(Theme.secondaryText) }
                    ForEach(profile.sorted { $0.value > $1.value }, id: \.key) { entry in
                        LabeledContent(entry.key, value: String(format: "%.0f", entry.value))
                    }
                } header: {
                    Text("Profil im Mock-Backend")
                } footer: {
                    Text("Geöffnet +1, gelesen +2 je Ressort. Mehr Punkte = mehr Artikel aus dem Ressort.")
                }
                Section {
                    Button("Signale jetzt senden") { Task { await PersonalizationSDK.flush() } }
                }
            } else {
                ProgressView()
            }
        }
        .navigationTitle("SDK-Zustand")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            while !Task.isCancelled {
                state = await PersonalizationSDK.Debug.state()
                profile = await PersonalizationSDK.Debug.mockProfile()
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }

    private func monoRow(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(Theme.sans(14)).foregroundStyle(Theme.secondaryText)
            Text(value).font(.system(size: 13, design: .monospaced)).textSelection(.enabled)
        }
    }

    private func timeText(_ date: Date) -> String {
        date.formatted(date: .omitted, time: .standard)
    }
}

/// Every `track` call with its outcome (buffered or dropped).
struct SDKSignalLogView: View {
    @State private var entries: [SignalLogEntry] = []

    var body: some View {
        List {
            if entries.isEmpty { Text("Noch keine Signale.").foregroundStyle(Theme.secondaryText) }
            ForEach(entries) { entry in
                NavigationLink {
                    PayloadView(title: entry.type, json: prettyJSON(entry.payload))
                } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack {
                            Text(entry.type).font(.system(size: 15, weight: .semibold, design: .monospaced))
                            Spacer()
                            Text(entry.date, format: .dateTime.hour().minute().second())
                                .font(.system(size: 12, design: .monospaced))
                                .foregroundStyle(Theme.secondaryText)
                        }
                        Text(entry.status.rawValue)
                            .font(.system(size: 12, weight: .semibold, design: .monospaced))
                            .foregroundStyle(entry.status == .buffered ? Color.green : Color.red)
                    }
                }
            }
        }
        .navigationTitle("SDK-Signale")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            while !Task.isCancelled {
                entries = await PersonalizationSDK.Debug.signalLog()
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }
}

/// Last SDK requests and responses with payloads.
struct NetworkLogView: View {
    @State private var entries: [NetworkLogEntry] = []

    var body: some View {
        List {
            if entries.isEmpty { Text("Noch keine Requests.").foregroundStyle(Theme.secondaryText) }
            ForEach(entries) { entry in
                NavigationLink {
                    NetworkEntryView(entry: entry)
                } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        Text("\(entry.method) \(entry.path)")
                            .font(.system(size: 14, weight: .semibold, design: .monospaced))
                            .lineLimit(1)
                        HStack {
                            Text(entry.statusCode.map { "HTTP \($0)" } ?? (entry.error ?? "Fehler"))
                                .foregroundStyle(isOK(entry) ? Color.green : Color.red)
                            Text("\(entry.durationMs) ms")
                            Spacer()
                            Text(entry.date, format: .dateTime.hour().minute().second())
                        }
                        .font(.system(size: 12, design: .monospaced))
                    }
                }
            }
        }
        .navigationTitle("SDK-Netzwerk")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            while !Task.isCancelled {
                entries = await PersonalizationSDK.Debug.networkLog()
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }

    private func isOK(_ entry: NetworkLogEntry) -> Bool {
        entry.statusCode.map { (200..<300).contains($0) } ?? false
    }
}

struct NetworkEntryView: View {
    let entry: NetworkLogEntry

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                block("Request", requestText)
                if let body = entry.requestBody { block("Request-Body", prettyJSON(body)) }
                block("Antwort", entry.statusCode.map { "HTTP \($0) in \(entry.durationMs) ms" } ?? (entry.error ?? "keine"))
                if let body = entry.responseBody { block("Response-Body", prettyJSON(body)) }
            }
            .padding()
        }
        .navigationTitle(entry.path)
        .navigationBarTitleDisplayMode(.inline)
    }

    private var requestText: String {
        let headers: [String] = entry.requestHeaders.keys.sorted().map { key in
            "\(key): \(entry.requestHeaders[key] ?? "")"
        }
        return ([entry.method + " " + entry.path] + headers).joined(separator: "\n")
    }

    private func block(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(Theme.sans(15, weight: .semibold))
            Text(text)
                .font(.system(size: 12, design: .monospaced))
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(10)
                .background(RoundedRectangle(cornerRadius: 6).fill(Theme.paywallGray))
        }
    }
}

/// Pretty-prints a JSON string; returns the input unchanged if it is not JSON.
func prettyJSON(_ text: String) -> String {
    guard let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)),
          let data = try? JSONSerialization.data(withJSONObject: object, options: [.prettyPrinted, .sortedKeys]) else {
        return text
    }
    return String(decoding: data, as: UTF8.self)
}
