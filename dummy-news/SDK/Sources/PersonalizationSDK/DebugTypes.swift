import Foundation

/// One request/response pair, for the debug menu.
public struct NetworkLogEntry: Identifiable, Sendable {
    public let id: String
    public let date: Date
    public let method: String
    public let path: String
    public let requestHeaders: [String: String]
    public let requestBody: String?
    public let statusCode: Int?
    public let responseBody: String?
    public let durationMs: Int
    public let error: String?
}

/// What happened to a signal passed to `track`.
public enum SignalStatus: String, Sendable {
    case buffered
    case droppedConsentMissing
    case droppedAnalyticsConsentMissing
    case droppedNotConfigured
}

/// One `track` call, for the debug menu.
public struct SignalLogEntry: Identifiable, Sendable {
    public let id: String
    public let date: Date
    public let type: String
    public let payload: String
    public let status: SignalStatus
}

/// Snapshot of the SDK state, for the debug menu.
public struct SDKDebugState: Sendable {
    public let isConfigured: Bool
    public let usesMock: Bool
    public let personalizationConsent: Bool
    public let analyticsConsent: Bool
    public let deviceId: String?
    public let ssoId: String?
    public let registeredSlots: [SlotDefinition]
    public let bufferedSignals: Int
    public let configFetchedAt: Date?
    public let configValidUntil: Date?
}
