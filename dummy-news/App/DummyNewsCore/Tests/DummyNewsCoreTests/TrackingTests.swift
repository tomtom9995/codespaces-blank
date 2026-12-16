import XCTest
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
@testable import DummyNewsCore

final class TrackingTests: XCTestCase {
    final class Spy: TrackingDestination {
        let name = "spy"
        var events: [TrackingEvent] = []
        func send(_ event: TrackingEvent) { events.append(event) }
    }

    struct Fixture {
        let consent: ConsentManager
        let account: AccountManager
        let dataLayer: DataLayer
        let log: TrackingLog
        let spy: Spy
        let tracking: TrackingService
    }

    private func make() -> Fixture {
        let storage = InMemoryStore()
        let consent = ConsentManager(store: storage)
        let account = AccountManager(store: storage)
        let dataLayer = DataLayer(consent: consent, account: account, app: AppInfo(version: "1", build: "1"),
                                  now: Date(timeIntervalSince1970: 0))
        let log = TrackingLog()
        let spy = Spy()
        let tracking = TrackingService(dataLayer: dataLayer, destinations: [spy, DryRunDestination(log: log)], log: log,
                                       now: { Date(timeIntervalSince1970: 100) })
        tracking.bind(account: account)
        return Fixture(consent: consent, account: account, dataLayer: dataLayer, log: log, spy: spy, tracking: tracking)
    }

    private let article = Article(id: "faz-0007", title: "T", teaser: "", kicker: "", lead: "", body: [], ressort: .technik,
                                  author: "", authorLocation: "", publishedAt: Date(), imageName: "", imageCaption: "",
                                  imageCredit: "", isPlus: true, isLiveblog: false, readingTimeMinutes: 1, tags: [])

    func testWithoutConsentEventsAreDroppedAndLogged() {
        let f = make()
        f.dataLayer.setPage(.home())
        XCTAssertTrue(f.spy.events.isEmpty)
        XCTAssertEqual(f.log.entries.count, 1)
        XCTAssertEqual(f.log.entries[0].outcome, .dropped(reason: TrackingService.droppedNoConsent))
        XCTAssertEqual(f.log.entries[0].event.name, .pageView)
    }

    func testWithConsentPageViewCarriesSnapshot() {
        let f = make()
        f.consent.save(analytics: true, personalization: false)
        f.dataLayer.setPage(.ressort(.sport))
        XCTAssertEqual(f.spy.events.map(\.name), [.pageView])
        XCTAssertEqual(f.spy.events[0].dataLayer.page.ressort, "sport")
        XCTAssertEqual(f.log.entries.first?.outcome, .recorded)
    }

    func testPersonalizationConsentAloneDoesNotTrack() {
        let f = make()
        f.consent.save(analytics: false, personalization: true)
        f.tracking.track(.logout)
        XCTAssertTrue(f.spy.events.isEmpty)
    }

    func testAccountEventsBecomeTrackingEvents() throws {
        let f = make()
        f.consent.acceptAll()
        try f.account.register(email: "neu@example.com", password: "geheim1")
        f.account.logout()
        try f.account.login(email: "neu@example.com", password: "x")
        f.account.setSubscribed(true)
        XCTAssertEqual(f.spy.events.map(\.name), [.registration, .logout, .login])
        let ssoId = AccountManager.ssoId(for: "neu@example.com")
        XCTAssertEqual(f.spy.events[0].parameters["ssoId"], .string(ssoId))
        XCTAssertEqual(f.spy.events[0].dataLayer.user.ssoId, ssoId, "data layer is updated before tracking")
        XCTAssertNil(f.spy.events[1].dataLayer.user.ssoId)
    }

    func testArticleOpenParameters() {
        let f = make()
        f.consent.acceptAll()
        f.tracking.articleOpen(article, source: "top7")
        f.tracking.articleOpen(article, source: nil)
        XCTAssertEqual(f.spy.events[0].parameters, [
            "articleId": "faz-0007", "ressort": "technik", "isPlus": true, "source": "top7",
        ])
        XCTAssertEqual(f.spy.events[1].parameters["source"], JSONValue.null)
    }

    func testPaywallAndReadParameters() {
        let f = make()
        f.consent.acceptAll()
        f.tracking.paywallView(articleId: "faz-0007", type: .hard)
        f.tracking.articleRead(article, readPercentage: 80, dwellTimeSeconds: 20)
        XCTAssertEqual(f.spy.events[0].parameters, ["articleId": "faz-0007", "paywallType": "hard"])
        XCTAssertEqual(f.spy.events[1].parameters["readPercentage"], 80)
        XCTAssertEqual(f.spy.events[1].parameters["dwellTimeSeconds"], 20)
    }

    func testEventJsonRoundTrip() throws {
        let f = make()
        f.consent.acceptAll()
        let event = f.tracking.track(.articleOpen, ["source": .null, "n": 1, "x": 1.5, "s": "a"])
        let data = try TrackingEvent.encoder.encode(event)
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        XCTAssertEqual(try decoder.decode(TrackingEvent.self, from: data), event)
        XCTAssertTrue(event.jsonString().contains("\"name\" : \"article_open\""))
    }

    func testConsoleDestinationFormatsSummaryAndJson() {
        var lines: [String] = []
        let f = make()
        f.consent.acceptAll()
        let console = ConsoleDestination { lines.append($0) }
        console.send(f.tracking.track(.paywallView, ["articleId": "faz-0001"]))
        XCTAssertTrue(lines[0].hasPrefix("[Tracking] paywall_view articleId=faz-0001\n{"))
    }

    func testMockHTTPWithoutEndpointOnlyLogs() async {
        var logged: [String] = []
        var sent = 0
        let destination = MockHTTPDestination(clientId: "dummy-news", requestLog: { logged.append($0) },
                                               transport: { _ in sent += 1 })
        let f = make()
        f.consent.acceptAll()
        destination.send(f.tracking.track(.logout))
        XCTAssertEqual(sent, 0)
        XCTAssertTrue(logged[0].contains("not sent"))
    }

    func testMockHTTPRequestShape() throws {
        let f = make()
        f.consent.acceptAll()
        let event = f.tracking.track(.logout)
        let url = try XCTUnwrap(URL(string: "https://example.invalid/v1/events"))
        let request = MockHTTPDestination(clientId: "dummy-news").makeRequest(for: event, url: url)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/json")
        XCTAssertEqual(request.value(forHTTPHeaderField: "X-Client-Id"), "dummy-news")
        let body = try XCTUnwrap(request.httpBody)
        XCTAssertTrue(String(decoding: body, as: UTF8.self).contains("\"logout\""))
    }

    func testLogCapacity() {
        let log = TrackingLog(capacity: 2)
        let f = make()
        for _ in 0..<3 { log.append(f.tracking.track(.logout), outcome: .recorded) }
        XCTAssertEqual(log.entries.count, 2)
    }
}
