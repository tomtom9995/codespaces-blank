import XCTest
@testable import PersonalizationSDK

/// Writes real wire traffic to $PSDK_DUMP_WIRE for scripts/validate_openapi.py.
final class WireDumpTests: XCTestCase {
    func testDumpWireTraffic() async throws {
        guard let path = ProcessInfo.processInfo.environment["PSDK_DUMP_WIRE"] else { return }
        let client = await Fixtures.client(config: Fixtures.config(batchSize: 100))
        client.setUser(ssoId: "sso-3a143ddf548aed4f")
        _ = await client.recommendations(for: ["top7", "plusbox", "bildplatz"], context: .ressort("sport"))
        client.track(.pageView(pageType: "home", ressort: nil))
        client.track(.articleOpened(articleId: "faz-0004", ressort: "sport", source: "top7"))
        client.track(.articleRead(articleId: "faz-0004", readPercentage: 80, dwellTimeSeconds: 20))
        client.track(.login(ssoId: "sso-3a143ddf548aed4f"))
        client.track(.registration(ssoId: "sso-3a143ddf548aed4f"))
        client.track(.logout)
        client.track(.paywallView(articleId: "faz-0003"))
        client.track(.recommendationImpression(slotId: "top7", recommendationId: "r", articleIds: ["faz-0001"]))
        client.track(.recommendationClick(slotId: "top7", recommendationId: "r", articleId: "faz-0001"))
        await client.flush()
        await client.settle()
        let log = await client.engine.networkLog
        func body(_ path: String, response: Bool) -> Any? {
            guard let entry = log.first(where: { $0.path.hasPrefix(path) }),
                  let text = response ? entry.responseBody : entry.requestBody else { return nil }
            return try? JSONSerialization.jsonObject(with: Data(text.utf8))
        }
        let dump: [String: Any] = [
            "RemoteConfig": body("/v1/config", response: true) ?? NSNull(),
            "RecommendationsRequest": body("/v1/recommendations", response: false) ?? NSNull(),
            "RecommendationsResponse": body("/v1/recommendations", response: true) ?? NSNull(),
            "EventsBatch": body("/v1/events", response: false) ?? NSNull(),
        ]
        let data = try JSONSerialization.data(withJSONObject: dump, options: [.prettyPrinted, .sortedKeys])
        try data.write(to: URL(fileURLWithPath: path))
    }
}
