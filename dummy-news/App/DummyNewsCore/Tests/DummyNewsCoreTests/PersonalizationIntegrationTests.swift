import XCTest
import PersonalizationSDK
@testable import DummyNewsCore

final class SpyClient: PersonalizationClient {
    var configured: PersonalizationConfig?
    var consents: [(Bool, Bool)] = []
    var users: [String?] = []
    var slots: [SlotDefinition] = []
    var signals: [Signal] = []
    var result = RecommendationResult(slots: [:])
    var requests: [[String]] = []

    func configure(_ config: PersonalizationConfig) { configured = config }
    func setConsent(personalization: Bool, analytics: Bool) { consents.append((personalization, analytics)) }
    func setUser(ssoId: String?) { users.append(ssoId) }
    func registerSlots(_ slots: [SlotDefinition]) { self.slots = slots }
    func track(_ signal: Signal) { signals.append(signal) }
    func recommendations(for slotIds: [String], context: RecommendationContext) async -> RecommendationResult {
        requests.append(slotIds)
        return result
    }
    func flush() async {}
}

final class PersonalizationIntegrationTests: XCTestCase {
    static let jsonURL = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        .appendingPathComponent("../../../DummyNews/Resources/articles.json").standardized

    private func makeModel(spy: SpyClient) throws -> AppModel {
        let store = try ArticleStore(jsonData: try Data(contentsOf: Self.jsonURL))
        return AppModel(store: store, storage: InMemoryStore(), app: AppInfo(version: "1", build: "1"),
                        trackingDestinations: [], personalizationClient: spy)
    }

    func testBridgeConfiguresAndRegistersSlots() throws {
        let spy = SpyClient()
        _ = try makeModel(spy: spy)
        XCTAssertEqual(spy.configured?.clientId, AppModel.clientId)
        XCTAssertEqual(spy.slots.map(\.id), ["top7", "bildplatz", "nachrichtenzeile", "plusbox"])
        XCTAssertEqual(spy.slots.first { $0.id == "plusbox" }?.plusOnly, true)
        XCTAssertEqual(spy.consents.last?.0, false, "initial consent handed over")
    }

    func testConsentAndIdentityAreForwarded() throws {
        let spy = SpyClient()
        let model = try makeModel(spy: spy)
        model.consent.save(analytics: false, personalization: true)
        XCTAssertEqual(spy.consents.last?.0, true)
        XCTAssertEqual(spy.consents.last?.1, false)
        try model.account.login(email: "a@b.de", password: "x")
        model.account.logout()
        XCTAssertEqual(spy.users.suffix(2), [AccountManager.ssoId(for: "a@b.de"), nil])
    }

    func testTrackingEventsReachSdkEvenWithoutAnalyticsConsent() throws {
        let spy = SpyClient()
        let model = try makeModel(spy: spy)
        model.consent.save(analytics: false, personalization: true)
        let article = try XCTUnwrap(model.store.article(id: "faz-0001"))
        model.tracking.articleOpen(article, source: "top7")
        model.dataLayer.setPage(.article(article))
        model.tracking.articleRead(article, readPercentage: 80, dwellTimeSeconds: 20)
        model.tracking.paywallView(articleId: "faz-0001", type: .hard)
        XCTAssertEqual(spy.signals, [
            .articleOpened(articleId: "faz-0001", ressort: article.ressort.rawValue, source: "top7"),
            .pageView(pageType: "article", ressort: article.ressort.rawValue),
            .articleRead(articleId: "faz-0001", readPercentage: 80, dwellTimeSeconds: 20),
            .paywallView(articleId: "faz-0001"),
        ])
        XCTAssertTrue(model.trackingLog.entries.allSatisfy { $0.outcome != .recorded }, "analytics itself stays off")
    }

    func testAccountEventsMapToSignals() throws {
        let spy = SpyClient()
        let model = try makeModel(spy: spy)
        try model.account.register(email: "n@b.de", password: "geheim1")
        model.account.logout()
        let id = AccountManager.ssoId(for: "n@b.de")
        XCTAssertEqual(spy.signals, [.registration(ssoId: id), .logout])
    }

    // MARK: HomeFeed

    func testFallbackKeepsEditorialDefault() async throws {
        let spy = SpyClient()
        spy.result = RecommendationResult(slots: ["top7": .fallback(reason: .timeout)])
        let model = try makeModel(spy: spy)
        await model.homeFeed.load()
        let top7 = model.homeFeed.content(for: .top7)
        XCTAssertEqual(top7.status, .fallback(.timeout))
        XCTAssertEqual(top7.articles.map(\.id), model.editorialHome.articles(for: .top7).map(\.id))
        XCTAssertEqual(model.homeFeed.content(for: .plusbox).status, .fallback(.disabled), "missing slot counts as disabled")
    }

