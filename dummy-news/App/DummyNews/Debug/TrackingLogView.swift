import SwiftUI
import DummyNewsCore

/// Dry-run tracking log: every event with time, outcome and full payload.
struct TrackingLogView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        List {
            Section {
                LabeledContent("Analyse-Einwilligung", value: model.tracking.hasConsent ? "erteilt" : "fehlt")
            } footer: {
                Text("Ohne Einwilligung „Analyse“ werden Events verworfen und hier rot markiert.")
            }
            Section("Events (neueste zuerst)") {
                if model.trackingLog.entries.isEmpty {
                    Text("Noch keine Events.").foregroundStyle(Theme.secondaryText)
                }
                ForEach(model.trackingLog.entries) { entry in
                    NavigationLink {
                        PayloadView(title: entry.event.name.rawValue, json: entry.event.jsonString())
                    } label: {
                        TrackingLogRow(entry: entry)
                    }
                }
            }
        }
        .navigationTitle("Tracking-Log")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Leeren") { model.trackingLog.clear() }
            }
        }
    }
}

struct TrackingLogRow: View {
    let entry: TrackingLog.Entry

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(entry.event.name.rawValue).font(.system(size: 15, weight: .semibold, design: .monospaced))
                Spacer()
                Text(entry.event.timestamp, format: .dateTime.hour().minute().second())
                    .font(.system(size: 12, design: .monospaced))
                    .foregroundStyle(Theme.secondaryText)
            }
            Text(entry.event.summary)
                .font(.system(size: 12, design: .monospaced))
                .foregroundStyle(Theme.secondaryText)
                .lineLimit(2)
            if case .dropped(let reason) = entry.outcome {
                Text("verworfen: \(reason)")
                    .font(.system(size: 12, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.red)
            }
        }
        .padding(.vertical, 2)
    }
}

/// Full JSON payload with copy/share.
struct PayloadView: View {
    let title: String
    let json: String

    var body: some View {
        ScrollView {
            Text(json)
                .font(.system(size: 12, design: .monospaced))
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding()
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                ShareLink(item: json) { Image(systemName: "square.and.arrow.up") }
                    .accessibilityLabel("Teilen")
            }
        }
    }
}
