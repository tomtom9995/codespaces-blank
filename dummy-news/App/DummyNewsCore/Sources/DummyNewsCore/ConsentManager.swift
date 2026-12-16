import Foundation
import Observation

/// Consent purposes. `necessary` is always granted.
public enum ConsentPurpose: String, CaseIterable, Codable, Sendable {
    case necessary, analytics, personalization

    public var title: String {
        switch self {
        case .necessary: "Notwendig"
        case .analytics: "Analyse"
        case .personalization: "Personalisierung"
        }
    }

    public var explanation: String {
        switch self {
        case .necessary: "Für Anmeldung, Abo und deine Einstellungen. Immer aktiv."
        case .analytics: "Wir messen, welche Seiten und Artikel genutzt werden."
        case .personalization: "Wir passen die Startseite an deine Interessen an."
        }
    }
}

/// Persisted consent decision.
public struct ConsentState: Codable, Equatable, Sendable {
    public var analytics: Bool
    public var personalization: Bool
    /// nil until the user made a choice in the banner.
    public var decidedAt: Date?

    public static let undecided = ConsentState(analytics: false, personalization: false, decidedAt: nil)

    public init(analytics: Bool, personalization: Bool, decidedAt: Date?) {
        self.analytics = analytics
        self.personalization = personalization
        self.decidedAt = decidedAt
    }

    public var hasDecided: Bool { decidedAt != nil }

    public func isGranted(_ purpose: ConsentPurpose) -> Bool {
        switch purpose {
        case .necessary: true
        case .analytics: analytics
        case .personalization: personalization
        }
    }

    /// Purpose -> granted, for data layer and logs.
    public var purposes: [String: Bool] {
        Dictionary(uniqueKeysWithValues: ConsentPurpose.allCases.map { ($0.rawValue, isGranted($0)) })
    }
}

/// Central, observable consent state. Tracking and SDK read from here.
@Observable
public final class ConsentManager {
    public static let storageKey = "consent.state"

    public private(set) var state: ConsentState
    @ObservationIgnored private let store: KeyValueStore
    @ObservationIgnored private let now: () -> Date
    @ObservationIgnored private var observers: [(ConsentState) -> Void] = []

    public init(store: KeyValueStore, now: @escaping () -> Date = Date.init) {
        self.store = store
        self.now = now
        self.state = store.value(ConsentState.self, forKey: Self.storageKey) ?? .undecided
    }

    /// Banner must be shown while no decision exists.
    public var needsBanner: Bool { !state.hasDecided }

    public func isGranted(_ purpose: ConsentPurpose) -> Bool { state.isGranted(purpose) }

    public func acceptAll() { save(analytics: true, personalization: true) }

    public func rejectAll() { save(analytics: false, personalization: false) }

    public func save(analytics: Bool, personalization: Bool) {
        update(ConsentState(analytics: analytics, personalization: personalization, decidedAt: now()))
    }

    /// Forget the decision; the banner appears again.
    public func reset() { update(.undecided) }

    /// Called with the new state on every change (not on registration).
    public func addObserver(_ observer: @escaping (ConsentState) -> Void) {
        observers.append(observer)
    }

    private func update(_ newState: ConsentState) {
        state = newState
        store.setValue(newState.hasDecided ? newState : nil, forKey: Self.storageKey)
        observers.forEach { $0(newState) }
    }
}
