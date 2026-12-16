import XCTest
@testable import PersonalizationSDK

final class RecommendationTests: XCTestCase {
    func testAllEnabledSlotsArePersonalizedWithinCapacity() async {
        let client = await Fixtures.client()
        let result = await client.recommendations(for: ["top7", "bildplatz", "nachrichtenzeile", "plusbox"], context: .home)
        for slot in Fixtures.slots {
            guard case let .personalized(ids, recommendationId) = result[slot.id] else {
                return XCTFail("\(slot.id) not personalized: \(result[slot.id])")
            }
            XCTAssertEqual(ids.count, slot.capacity)
            XCTAssertFalse(recommendationId.isEmpty)
        }
        guard case let .personalized(plusIds, _) = result["plusbox"] else { return XCTFail() }
        let plus = Set(Fixtures.catalog.filter(\.isPlus).map(\.articleId))
        XCTAssertTrue(plusIds.allSatisfy(plus.contains), "plusbox only gets Plus articles")
        let all = Fixtures.slots.flatMap { slot -> [String] in
            if case let .personalized(ids, _) = result[slot.id] { return ids }
            return []
        }
        XCTAssertEqual(all.count, Set(all).count, "no duplicates across slots")
    }

    func testSlotFilteringByRemoteConfig() async {
        var settings = MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0)
        settings.slots[1].enabled = false            // bildplatz off
        settings.slots[0].maxItems = 3               // top7 limited
        settings.slots.removeAll { $0.slotId == "plusbox" } // not in config
        let client = await Fixtures.client(settings: settings)
        let result = await client.recommendations(for: ["top7", "bildplatz", "plusbox", "unknown"], context: .home)
        guard case let .personalized(ids, _) = result["top7"] else { return XCTFail() }
        XCTAssertEqual(ids.count, 3)
        XCTAssertEqual(result["bildplatz"], .fallback(reason: .disabled))
        XCTAssertEqual(result["plusbox"], .fallback(reason: .disabled))
        XCTAssertEqual(result["unknown"], .fallback(reason: .disabled))
        // Only active slots are requested.
        let body = await client.engine.networkLog.first { $0.path == "/v1/recommendations" }?.requestBody ?? ""
        XCTAssertTrue(body.contains("\"top7\""))
        XCTAssertFalse(body.contains("bildplatz"))
    }

    func testTimeoutFallback() async {
        var settings = MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0)
        settings.failure = .timeout
        let client = await Fixtures.client(settings: settings, config: Fixtures.config(timeout: 0.3))
        _ = await client.refreshRemoteConfig(force: true)
        let started = Date()
        let result = await client.recommendations(for: ["top7", "nope"], context: .home)
        XCTAssertLessThan(Date().timeIntervalSince(started), 1.5)
        XCTAssertEqual(result["top7"], .fallback(reason: .timeout))
        XCTAssertEqual(result["nope"], .fallback(reason: .disabled))
    }

    func testServerErrorFallback() async {
        var settings = MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0)
        settings.failure = .serverError
        let client = await Fixtures.client(settings: settings)
        let result = await client.recommendations(for: ["top7"], context: .home)
        XCTAssertEqual(result["top7"], .fallback(reason: .networkError))
    }

    func testEmptyResponseFallback() async {
        var settings = MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0)
        settings.failure = .emptyResponse
        let client = await Fixtures.client(settings: settings)
        let result = await client.recommendations(for: ["top7", "plusbox"], context: .home)
        XCTAssertEqual(result["top7"], .fallback(reason: .emptyResponse))
        XCTAssertEqual(result["plusbox"], .fallback(reason: .emptyResponse))
    }

    func testTransportErrorFallback() async {
        let storage = InMemorySDKStorage()
        let backend = MockBackend(storage: nil, defaults: MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0))
        let transport = StubTransport(fallback: MockTransport(backend: backend), recommendationsResponse: nil,
                                      error: URLError(.notConnectedToInternet))
        let client = Client(storage: storage, transport: transport)
        client.configure(Fixtures.config())
        client.registerSlots(Fixtures.slots)
        client.setConsent(personalization: true, analytics: true)
        let result = await client.recommendations(for: ["top7"], context: .home)
        XCTAssertEqual(result["top7"], .fallback(reason: .networkError))
        let log = await client.engine.networkLog
        XCTAssertNotNil(log.first { $0.path == "/v1/recommendations" }?.error)
    }

    func testMalformedJsonIsEmptyResponseAndUnknownFieldsAreIgnored() async {
        let backend = MockBackend(storage: nil, defaults: MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0))
        let tolerant = """
        {"requestId":"x","newField":{"a":1},"slots":[
          {"slotId":"top7","recommendationId":"r1","articleIds":["faz-0002","faz-0002",42,"faz-0003"],"extra":true},
          {"broken":true}
        ]}
        """
        let client = Client(storage: InMemorySDKStorage(), transport: StubTransport(
            fallback: MockTransport(backend: backend),
            recommendationsResponse: TransportResponse(statusCode: 200, body: Data(tolerant.utf8)), error: nil))
        client.configure(Fixtures.config())
        client.registerSlots(Fixtures.slots)
        client.setConsent(personalization: true, analytics: true)
        let result = await client.recommendations(for: ["top7", "bildplatz"], context: .home)
        XCTAssertEqual(result["top7"], .personalized(articleIds: ["faz-0002", "faz-0003"], recommendationId: "r1"))
        XCTAssertEqual(result["bildplatz"], .fallback(reason: .emptyResponse), "slot missing in answer")

        let garbage = Client(storage: InMemorySDKStorage(), transport: StubTransport(
            fallback: MockTransport(backend: backend),
            recommendationsResponse: TransportResponse(statusCode: 200, body: Data("<html>".utf8)), error: nil))
        garbage.configure(Fixtures.config())
        garbage.registerSlots(Fixtures.slots)
        garbage.setConsent(personalization: true, analytics: true)
        let broken = await garbage.recommendations(for: ["top7"], context: .home)
        XCTAssertEqual(broken["top7"], .fallback(reason: .emptyResponse))
    }

    func testRemoteConfigIsCachedForTTL() async {
        let client = await Fixtures.client()
        _ = await client.recommendations(for: ["top7"], context: .home)
        _ = await client.recommendations(for: ["top7"], context: .home)
        await client.settle()
        let configCalls = await client.engine.networkLog.filter { $0.path.hasPrefix("/v1/config") }.count
        XCTAssertEqual(configCalls, 1)
        await client.engine.invalidateRemoteConfig()
        _ = await client.recommendations(for: ["top7"], context: .home)
        await client.settle()
        let after = await client.engine.networkLog.filter { $0.path.hasPrefix("/v1/config") }.count
        XCTAssertEqual(after, 2)
    }

    func testRequestsCarrySdkHeaders() async {
        let client = await Fixtures.client()
        _ = await client.recommendations(for: ["top7"], context: .ressort("sport"))
        await client.settle()
        let entry = await client.engine.networkLog.first { $0.path == "/v1/recommendations" }
        XCTAssertEqual(entry?.requestHeaders["X-SDK-Version"], SDKInfo.version)
        XCTAssertEqual(entry?.requestHeaders["X-SDK-Platform"], "ios")
        XCTAssertEqual(entry?.requestHeaders["X-Client-Id"], "test-app")
        XCTAssertTrue(entry?.requestBody?.contains("\"ressort\":\"sport\"") == true)
    }

    func testMockIsDeterministicAndFollowsReadingProfile() async {
        let client = await Fixtures.client(config: Fixtures.config(batchSize: 1))
        let first = await client.recommendations(for: ["top7"], context: .home)
        let second = await client.recommendations(for: ["top7"], context: .home)
        XCTAssertEqual(first, second, "same user, same answer")

        // Read sport articles; sport should dominate afterwards.
        for item in Fixtures.catalog.filter({ $0.ressort == "sport" }).prefix(3) {
            client.track(.articleOpened(articleId: item.articleId, ressort: "sport", source: nil))
            client.track(.articleRead(articleId: item.articleId, readPercentage: 90, dwellTimeSeconds: 30))
        }
        let profiled = await eventually { (await client.mockBackend.profile(for: await client.engine.deviceId ?? "")).readIds.count == 3 }
        XCTAssertTrue(profiled)
        let after = await client.recommendations(for: ["top7"], context: .home)
        guard case let .personalized(ids, _) = after["top7"] else { return XCTFail() }
        let ressortOf = Dictionary(uniqueKeysWithValues: Fixtures.catalog.map { ($0.articleId, $0.ressort) })
        XCTAssertGreaterThanOrEqual(ids.filter { ressortOf[$0] == "sport" }.count, 5)
        let read = Set(Fixtures.catalog.filter { $0.ressort == "sport" }.prefix(3).map(\.articleId))
        XCTAssertTrue(read.isDisjoint(with: ids), "read articles are not recommended again")
    }
}
