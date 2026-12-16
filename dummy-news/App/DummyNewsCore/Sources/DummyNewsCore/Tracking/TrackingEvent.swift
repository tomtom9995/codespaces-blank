import Foundation

/// Names of all analytics events. Raw values are the wire names.
public enum TrackingEventName: String, Codable, CaseIterable, Sendable {
    case pageView = "page_view"
    case paywallView = "paywall_view"
    case articleOpen = "article_open"
    case articleRead = "article_read"
    case login
    case registration
    case logout
}

/// One analytics event with a full data layer snapshot.
public struct TrackingEvent: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let name: TrackingEventName
    public let timestamp: Date
    public let parameters: [String: JSONValue]
    public let dataLayer: DataLayerSnapshot

    public init(id: String = UUID().uuidString, name: TrackingEventName, timestamp: Date,
                parameters: [String: JSONValue], dataLayer: DataLayerSnapshot) {
        self.id = id
        self.name = name
        self.timestamp = timestamp
        self.parameters = parameters
        self.dataLayer = dataLayer
    }

    static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }()

    /// Full payload as pretty JSON.
    public func jsonString() -> String {
        guard let data = try? Self.encoder.encode(self) else { return "{}" }
        return String(decoding: data, as: UTF8.self)
    }

    /// "page_view articleId=faz-0001 source=top7" (parameters sorted).
    public var summary: String {
        let params = parameters.keys.sorted().map { "\($0)=\(parameters[$0] ?? .null)" }
        return ([name.rawValue] + params).joined(separator: " ")
    }
}
