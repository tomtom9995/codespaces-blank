import SwiftUI
import DummyNewsCore

/// "Ressorts" tab: list of all ressorts, each opens its ressort page.
struct RessortsView: View {
    var body: some View {
        List(Ressort.allCases) { ressort in
            NavigationLink(value: ressort) {
                Label(ressort.title, systemImage: ressort.systemImage)
                    .font(Theme.sans(18))
                    .frame(minHeight: 44)
            }
        }
        .listStyle(.plain)
    }
}
