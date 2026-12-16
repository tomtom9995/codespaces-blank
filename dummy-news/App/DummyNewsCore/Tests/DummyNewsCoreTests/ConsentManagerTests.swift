import XCTest
@testable import DummyNewsCore

final class ConsentManagerTests: XCTestCase {
    func testStartsUndecidedWithBanner() {
        let consent = ConsentManager(store: InMemoryStore())
        XCTAssertTrue(consent.needsBanner)
        XCTAssertTrue(consent.isGranted(.necessary))
        XCTAssertFalse(consent.isGranted(.analytics))
        XCTAssertFalse(consent.isGranted(.personalization))
    }

    func testAcceptAllPersists() {
        let store = InMemoryStore()
        ConsentManager(store: store).acceptAll()
        let reloaded = ConsentManager(store: store)
        XCTAssertFalse(reloaded.needsBanner)
        XCTAssertTrue(reloaded.isGranted(.analytics))
        XCTAssertTrue(reloaded.isGranted(.personalization))
    }

    func testRejectAllKeepsNecessaryOnly() {
        let consent = ConsentManager(store: InMemoryStore())
        consent.rejectAll()
        XCTAssertFalse(consent.needsBanner)
        XCTAssertEqual(consent.state.purposes, ["necessary": true, "analytics": false, "personalization": false])
    }

    func testIndividualPurposes() {
        let consent = ConsentManager(store: InMemoryStore())
        consent.save(analytics: true, personalization: false)
        XCTAssertTrue(consent.isGranted(.analytics))
        XCTAssertFalse(consent.isGranted(.personalization))
    }

    func testResetShowsBannerAgainAndClearsStorage() {
        let store = InMemoryStore()
        let consent = ConsentManager(store: store)
        consent.acceptAll()
        consent.reset()
        XCTAssertTrue(consent.needsBanner)
        XCTAssertNil(store.data(forKey: ConsentManager.storageKey))
    }

    func testObserversSeeEveryChange() {
        let consent = ConsentManager(store: InMemoryStore())
        var seen: [Bool] = []
        consent.addObserver { seen.append($0.personalization) }
        consent.acceptAll()
        consent.save(analytics: true, personalization: false)
        XCTAssertEqual(seen, [true, false])
    }

    func testBrokenStoredDataFallsBackToUndecided() {
        let store = InMemoryStore()
        store.set(Data("garbage".utf8), forKey: ConsentManager.storageKey)
        XCTAssertTrue(ConsentManager(store: store).needsBanner)
    }
}
