import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Receives events that passed the consent check.
public protocol TrackingDestination: AnyObject {
    var name: String { get }
    func send(_ event: TrackingEvent)
}

/// Prints events to the console: one summary line plus the JSON payload.
public final class ConsoleDestination: TrackingDestination {
    public let name = "console"
    private let output: (String) -> Void

    public init(output: @escaping (String) -> Void = { print($0) }) {
        self.output = output
    }

    public func send(_ event: TrackingEvent) {
        output("[Tracking] \(event.summary)\n\(event.jsonString())")
    }
}

/// Collects events in the in-app log. Sends nothing.
public final class DryRunDestination: TrackingDestination {
    public let name = "dry_run"
    public let log: TrackingLog

    public init(log: TrackingLog) {
        self.log = log
    }

    public func send(_ event: TrackingEvent) {
        log.append(event, outcome: .recorded)
    }
}

/// Builds the real HTTP request. Sends it only when an endpoint is configured;
/// otherwise the request is only reported to `requestLog`.
public final class MockHTTPDestination: TrackingDestination {
    public let name = "mock_http"
    public var endpoint: URL?
    private let clientId: String
    private let requestLog: (String) -> Void
    private let transport: (URLRequest) async -> Void

    public init(
        endpoint: URL? = nil,
        clientId: String,
        requestLog: @escaping (String) -> Void = { print($0) },
        transport: @escaping (URLRequest) async -> Void = { request in
            _ = try? await URLSession.shared.data(for: request)
        }
    ) {
        self.endpoint = endpoint
        self.clientId = clientId
        self.requestLog = requestLog
        self.transport = transport
    }

    /// The request that would be sent for `event` to `url`.
    public func makeRequest(for event: TrackingEvent, url: URL) -> URLRequest {
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(clientId, forHTTPHeaderField: "X-Client-Id")
        request.httpBody = try? TrackingEvent.encoder.encode(event)
        return request
    }

    public func send(_ event: TrackingEvent) {
        let target = endpoint ?? URL(string: "https://tracking.invalid/v1/events")
        guard let target else { return }
        let request = makeRequest(for: event, url: target)
        guard endpoint != nil else {
            requestLog("[MockHTTP] not sent (no endpoint): POST \(target.absoluteString) \(event.summary)")
            return
        }
        requestLog("[MockHTTP] POST \(target.absoluteString) \(event.summary)")
        let transport = self.transport
        Task { await transport(request) }
    }
}
