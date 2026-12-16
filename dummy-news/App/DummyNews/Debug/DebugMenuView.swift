import SwiftUI
import DummyNewsCore

/// Hidden debug menu (5× tap on the app title). Extended in step 4.3.
struct DebugMenuView: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Zustand") {
                    NavigationLink("Data Layer") { DataLayerDebugView() }
                        .frame(minHeight: 44)
                }
                Section("Tracking (Dry Run)") {
                    NavigationLink("Tracking-Log") { TrackingLogView() }
                        .frame(minHeight: 44)
                }
            }
            .navigationTitle("Debug")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Fertig") { dismiss() }
                }
            }
        }
    }
}

/// Live JSON view of the data layer snapshot.
struct DataLayerDebugView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        ScrollView {
            Text(model.dataLayer.snapshot.jsonString())
                .font(.system(size: 13, design: .monospaced))
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding()
        }
        .navigationTitle("Data Layer")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                ShareLink(item: model.dataLayer.snapshot.jsonString()) {
                    Image(systemName: "square.and.arrow.up")
                }
                .accessibilityLabel("Data Layer teilen")
            }
        }
    }
}
