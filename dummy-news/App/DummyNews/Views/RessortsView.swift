import SwiftUI
import DummyNewsCore

/// List of all ressorts. Ressort pages follow in step 1.3b.
struct RessortsView: View {
    var body: some View {
        List(Ressort.allCases) { ressort in
            Text(ressort.title)
                .font(Theme.sans(18))
                .frame(minHeight: 44)
        }
        .listStyle(.plain)
    }
}
