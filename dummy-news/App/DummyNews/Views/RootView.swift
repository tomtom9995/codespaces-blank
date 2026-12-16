import SwiftUI
import DummyNewsCore

/// App shell: header, content of the selected tab, floating tab bar.
struct RootView: View {
    @Environment(AppModel.self) private var model
    @State private var selectedTab: AppTab = .start
    @State private var showMenu = false
    @State private var showProfile = false
    @State private var showDebug = false
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            VStack(spacing: 0) {
                HeaderBar(onMenu: { showMenu = true }, onProfile: { showProfile = true }, onSecretTap: { showDebug = true })
                content
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .bottom) {
                FloatingTabBar(selection: $selectedTab)
            }
            .navigationDestination(for: ArticleRoute.self) { route in
                ArticleView(route: route)
            }
            .navigationDestination(for: Ressort.self) { ressort in
                RessortPageView(ressort: ressort)
            }
        }
        .sheet(isPresented: consentBannerBinding) {
            ConsentBannerView()
        }
        .tint(Theme.ink)
        .sheet(isPresented: $showMenu) {
            MenuSheet(
                onSelect: { ressort in
                    showMenu = false
                    path = NavigationPath()
                    selectedTab = .start
                    if let ressort { path.append(ressort) }
                },
                onOpenArticle: { route in
                    showMenu = false
                    path.append(route)
                }
            )
        }
        .sheet(isPresented: $showProfile) {
            NavigationStack { AccountView(isSheet: true) }
        }
        .sheet(isPresented: $showDebug) {
            DebugMenuView()
        }
    }

    /// Shown while no consent decision exists; closes itself once decided.
    private var consentBannerBinding: Binding<Bool> {
        Binding(get: { model.consent.needsBanner }, set: { _ in })
    }

    @ViewBuilder
    private var content: some View {
        switch selectedTab {
        case .start: HomeView(path: $path)
        case .ressorts: RessortsView()
        case .konto: AccountView()
        }
    }
}

/// Top bar: round menu button, app wordmark, round profile button.
struct HeaderBar: View {
    var onMenu: () -> Void
    var onProfile: () -> Void
    /// Easter egg: five taps on the wordmark open the debug menu.
    var onSecretTap: () -> Void

    var body: some View {
        HStack {
            CircleIconButton(systemImage: "line.3.horizontal", label: "Menü", action: onMenu)
            Spacer()
            Text("Dummy News")
                .font(Theme.serif(28, weight: .bold))
                .foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.isHeader)
                .onTapGesture(count: 5, perform: onSecretTap)
            Spacer()
            CircleIconButton(systemImage: "person", label: "Profil", action: onProfile)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(Color.white)
        .overlay(alignment: .bottom) { Theme.hairline.frame(height: 1) }
    }
}

struct CircleIconButton: View {
    var systemImage: String
    var label: String
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: 18, weight: .regular))
                .foregroundStyle(Theme.ink)
                .frame(width: 48, height: 48)
                .background(Circle().fill(Color.white))
                .overlay(Circle().stroke(Theme.hairline, lineWidth: 1))
                .shadow(color: .black.opacity(0.06), radius: 4, y: 1)
        }
        .accessibilityLabel(label)
    }
}

/// Floating, rounded bottom bar with material background.
struct FloatingTabBar: View {
    @Binding var selection: AppTab

    var body: some View {
        HStack(spacing: 4) {
            ForEach(AppTab.allCases) { tab in
                Button {
                    selection = tab
                } label: {
                    VStack(spacing: 2) {
                        Image(systemName: selection == tab ? tab.systemImage + ".fill" : tab.systemImage)
                            .font(.system(size: 20))
                        Text(tab.title)
                            .font(Theme.sans(12, weight: .semibold))
                    }
                    .foregroundStyle(Theme.ink)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .background(
                        Capsule().fill(selection == tab ? Color.black.opacity(0.07) : Color.clear)
                    )
                }
                .accessibilityAddTraits(selection == tab ? .isSelected : [])
            }
        }
        .padding(6)
        .background(Capsule().fill(.ultraThinMaterial))
        .overlay(Capsule().stroke(Color.white.opacity(0.6), lineWidth: 1))
        .shadow(color: .black.opacity(0.12), radius: 12, y: 4)
        .padding(.horizontal, 24)
        .padding(.bottom, 4)
    }
}

#Preview {
    RootView()
        .environment(AppModel(store: ArticleStore.load(), storage: InMemoryStore()))
}
