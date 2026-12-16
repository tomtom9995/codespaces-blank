import XCTest
@testable import PersonalizationSDK

final class ConsentTests: XCTestCase {
    func testWithoutConsentRecommendationsReturnConsentMissing() async {
        let client = await Fixtures.client(consent: false)
        let result = await client.recommendations(for: ["top7", "plusbox"], context: .home)
        XCTAssertEqual(result["top7"], .fallback(reason: .consentMissing))
        XCTAssertEqual(result["plusbox"], .fallback(reason: .consentMissing))
        let log = await client.engine.networkLog
        XCTAssertFalse(log.contains { $0.path == "/v1/recommendations" }, "no request without consent")
    }

    func testWithoutConsentSignalsAreNotStored() async {
        let storage = InMemorySDKStorage()
        let client = await Fixtures.client(consent: false, storage: storage)
        client.track(.articleOpened(articleId: "faz-0001", ressort: "sport", source: "top7"))
        await client.settle()
        let state = await client.engine.debugState()
        XCTAssertEqual(state.bufferedSignals, 0)
        XCTAssertNil(state.deviceId)
        XCTAssertNil(storage.data(forKey: StorageKey.bufferedSignals))
        XCTAssertNil(storage.data(forKey: StorageKey.deviceId))
        let log = await client.engine.signalLog
        XCTAssertEqual(log.first?.status, .droppedConsentMissing)
    }

    func testRevokingDeletesSignalsAndResetsDeviceId() async {
        let storage = InMemorySDKStorage()
        let client = await Fixtures.client(storage: storage)
        client.track(.pageView(pageType: "home", ressort: nil))
        await client.settle()
        let before = await client.engine.debugState()
        XCTAssertEqual(before.bufferedSignals, 1)
        let firstDeviceId = before.deviceId
        XCTAssertNotNil(firstDeviceId)

        client.setConsent(personalization: false, analytics: true)
        await client.settle()
        let revoked = await client.engine.debugState()
        XCTAssertEqual(revoked.bufferedSignals, 0)
        XCTAssertNil(revoked.deviceId)
        XCTAssertNil(storage.data(forKey: StorageKey.bufferedSignals))

        client.setConsent(personalization: true, analytics: true)
        await client.settle()
        let again = await client.engine.debugState()
        XCTAssertNotNil(again.deviceId)
        XCTAssertNotEqual(again.deviceId, firstDeviceId, "new device ID after revocation")
    }

    func testOrderingConsentThenTrackIsRespected() async {
        let client = await Fixtures.client()
        client.setConsent(personalization: false, analytics: false)
        client.track(.logout)
        await client.settle()
        let buffered = await client.engine.debugState().bufferedSignals
        XCTAssertEqual(buffered, 0, "track after revocation must be dropped")
    }

    func testImpressionsNeedAnalyticsConsent() async {
        let client = await Fixtures.client()
        client.setConsent(personalization: true, analytics: false)
        client.track(.recommendationImpression(slotId: "top7", recommendationId: "r", articleIds: ["faz-0001"]))
        client.track(.recommendationClick(slotId: "top7", recommendationId: "r", articleId: "faz-0001"))
        client.track(.articleOpened(articleId: "faz-0001", ressort: "sport", source: "top7"))
        await client.settle()
        let statuses = await client.engine.signalLog.map(\.status)
        XCTAssertEqual(statuses, [.buffered, .droppedAnalyticsConsentMissing, .droppedAnalyticsConsentMissing])
    }

    func testDeviceIdPersistsAcrossInstances() async {
        let storage = InMemorySDKStorage()
        let first = await Fixtures.client(storage: storage)
        let id = await first.engine.debugState().deviceId
        let second = await Fixtures.client(storage: storage)
        let id2 = await second.engine.debugState().deviceId
        XCTAssertEqual(id, id2)
    }

    func testNotConfiguredNeverCrashes() async {
        let client = Client(storage: InMemorySDKStorage())
        client.track(.logout)
        let result = await client.recommendations(for: ["top7"], context: .home)
        XCTAssertEqual(result["top7"], .fallback(reason: .notConfigured))
        await client.flush()
    }
}
