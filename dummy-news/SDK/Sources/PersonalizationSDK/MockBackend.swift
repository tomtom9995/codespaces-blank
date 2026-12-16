import Foundation

/// Article known to the mock backend (the app hands over its catalog, like a content import).
public struct MockCatalogItem: Codable, Hashable, Sendable {
    public let articleId: String
    public let ressort: String
    public let isPlus: Bool
    public let publishedAt: Date

    public init(articleId: String, ressort: String, isPlus: Bool, publishedAt: Date) {
        self.articleId = articleId
        self.ressort = ressort
        self.isPlus = isPlus
        self.publishedAt = publishedAt
    }
}

/// Remote config of one slot as served by the mock backend.
public struct MockSlotSettings: Codable, Hashable, Sendable, Identifiable {
    public var slotId: String
    public var enabled: Bool
    public var maxItems: Int
    /// "affinity" (default: favorite ressorts first) or "recency" (newest first).
    public var strategy: String?
    public var minSdkVersion: String?

    public var id: String { slotId }

    public init(slotId: String, enabled: Bool, maxItems: Int, strategy: String? = "affinity", minSdkVersion: String? = nil) {
        self.slotId = slotId
        self.enabled = enabled
        self.maxItems = maxItems
        self.strategy = strategy
        self.minSdkVersion = minSdkVersion
    }
}

/// Simulated failures of the recommendations endpoint.
public enum MockFailure: String, Codable, CaseIterable, Sendable {
    case none
    /// Answers only after 30 s, so the SDK timeout always hits.
    case timeout
    /// HTTP 500.
    case serverError
    /// HTTP 200 without any article IDs.
    case emptyResponse
}

/// Everything the debug menu can change on the mock backend.
public struct MockBackendSettings: Codable, Equatable, Sendable {
    public var slots: [MockSlotSettings]
    /// Global minimum SDK version (all slots).
    public var minSdkVersion: String?
    public var ttlSeconds: Int
    public var failure: MockFailure
    /// Artificial latency range in milliseconds.
    public var latencyMs: ClosedRange<Int>

    public init(slots: [MockSlotSettings] = [], minSdkVersion: String? = nil, ttlSeconds: Int = 900,
                failure: MockFailure = .none, latencyMs: ClosedRange<Int> = 200...800) {
        self.slots = slots
        self.minSdkVersion = minSdkVersion
        self.ttlSeconds = ttlSeconds
        self.failure = failure
        self.latencyMs = latencyMs
    }
}

/// Reading profile per user key (SSO ID or device ID).
struct MockProfile: Codable, Equatable, Sendable {
    var ressortScores: [String: Double] = [:]
    var openedIds: [String] = []
    var readIds: [String] = []
}

