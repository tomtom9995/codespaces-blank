import Foundation

/// Backend environment. `.mock` answers locally without network.
public enum PersonalizationEnvironment: String, Codable, Sendable {
    case mock, staging, production
}

/// Log verbosity of the SDK.
public enum LogLevel: Int, Comparable, Sendable {
    case debug = 0, info, warning, error, none

    public static func < (lhs: LogLevel, rhs: LogLevel) -> Bool { lhs.rawValue < rhs.rawValue }
}

/// Configuration passed to `PersonalizationSDK.configure`.
public struct PersonalizationConfig: Sendable {
    /// Base URL of the personalization API. `nil` = mock mode.
    public var apiBaseURL: URL?
    /// App identifier of the partner.
    public var clientId: String
    public var environment: PersonalizationEnvironment
    /// Seconds until `recommendations` gives up and returns fallbacks.
    public var timeout: TimeInterval
    public var logLevel: LogLevel
    /// Batch size that triggers sending buffered signals.
    public var batchSize: Int
    /// Seconds between automatic sends of buffered signals.
    public var flushInterval: TimeInterval

    public init(
        apiBaseURL: URL?,
        clientId: String,
        environment: PersonalizationEnvironment,
        timeout: TimeInterval = 1.5,
        logLevel: LogLevel = .warning,
        batchSize: Int = 10,
        flushInterval: TimeInterval = 30
    ) {
        self.apiBaseURL = apiBaseURL
        self.clientId = clientId
        self.environment = environment
        self.timeout = timeout
        self.logLevel = logLevel
        self.batchSize = max(1, batchSize)
        self.flushInterval = max(1, flushInterval)
    }

    /// True when requests are answered by the built-in mock backend.
    public var usesMock: Bool { apiBaseURL == nil || environment == .mock }
}
