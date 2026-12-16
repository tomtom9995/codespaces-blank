import Foundation
import XCTest
@testable import PersonalizationSDK

enum Fixtures {
    static let slots = [
        SlotDefinition(id: "top7", capacity: 7, plusOnly: false),
        SlotDefinition(id: "bildplatz", capacity: 6, plusOnly: false),
        SlotDefinition(id: "nachrichtenzeile", capacity: 8, plusOnly: false),
        SlotDefinition(id: "plusbox", capacity: 4, plusOnly: true),
    ]

    static let mockSlots = slots.map { MockSlotSettings(slotId: $0.id, enabled: true, maxItems: $0.capacity) }

    static let ressorts = ["politik", "wirtschaft", "sport", "wissen"]

    /// 40 articles, every third is Plus, newest first.
    static let catalog: [MockCatalogItem] = (1...40).map { n in
        MockCatalogItem(articleId: String(format: "faz-%04d", n), ressort: ressorts[n % ressorts.count],
                        isPlus: n % 3 == 0, publishedAt: Date(timeIntervalSince1970: 1_000_000 - Double(n) * 60))
    }

    static func config(timeout: TimeInterval = 1.5, batchSize: Int = 10, flushInterval: TimeInterval = 30) -> PersonalizationConfig {
        PersonalizationConfig(apiBaseURL: nil, clientId: "test-app", environment: .mock, timeout: timeout,
                              logLevel: .none, batchSize: batchSize, flushInterval: flushInterval)
    }

    /// Configured client with consent, slots, mock catalog and zero latency.
    static func client(
        settings: MockBackendSettings = MockBackendSettings(slots: mockSlots, latencyMs: 0...0),
        config: PersonalizationConfig = Fixtures.config(),
        consent: Bool = true,
        storage: InMemorySDKStorage = InMemorySDKStorage()
    ) async -> Client {
        let client = Client(storage: storage, mockDefaults: settings)
        await client.mockBackend.setCatalog(catalog)
        client.configure(config)
        client.registerSlots(slots)
        client.setConsent(personalization: consent, analytics: consent)
        await client.settle()
        return client
    }
}

/// Polls `condition` until true or the deadline passes.
func eventually(timeout: TimeInterval = 2, _ condition: @escaping () async -> Bool) async -> Bool {
    let deadline = Date().addingTimeInterval(timeout)
    while Date() < deadline {
        if await condition() { return true }
        try? await Task.sleep(nanoseconds: 20_000_000)
    }
    return await condition()
}

/// Transport returning a fixed response for recommendations and delegating the rest.
struct StubTransport: Transport {
    let fallback: Transport
    let recommendationsResponse: TransportResponse?
    let error: Error?

    func send(_ request: TransportRequest) async throws -> TransportResponse {
        if request.path == "/v1/recommendations" {
            if let error { throw error }
            if let recommendationsResponse { return recommendationsResponse }
        }
        return try await fallback.send(request)
    }
}
