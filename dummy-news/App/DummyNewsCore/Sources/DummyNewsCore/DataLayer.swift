import Foundation
import Observation

public enum PageType: String, Codable, Sendable {
    case home, ressort, article, account
}

public struct PageInfo: Codable, Equatable, Sendable {
    public var type: PageType
    public var name: String
    public var ressort: String?
    public var articleId: String?
    public var isPlus: Bool?

    public static func home() -> PageInfo {
        PageInfo(type: .home, name: "Startseite", ressort: nil, articleId: nil, isPlus: nil)
    }

    public static func ressort(_ ressort: Ressort) -> PageInfo {
        PageInfo(type: .ressort, name: ressort.title, ressort: ressort.rawValue, articleId: nil, isPlus: nil)
    }

    public static func article(_ article: Article) -> PageInfo {
        PageInfo(type: .article, name: article.title, ressort: article.ressort.rawValue,
                 articleId: article.id, isPlus: article.isPlus)
    }

    public static func account() -> PageInfo {
        PageInfo(type: .account, name: "Konto", ressort: nil, articleId: nil, isPlus: nil)
    }
}

public struct UserInfo: Codable, Equatable, Sendable {
    public enum LoginStatus: String, Codable, Sendable { case loggedIn = "logged_in", loggedOut = "logged_out" }
    public enum SubscriptionStatus: String, Codable, Sendable { case active, none }

    public var loginStatus: LoginStatus
    public var ssoId: String?
    public var subscriptionStatus: SubscriptionStatus

    public init(account: AccountState) {
        loginStatus = account.isLoggedIn ? .loggedIn : .loggedOut
        ssoId = account.ssoId
        subscriptionStatus = account.isSubscribed ? .active : .none
    }
}

public struct AppInfo: Codable, Equatable, Sendable {
    public var version: String
    public var build: String
    public var platform: String

    public init(version: String, build: String, platform: String = "ios") {
        self.version = version
        self.build = build
        self.platform = platform
    }

    /// Reads CFBundleShortVersionString / CFBundleVersion.
    public static func from(bundle: Bundle) -> AppInfo {
        AppInfo(
            version: bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.0.0",
            build: bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "0"
        )
    }
}

public struct SessionInfo: Codable, Equatable, Sendable {
    public var id: String
    public var startedAt: Date
}

/// Complete, serializable state of the data layer.
public struct DataLayerSnapshot: Codable, Equatable, Sendable {
    public var page: PageInfo
    public var user: UserInfo
    public var consent: [String: Bool]
    public var app: AppInfo
    public var session: SessionInfo

    /// Pretty JSON with sorted keys and ISO 8601 dates (debug menu, logs, payloads).
    public func jsonString() -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(self) else { return "{}" }
        return String(decoding: data, as: UTF8.self)
    }
}

/// Single source of truth for tracking and SDK. Views report the current page;
/// consent and account changes flow in through observers.
@Observable
public final class DataLayer {
    public private(set) var snapshot: DataLayerSnapshot
    @ObservationIgnored private var pageObservers: [(DataLayerSnapshot) -> Void] = []

    public init(consent: ConsentManager, account: AccountManager, app: AppInfo,
                sessionId: String = UUID().uuidString, now: Date = Date()) {
        snapshot = DataLayerSnapshot(
            page: .home(),
            user: UserInfo(account: account.state),
            consent: consent.state.purposes,
            app: app,
            session: SessionInfo(id: sessionId, startedAt: now)
        )
        // Observers run before other observers registered later (e.g. tracking),
        // so they always see an up-to-date snapshot.
        consent.addObserver { [weak self] state in self?.snapshot.consent = state.purposes }
        account.addObserver { [weak self, weak account] _ in
            guard let account else { return }
            self?.snapshot.user = UserInfo(account: account.state)
        }
    }

    /// Call when a screen becomes visible. Notifies page observers (page_view)
    /// unless `notify` is false (e.g. restoring the page below a closed sheet).
    public func setPage(_ page: PageInfo, notify: Bool = true) {
        snapshot.page = page
        if notify { pageObservers.forEach { $0(snapshot) } }
    }

    public func addPageObserver(_ observer: @escaping (DataLayerSnapshot) -> Void) {
        pageObservers.append(observer)
    }
}
