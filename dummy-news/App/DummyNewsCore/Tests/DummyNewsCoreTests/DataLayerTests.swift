import XCTest
@testable import DummyNewsCore

final class DataLayerTests: XCTestCase {
    private func make() -> (DataLayer, ConsentManager, AccountManager) {
        let storage = InMemoryStore()
        let consent = ConsentManager(store: storage)
        let account = AccountManager(store: storage)
        let layer = DataLayer(consent: consent, account: account, app: AppInfo(version: "1.2.3", build: "7"),
                              sessionId: "s-1", now: Date(timeIntervalSince1970: 0))
        return (layer, consent, account)
    }

    func testInitialSnapshot() {
        let (layer, _, _) = make()
        let s = layer.snapshot
        XCTAssertEqual(s.page.type, .home)
        XCTAssertEqual(s.user.loginStatus, .loggedOut)
        XCTAssertEqual(s.user.subscriptionStatus, UserInfo.SubscriptionStatus.none)
        XCTAssertEqual(s.consent["necessary"], true)
        XCTAssertEqual(s.consent["analytics"], false)
        XCTAssertEqual(s.app.platform, "ios")
        XCTAssertEqual(s.session.id, "s-1")
    }

    func testFollowsConsentAndAccount() throws {
        let (layer, consent, account) = make()
        consent.acceptAll()
        try account.login(email: "a@b.de", password: "x")
        account.setSubscribed(true)
        XCTAssertEqual(layer.snapshot.consent["personalization"], true)
        XCTAssertEqual(layer.snapshot.user.loginStatus, .loggedIn)
        XCTAssertEqual(layer.snapshot.user.ssoId, AccountManager.ssoId(for: "a@b.de"))
        XCTAssertEqual(layer.snapshot.user.subscriptionStatus, .active)
        account.logout()
        XCTAssertNil(layer.snapshot.user.ssoId)
    }

    func testObserversRegisteredLaterSeeUpdatedSnapshot() {
        let (layer, consent, _) = make()
        var seen: Bool?
        consent.addObserver { _ in seen = layer.snapshot.consent["analytics"] }
        consent.acceptAll()
        XCTAssertEqual(seen, true)
    }

    func testSetPageNotifiesAndFillsArticleFields() {
        let (layer, _, _) = make()
        var pages: [PageInfo] = []
        layer.addPageObserver { pages.append($0.page) }
        let article = Article(id: "faz-0009", title: "Titel", teaser: "", kicker: "", lead: "", body: [],
                              ressort: .sport, author: "", authorLocation: "", publishedAt: Date(),
                              imageName: "", imageCaption: "", imageCredit: "", isPlus: true,
                              isLiveblog: false, readingTimeMinutes: 1, tags: [])
        layer.setPage(.article(article))
        layer.setPage(.ressort(.wissen))
        layer.setPage(.home(), notify: false)
        XCTAssertEqual(layer.snapshot.page.type, .home)
        XCTAssertEqual(pages.map(\.type), [.article, .ressort])
        XCTAssertEqual(pages[0].articleId, "faz-0009")
        XCTAssertEqual(pages[0].isPlus, true)
        XCTAssertEqual(pages[0].ressort, "sport")
        XCTAssertEqual(pages[1].name, "Wissen")
    }

    func testJsonUsesSnakeCaseValuesAndIsoDates() {
        let json = make().0.snapshot.jsonString()
        XCTAssertTrue(json.contains("\"loginStatus\" : \"logged_out\""))
        XCTAssertTrue(json.contains("1970-01-01T00:00:00Z"))
    }
}
