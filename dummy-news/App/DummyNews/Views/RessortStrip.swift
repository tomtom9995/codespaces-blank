import SwiftUI
import DummyNewsCore

/// Horizontally scrolling section strip below the header ("Startseite", ressorts).
struct RessortStrip: View {
    /// nil = home page selected.
    var selected: Ressort?
    var onSelect: (Ressort?) -> Void

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 22) {
                item(title: "Startseite", isSelected: selected == nil) { onSelect(nil) }
                ForEach(Ressort.allCases) { ressort in
                    item(title: ressort.title, isSelected: selected == ressort) { onSelect(ressort) }
                }
            }
            .padding(.horizontal, Theme.margin)
        }
        .frame(height: 48)
        .background(Color.white)
        .overlay(alignment: .bottom) { Theme.hairline.frame(height: 1) }
    }

    private func item(title: String, isSelected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(Theme.sans(17, weight: isSelected ? .bold : .regular))
                .foregroundStyle(Theme.ink)
                .frame(minHeight: 44)
        }
    }
}
