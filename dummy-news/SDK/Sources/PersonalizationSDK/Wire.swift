import Foundation

// Wire formats of the personalization API (see MockBackend/openapi.yaml).
// Decoding is tolerant: unknown fields are ignored, missing optional fields get defaults.

/// `GET /v1/config` response.
struct RemoteConfig: Codable, Equatable, Sendable {
    static let defaultTTL: TimeInterval = 15 * 60

    var ttlSeconds: TimeInterval
    /// Applies to all slots.
    var minSdkVersion: String?
    var slots: [RemoteSlotConfig]

    init(ttlSeconds: TimeInterval = RemoteConfig.defaultTTL, minSdkVersion: String? = nil, slots: [RemoteSlotConfig]) {
        self.ttlSeconds = ttlSeconds
        self.minSdkVersion = minSdkVersion
        self.slots = slots
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let ttl = (try? c.decodeIfPresent(TimeInterval.self, forKey: .ttlSeconds))
        ttlSeconds = ttl.flatMap { $0 > 0 ? $0 : nil } ?? Self.defaultTTL
        minSdkVersion = (try? c.decodeIfPresent(String.self, forKey: .minSdkVersion))
        // Broken slot entries are skipped instead of failing the whole config.
        let lossy = (try? c.decodeIfPresent([Lossy<RemoteSlotConfig>].self, forKey: .slots))
        slots = lossy?.compactMap(\.value) ?? []
    }

    func slot(_ id: String) -> RemoteSlotConfig? { slots.first { $0.slotId == id } }
}

struct RemoteSlotConfig: Codable, Equatable, Sendable {
    var slotId: String
    var enabled: Bool
    var maxItems: Int?
    /// Opaque backend strategy key; passed through, never interpreted by the SDK.
    var strategy: String?
    var minSdkVersion: String?

    init(slotId: String, enabled: Bool, maxItems: Int? = nil, strategy: String? = nil, minSdkVersion: String? = nil) {
        self.slotId = slotId
        self.enabled = enabled
        self.maxItems = maxItems
        self.strategy = strategy
        self.minSdkVersion = minSdkVersion
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        slotId = try c.decode(String.self, forKey: .slotId)
        enabled = (try? c.decodeIfPresent(Bool.self, forKey: .enabled)) ?? false
        maxItems = (try? c.decodeIfPresent(Int.self, forKey: .maxItems))
        strategy = (try? c.decodeIfPresent(String.self, forKey: .strategy))
        minSdkVersion = (try? c.decodeIfPresent(String.self, forKey: .minSdkVersion))
    }
}

/// Cached config with fetch time.
struct CachedRemoteConfig: Codable, Equatable, Sendable {
    var config: RemoteConfig
    var fetchedAt: Date

    func isValid(at now: Date) -> Bool {
        now.timeIntervalSince(fetchedAt) < config.ttlSeconds && now >= fetchedAt
    }
}

/// `POST /v1/recommendations` request body.
struct RecommendationsRequest: Codable, Equatable, Sendable {
    struct Context: Codable, Equatable, Sendable {
        var pageType: String
        var ressort: String?
        var articleId: String?
    }

    struct User: Codable, Equatable, Sendable {
        var ssoId: String?
        var deviceId: String
    }

    struct Slot: Codable, Equatable, Sendable {
        var slotId: String
        var maxItems: Int
        var plusOnly: Bool
        var strategy: String?
    }

    var clientId: String
    var sdkVersion: String
    var context: Context
    var user: User
    var slots: [Slot]
}

/// `POST /v1/recommendations` response.
struct RecommendationsResponse: Codable, Equatable, Sendable {
    struct Slot: Codable, Equatable, Sendable {
        var slotId: String
        var recommendationId: String
        var articleIds: [String]

        init(slotId: String, recommendationId: String, articleIds: [String]) {
            self.slotId = slotId
            self.recommendationId = recommendationId
            self.articleIds = articleIds
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            slotId = try c.decode(String.self, forKey: .slotId)
            recommendationId = (try? c.decodeIfPresent(String.self, forKey: .recommendationId)) ?? ""
            // Non-string IDs are dropped, the rest is kept.
            let lossy = (try? c.decodeIfPresent([Lossy<String>].self, forKey: .articleIds))
            articleIds = lossy?.compactMap(\.value) ?? []
        }
    }

    var requestId: String?
    var slots: [Slot]

    init(requestId: String?, slots: [Slot]) {
        self.requestId = requestId
        self.slots = slots
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        requestId = (try? c.decodeIfPresent(String.self, forKey: .requestId))
        let lossy = (try? c.decodeIfPresent([Lossy<Slot>].self, forKey: .slots))
        slots = lossy?.compactMap(\.value) ?? []
    }
}

/// One buffered signal on the wire (`POST /v1/events`).
struct WireSignal: Codable, Equatable, Sendable {
    var type: String
    var timestamp: Date
    var ssoId: String?
    var articleId: String?
    var ressort: String?
    var source: String?
    var readPercentage: Int?
    var dwellTimeSeconds: Int?
    var pageType: String?
    var slotId: String?
    var recommendationId: String?
    var articleIds: [String]?

    init(_ signal: Signal, timestamp: Date, ssoId: String?) {
        type = signal.type
        self.timestamp = timestamp
        self.ssoId = ssoId
        switch signal {
        case let .articleOpened(articleId, ressort, source):
            self.articleId = articleId
            self.ressort = ressort
            self.source = source
        case let .articleRead(articleId, readPercentage, dwellTimeSeconds):
            self.articleId = articleId
            self.readPercentage = readPercentage
            self.dwellTimeSeconds = dwellTimeSeconds
        case let .pageView(pageType, ressort):
            self.pageType = pageType
            self.ressort = ressort
        case let .login(ssoId), let .registration(ssoId):
            self.ssoId = ssoId
        case .logout:
            break
        case let .paywallView(articleId):
            self.articleId = articleId
        case let .recommendationImpression(slotId, recommendationId, articleIds):
            self.slotId = slotId
            self.recommendationId = recommendationId
            self.articleIds = articleIds
        case let .recommendationClick(slotId, recommendationId, articleId):
            self.slotId = slotId
            self.recommendationId = recommendationId
            self.articleId = articleId
        }
    }
}

/// `POST /v1/events` request body.
struct EventsBatch: Codable, Equatable, Sendable {
    var clientId: String
    var deviceId: String
    var sdkVersion: String
    var sentAt: Date
    var events: [WireSignal]
}

/// Decodes an element or yields nil instead of failing the surrounding array.
struct Lossy<T: Decodable>: Decodable {
    let value: T?

    init(from decoder: Decoder) throws {
        value = try? T(from: decoder)
    }
}

extension Lossy: Encodable where T: Encodable {
    func encode(to encoder: Encoder) throws {
        try value.encode(to: encoder)
    }
}

extension Lossy: Equatable where T: Equatable {}
extension Lossy: Sendable where T: Sendable {}
