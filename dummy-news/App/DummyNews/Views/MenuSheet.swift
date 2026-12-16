import SwiftUI
import DummyNewsCore

/// Menu sheet opened from the header. Search follows in step 1.3c.
struct MenuSheet: View {
    var onSelect: (Ressort) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                ForEach(Ressort.allCases) { ressort in
                    Button(ressort.title) { onSelect(ressort) }
                        .font(Theme.sans(18))
                        .foregroundStyle(Theme.ink)
                        .frame(minHeight: 44)
                }
            }
            .listStyle(.plain)
            .navigationTitle("Dummy News")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Schließen")
                }
            }
        }
        .presentationDragIndicator(.visible)
    }
}