    func testPersonalizedSlotIgnoresUnknownIdsAndFillsUp() async throws {
        let spy = SpyClient()
        spy.result = RecommendationResult(slots: [
            "top7": .personalized(articleIds: ["faz-0050", "nope", "faz-0060"], recommendationId: "r-top"),
        ])
        let model = try makeModel(spy: spy)
        await model.homeFeed.load()
        let top7 = model.homeFeed.content(for: .top7)
        XCTAssertEqual(top7.status, .personalized(recommendationId: "r-top"))
        XCTAssertEqual(top7.items.count, 7)
        XCTAssertEqual(Array(top7.items.prefix(2).map(\.article.id)), ["faz-0050", "faz-0060"])
        XCTAssertEqual(top7.items.prefix(2).map(\.recommendationId), ["r-top", "r-top"])
        XCTAssertTrue(top7.items.dropFirst(2).allSatisfy { $0.recommendationId == nil }, "fill-ups are editorial")
    }

    func testPlusboxDropsNonPlusAndNoDuplicatesAcrossSlots() async throws {
        let spy = SpyClient()
        let model = try makeModel(spy: spy)
        let plus = model.store.plusArticles.map(\.id)
        let free = model.store.articles.filter { !$0.isPlus }.map(\.id)
        spy.result = RecommendationResult(slots: [
            "plusbox": .personalized(articleIds: [free[0], plus[5], plus[6]], recommendationId: "r-plus"),
            "top7": .personalized(articleIds: [plus[5], free[1]], recommendationId: "r-top"),
        ])
        await model.homeFeed.load()
        let plusbox = model.homeFeed.content(for: .plusbox)
        XCTAssertTrue(plusbox.articles.allSatisfy(\.isPlus))
        XCTAssertEqual(plusbox.items.count, 4)
        let all = HomeSlot.allCases.flatMap { model.homeFeed.content(for: $0).articles.map(\.id) }
        XCTAssertEqual(all.count, Set(all).count, "no duplicates across slots")
        XCTAssertEqual(model.homeFeed.content(for: .top7).articles.first?.id, plus[5], "top7 is assembled first")
        XCTAssertFalse(plusbox.articles.map(\.id).contains(plus[5]))
    }

    func testPersonalizedButAllUnknownBecomesEmptyResponse() async throws {
        let spy = SpyClient()
        spy.result = RecommendationResult(slots: ["bildplatz": .personalized(articleIds: ["x", "y"], recommendationId: "r")])
        let model = try makeModel(spy: spy)
        await model.homeFeed.load()
        let bildplatz = model.homeFeed.content(for: .bildplatz)
        XCTAssertEqual(bildplatz.status, .fallback(.emptyResponse))
        XCTAssertEqual(bildplatz.items.count, HomeSlot.bildplatz.capacity)
    }

    func testImpressionOncePerLoadWithPersonalizedIdsOnly() async throws {
        let spy = SpyClient()
        spy.result = RecommendationResult(slots: ["top7": .personalized(articleIds: ["faz-0050"], recommendationId: "r1")])
        let model = try makeModel(spy: spy)
        await model.homeFeed.load()
        spy.signals.removeAll()
        model.homeFeed.reportImpression(for: .top7, bridge: model.personalization)
        model.homeFeed.reportImpression(for: .top7, bridge: model.personalization)
        model.homeFeed.reportImpression(for: .bildplatz, bridge: model.personalization)
        XCTAssertEqual(spy.signals, [.recommendationImpression(slotId: "top7", recommendationId: "r1", articleIds: ["faz-0050"])])
    }

    func testStartLoadsHome() async throws {
        let spy = SpyClient()
        let model = try makeModel(spy: spy)
        await model.startIfNeeded(prepareMock: false)
        await model.startIfNeeded(prepareMock: false)
        XCTAssertEqual(spy.requests.count, 1)
        XCTAssertEqual(spy.requests.first, ["top7", "bildplatz", "nachrichtenzeile", "plusbox"])
    }

    func testResetAllLocalData() async throws {
        let spy = SpyClient()
        let model = try makeModel(spy: spy)
        model.consent.acceptAll()
        try model.account.login(email: "a@b.de", password: "x")
        model.account.setSubscribed(true)
        await model.resetAllLocalData(resetSDK: false)
        XCTAssertTrue(model.consent.needsBanner)
        XCTAssertEqual(model.account.state, .loggedOut)
        XCTAssertTrue(model.trackingLog.entries.isEmpty)
        XCTAssertEqual(spy.consents.last?.0, false)
        XCTAssertEqual(spy.users.last, .some(nil))
    }
}