/// Local stand-in for the personalization backend.
actor MockBackend {
    private(set) var settings: MockBackendSettings
    private(set) var catalog: [MockCatalogItem] = []
    private(set) var profiles: [String: MockProfile] = [:]
    private let storage: SDKStorage?

    private struct Persisted: Codable {
        var settings: MockBackendSettings
        var profiles: [String: MockProfile]
    }

    init(storage: SDKStorage?, defaults: MockBackendSettings = MockBackendSettings()) {
        self.storage = storage
        let persisted = storage?.value(Persisted.self, forKey: StorageKey.mockBackend)
        settings = persisted?.settings ?? defaults
        profiles = persisted?.profiles ?? [:]
    }

    func update(_ settings: MockBackendSettings) {
        self.settings = settings
        persist()
    }

    /// Installs slots only if none are configured yet (first start).
    func seedSlotsIfEmpty(_ slots: [MockSlotSettings]) {
        guard settings.slots.isEmpty else { return }
        settings.slots = slots
        persist()
    }

    func setCatalog(_ items: [MockCatalogItem]) {
        catalog = items.sorted { $0.publishedAt > $1.publishedAt }
    }

    func profile(for key: String) -> MockProfile { profiles[key] ?? MockProfile() }

    func reset(defaults: MockBackendSettings) {
        settings = defaults
        profiles = [:]
        persist()
    }

    private func persist() {
        storage?.setValue(Persisted(settings: settings, profiles: profiles), forKey: StorageKey.mockBackend)
    }

    // MARK: Request handling

    func handle(_ request: TransportRequest) async -> TransportResponse {
        guard request.headers["X-SDK-Version"] != nil, request.headers["X-SDK-Platform"] != nil else {
            return Self.json(400, ["error": "missing SDK headers"])
        }
        switch (request.method, request.path) {
        case ("GET", "/v1/config"):
            await sleepLatency()
            return config()
        case ("POST", "/v1/recommendations"):
            return await recommendations(request.body)
        case ("POST", "/v1/events"):
            return events(request.body)
        default:
            return Self.json(404, ["error": "not found"])
        }
    }

    private func config() -> TransportResponse {
        let remote = RemoteConfig(
            ttlSeconds: TimeInterval(settings.ttlSeconds),
            minSdkVersion: settings.minSdkVersion,
            slots: settings.slots.map {
                RemoteSlotConfig(slotId: $0.slotId, enabled: $0.enabled, maxItems: $0.maxItems,
                                 strategy: $0.strategy, minSdkVersion: $0.minSdkVersion)
            }
        )
        return Self.encoded(200, remote)
    }

    private func recommendations(_ body: Data?) async -> TransportResponse {
        switch settings.failure {
        case .timeout:
            try? await Task.sleep(nanoseconds: 30_000_000_000)
            return Self.json(504, ["error": "gateway timeout"])
        case .serverError:
            await sleepLatency()
            return Self.json(500, ["error": "simulated server error"])
        case .emptyResponse:
            await sleepLatency()
            return Self.encoded(200, RecommendationsResponse(requestId: "req-empty", slots: []))
        case .none:
            await sleepLatency()
        }
        guard let body, let request = try? JSONDecoder.sdk.decode(RecommendationsRequest.self, from: body) else {
            return Self.json(400, ["error": "invalid body"])
        }
        let userKey = request.user.ssoId ?? request.user.deviceId
        let profile = profile(for: userKey)
        var used = Set<String>()
        var slots: [RecommendationsResponse.Slot] = []
        for slot in request.slots {
            let ids = Self.pick(slot: slot, catalog: catalog, profile: profile, userKey: userKey, excluding: used)
            used.formUnion(ids)
            let recommendationId = "rec-\(slot.slotId)-" + Self.hex(Self.fnv1a(userKey + slot.slotId + ids.joined()))
            slots.append(.init(slotId: slot.slotId, recommendationId: recommendationId, articleIds: ids))
        }
        let requestId = "req-" + Self.hex(Self.fnv1a(userKey + String(slots.count)))
        return Self.encoded(200, RecommendationsResponse(requestId: requestId, slots: slots))
    }

    private func events(_ body: Data?) -> TransportResponse {
        guard let body, let batch = try? JSONDecoder.sdk.decode(EventsBatch.self, from: body) else {
            return Self.json(400, ["error": "invalid body"])
        }
        let ressortOf = Dictionary(catalog.map { ($0.articleId, $0.ressort) }, uniquingKeysWith: { a, _ in a })
        for event in batch.events {
            let key = event.ssoId ?? batch.deviceId
            var profile = profiles[key] ?? MockProfile()
            switch event.type {
            case "article_opened":
                if let ressort = event.ressort ?? event.articleId.flatMap({ ressortOf[$0] }) {
                    profile.ressortScores[ressort, default: 0] += 1
                }
                if let id = event.articleId, !profile.openedIds.contains(id) { profile.openedIds.append(id) }
            case "article_read":
                if let id = event.articleId {
                    if let ressort = ressortOf[id] { profile.ressortScores[ressort, default: 0] += 2 }
                    if !profile.readIds.contains(id) { profile.readIds.append(id) }
                }
            default:
                break
            }
            profiles[key] = profile
        }
        persist()
        return Self.json(202, ["accepted": "\(batch.events.count)"])
    }

    /// Deterministic pick: favorite ressorts (or recency) plus a small user-specific jitter.
    static func pick(slot: RecommendationsRequest.Slot, catalog: [MockCatalogItem], profile: MockProfile,
                     userKey: String, excluding used: Set<String>) -> [String] {
        let read = Set(profile.readIds)
        let candidates = catalog.filter { (!slot.plusOnly || $0.isPlus) && !read.contains($0.articleId) && !used.contains($0.articleId) }
        guard !candidates.isEmpty, slot.maxItems > 0 else { return [] }
        let maxScore = profile.ressortScores.values.max() ?? 0
        let count = Double(candidates.count)
        let scored = candidates.enumerated().map { index, item -> (String, Double) in
            let recency = 1 - Double(index) / count
            let jitter = Double(fnv1a(userKey + item.articleId) % 1000) / 1000 * 0.3
            if slot.strategy == "recency" { return (item.articleId, recency) }
            let affinity = maxScore > 0 ? (profile.ressortScores[item.ressort] ?? 0) / maxScore : 0
            return (item.articleId, affinity * 2 + recency + jitter)
        }
        return scored.sorted { $0.1 != $1.1 ? $0.1 > $1.1 : $0.0 < $1.0 }.prefix(slot.maxItems).map(\.0)
    }

    private func sleepLatency() async {
        let range = settings.latencyMs
        guard range.upperBound > 0 else { return }
        let ms = Int.random(in: max(0, range.lowerBound)...range.upperBound)
        try? await Task.sleep(nanoseconds: UInt64(ms) * 1_000_000)
    }

    static func fnv1a(_ text: String) -> UInt64 {
        var hash: UInt64 = 0xcbf2_9ce4_8422_2325
        for byte in text.utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 0x0000_0100_0000_01b3
        }
        return hash
    }

    static func hex(_ value: UInt64) -> String {
        let text = String(value, radix: 16)
        return String(repeating: "0", count: max(0, 16 - text.count)) + text
    }

    static func encoded<T: Encodable>(_ status: Int, _ value: T) -> TransportResponse {
        TransportResponse(statusCode: status, body: (try? JSONEncoder.sdk.encode(value)) ?? Data())
    }

    static func json(_ status: Int, _ value: [String: String]) -> TransportResponse {
        encoded(status, value)
    }
}

/// Transport that answers from the in-process mock backend.
struct MockTransport: Transport {
    let backend: MockBackend

    func send(_ request: TransportRequest) async throws -> TransportResponse {
        let response = await backend.handle(request)
        try Task.checkCancellation()
        return response
    }
}
