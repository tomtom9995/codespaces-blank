import Foundation
import Observation

/// Persisted fake account state.
public struct AccountState: Codable, Equatable, Sendable {
    public var email: String?
    public var ssoId: String?
    public var isSubscribed: Bool

    public static let loggedOut = AccountState(email: nil, ssoId: nil, isSubscribed: false)

    public init(email: String?, ssoId: String?, isSubscribed: Bool) {
        self.email = email
        self.ssoId = ssoId
        self.isSubscribed = isSubscribed
    }

    public var isLoggedIn: Bool { ssoId != nil }
}

/// Account changes that tracking and SDK react to.
public enum AccountEvent: Equatable, Sendable {
    case login(ssoId: String)
    case registration(ssoId: String)
    case logout
    case subscriptionChanged(isSubscribed: Bool)
}

/// Validation errors as codes; texts are produced in the UI layer.
public enum AccountError: Error, Equatable, Sendable {
    case invalidEmail
    case emptyPassword
    case passwordTooShort(minimum: Int)
}

/// Fake login, registration and subscription. Accepts any valid-looking credentials.
@Observable
public final class AccountManager {
    public static let storageKey = "account.state"
    public static let minimumPasswordLength = 6

    public private(set) var state: AccountState
    @ObservationIgnored private let store: KeyValueStore
    @ObservationIgnored private var observers: [(AccountEvent) -> Void] = []

    public init(store: KeyValueStore) {
        self.store = store
        self.state = store.value(AccountState.self, forKey: Self.storageKey) ?? .loggedOut
    }

    public func login(email: String, password: String) throws {
        let email = try Self.validated(email: email)
        guard !password.isEmpty else { throw AccountError.emptyPassword }
        let ssoId = Self.ssoId(for: email)
        update(AccountState(email: email, ssoId: ssoId, isSubscribed: state.isSubscribed), event: .login(ssoId: ssoId))
    }

    public func register(email: String, password: String) throws {
        let email = try Self.validated(email: email)
        guard password.count >= Self.minimumPasswordLength else {
            throw AccountError.passwordTooShort(minimum: Self.minimumPasswordLength)
        }
        let ssoId = Self.ssoId(for: email)
        update(AccountState(email: email, ssoId: ssoId, isSubscribed: state.isSubscribed), event: .registration(ssoId: ssoId))
    }

    /// Resets SSO ID and subscription.
    public func logout() {
        update(.loggedOut, event: .logout)
    }

    public func setSubscribed(_ isSubscribed: Bool) {
        guard isSubscribed != state.isSubscribed else { return }
        var newState = state
        newState.isSubscribed = isSubscribed
        update(newState, event: .subscriptionChanged(isSubscribed: isSubscribed))
    }

    public func addObserver(_ observer: @escaping (AccountEvent) -> Void) {
        observers.append(observer)
    }

    /// Deterministic SSO ID: `sso-` + FNV-1a 64-bit hash (hex) of the normalized email.
    public static func ssoId(for email: String) -> String {
        var hash: UInt64 = 0xcbf2_9ce4_8422_2325
        for byte in normalize(email).utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 0x0000_0100_0000_01b3
        }
        let hex = String(hash, radix: 16)
        return "sso-" + String(repeating: "0", count: 16 - hex.count) + hex
    }

    static func normalize(_ email: String) -> String {
        email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    }

    static func validated(email: String) throws -> String {
        let normalized = normalize(email)
        let parts = normalized.split(separator: "@", omittingEmptySubsequences: false)
        guard parts.count == 2, !parts[0].isEmpty, parts[1].contains("."),
              !parts[1].hasPrefix("."), !parts[1].hasSuffix("."), !normalized.contains(" ") else {
            throw AccountError.invalidEmail
        }
        return normalized
    }

    private func update(_ newState: AccountState, event: AccountEvent) {
        state = newState
        store.setValue(newState, forKey: Self.storageKey)
        observers.forEach { $0(event) }
    }
}
