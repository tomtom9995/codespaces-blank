import XCTest
@testable import PersonalizationSDK

final class VersionAndParsingTests: XCTestCase {
    func testSemanticVersionParsing() {
        XCTAssertEqual(SemanticVersion("1.2.3"), SemanticVersion(major: 1, minor: 2, patch: 3))
        XCTAssertEqual(SemanticVersion("v2"), SemanticVersion(major: 2, minor: 0, patch: 0))
        XCTAssertEqual(SemanticVersion("1.4.0-beta.1"), SemanticVersion(major: 1, minor: 4, patch: 0))
        XCTAssertNil(SemanticVersion("abc"))
        XCTAssertTrue(SemanticVersion("1.10.0")! > SemanticVersion("1.9.9")!)
    }

    func testIsSupported() {
        XCTAssertTrue(SemanticVersion.isSupported(current: "1.2.0", minimum: nil))
        XCTAssertTrue(SemanticVersion.isSupported(current: "1.2.0", minimum: "1.2.0"))
        XCTAssertFalse(SemanticVersion.isSupported(current: "1.2.0", minimum: "1.3"))
        XCTAssertTrue(SemanticVersion.isSupported(current: "1.2.0", minimum: "garbage"), "unparseable minimum is ignored")
    }

    func testGlobalMinSdkVersionDisablesAllSlots() async {
        var settings = MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0)
        settings.minSdkVersion = "99.0.0"
        let client = await Fixtures.client(settings: settings)
        let result = await client.recommendations(for: ["top7", "plusbox"], context: .home)
        XCTAssertEqual(result["top7"], .fallback(reason: .sdkVersionUnsupported))
        XCTAssertEqual(result["plusbox"], .fallback(reason: .sdkVersionUnsupported))
    }

    func testSlotMinSdkVersion() async {
        var settings = MockBackendSettings(slots: Fixtures.mockSlots, latencyMs: 0...0)
        settings.slots[0].minSdkVersion = "99.0.0"
        let client = await Fixtures.client(settings: settings)
        let result = await client.recommendations(for: ["top7", "bildplatz"], context: .home)
        XCTAssertEqual(result["top7"], .fallback(reason: .sdkVersionUnsupported))
        XCTAssertTrue(result["bildplatz"].isPersonalized)
    }

    func testRemoteConfigTolerantParsing() throws {
        let json = """
        {"ttlSeconds": 0, "unknown": [1,2], "slots": [
          {"slotId": "top7", "enabled": true, "maxItems": 5, "strategy": "x", "future": "y"},
          {"slotId": "bildplatz"},
          {"enabled": true},
          {"slotId": "plusbox", "enabled": "yes", "maxItems": "many"}
        ]}
        """
        let config = try JSONDecoder.sdk.decode(RemoteConfig.self, from: Data(json.utf8))
        XCTAssertEqual(config.ttlSeconds, RemoteConfig.defaultTTL, "non-positive TTL falls back to 15 min")
        XCTAssertEqual(config.slots.map(\.slotId), ["top7", "bildplatz", "plusbox"], "entry without slotId skipped")
        XCTAssertEqual(config.slot("top7")?.maxItems, 5)
        XCTAssertEqual(config.slot("bildplatz")?.enabled, false, "missing enabled means off")
        XCTAssertEqual(config.slot("plusbox")?.enabled, false, "wrong type means default")
        XCTAssertNil(config.slot("plusbox")?.maxItems)
        let empty = try JSONDecoder.sdk.decode(RemoteConfig.self, from: Data("{}".utf8))
        XCTAssertTrue(empty.slots.isEmpty)
    }

    func testSlotRulesMaxItemsUsesSmallerOfConfigAndCapacity() {
        let config = RemoteConfig(slots: [RemoteSlotConfig(slotId: "top7", enabled: true, maxItems: 50)])
        let registered = Dictionary(uniqueKeysWithValues: Fixtures.slots.map { ($0.id, $0) })
        let (_, active) = SlotRules.evaluate(slotIds: ["top7", "top7"], registered: registered, config: config, sdkVersion: "1.0.0")
        XCTAssertEqual(active.map(\.maxItems), [7], "duplicates removed, capped at capacity")
    }

    func testAtMostTenSlots() async {
        let client = Client(storage: InMemorySDKStorage())
        client.registerSlots((1...12).map { SlotDefinition(id: "s\($0)", capacity: 1, plusOnly: false) })
        await client.settle()
        let count = await client.engine.debugState().registeredSlots.count
        XCTAssertEqual(count, 10)
    }
}

final class TimeoutTests: XCTestCase {
    func testReturnsOnTimeEvenIfOperationIgnoresCancellation() async {
        let started = Date()
        do {
            _ = try await withTimeout(0.1) { () -> Int in
                // Busy work that never checks for cancellation.
                let end = Date().addingTimeInterval(1)
                while Date() < end { _ = (0..<100).reduce(0, +) }
                return 1
            }
            XCTFail("expected timeout")
        } catch {
            XCTAssertTrue(error is TimeoutError)
        }
        XCTAssertLessThan(Date().timeIntervalSince(started), 0.6)
    }

    func testReturnsValueBeforeTimeout() async throws {
        let value = try await withTimeout(1) { 42 }
        XCTAssertEqual(value, 42)
    }
}
