import XCTest
@testable import PersonalizationSDK

final class BatchingTests: XCTestCase {
    private func eventPosts(_ client: Client) async -> [NetworkLogEntry] {
        await client.engine.networkLog.filter { $0.path == "/v1/events" }
    }

    func testSendsWhenBatchSizeReached() async {
        let client = await Fixtures.client(config: Fixtures.config(batchSize: 3))
        client.track(.pageView(pageType: "home", ressort: nil))
        client.track(.paywallView(articleId: "faz-0003"))
        await client.settle()
        let none = await eventPosts(client)
        XCTAssertTrue(none.isEmpty)
        client.track(.logout)
        let sent = await eventually { await self.eventPosts(client).count == 1 }
        XCTAssertTrue(sent)
        let body = await eventPosts(client).first?.requestBody ?? ""
        XCTAssertTrue(body.contains("\"page_view\"") && body.contains("\"paywall_view\"") && body.contains("\"logout\""))
        let buffered = await client.engine.debugState().bufferedSignals
        XCTAssertEqual(buffered, 0)
    }

    func testSendsAfterInterval() async {
        let client = await Fixtures.client(config: Fixtures.config(batchSize: 100, flushInterval: 1))
        client.track(.pageView(pageType: "home", ressort: nil))
        let sent = await eventually(timeout: 3) { await self.eventPosts(client).count == 1 }
        XCTAssertTrue(sent)
    }

    func testManualFlushAndFailedSendKeepsSignals() async {
        var settings = MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0)
        settings.failure = .none
        let backend = MockBackend(storage: nil, defaults: settings)
        struct FailingEvents: Transport {
            let fallback: Transport
            func send(_ request: TransportRequest) async throws -> TransportResponse {
                if request.path == "/v1/events" { return TransportResponse(statusCode: 503, body: Data()) }
                return try await fallback.send(request)
            }
        }
        let client = Client(storage: InMemorySDKStorage(), transport: FailingEvents(fallback: MockTransport(backend: backend)))
        client.configure(Fixtures.config())
        client.setConsent(personalization: true, analytics: true)
        client.track(.pageView(pageType: "home", ressort: nil))
        client.track(.logout)
        await client.flush()
        let state = await client.engine.debugState()
        XCTAssertEqual(state.bufferedSignals, 2, "failed batch is kept for retry")
        let posts = await eventPosts(client)
        XCTAssertEqual(posts.first?.statusCode, 503)
    }

    func testSignalsCarrySsoIdOfTheirTime() async {
        let client = await Fixtures.client(config: Fixtures.config(batchSize: 3))
        client.setUser(ssoId: "sso-a")
        client.track(.login(ssoId: "sso-a"))
        client.setUser(ssoId: nil)
        client.track(.logout)
        client.track(.pageView(pageType: "home", ressort: nil))
        let sent = await eventually { await self.eventPosts(client).count == 1 }
        XCTAssertTrue(sent)
        let body = await eventPosts(client).first?.requestBody ?? ""
        let batch = try? JSONDecoder.sdk.decode(EventsBatch.self, from: Data(body.utf8))
        XCTAssertEqual(batch?.events.map(\.ssoId), ["sso-a", nil, nil])
        XCTAssertEqual(batch?.clientId, "test-app")
        XCTAssertEqual(batch?.sdkVersion, SDKInfo.version)
    }

    func testBufferSurvivesRestart() async {
        let storage = InMemorySDKStorage()
        let first = await Fixtures.client(storage: storage)
        first.track(.paywallView(articleId: "faz-0001"))
        await first.settle()
        let second = await Fixtures.client(storage: storage)
        let buffered = await second.engine.debugState().bufferedSignals
        XCTAssertEqual(buffered, 1)
    }
}
