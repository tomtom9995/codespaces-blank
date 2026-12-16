import XCTest
@testable import DummyNewsCore

/// Keeps docs/tracking-events.schema.json in sync with the events the code produces.
final class TrackingSchemaTests: XCTestCase {
    static let schemaURL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent()
        .appendingPathComponent("../../../../docs/tracking-events.schema.json")
        .standardized

    private func loadSchema() throws -> [String: Any] {
        let data = try Data(contentsOf: Self.schemaURL)
        return try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    private func object(_ any: Any?) throws -> [String: Any] { try XCTUnwrap(any as? [String: Any]) }

    /// One real event per name, produced through the public API.
    private func producedEvents() throws -> [TrackingEvent] {
        let storage = InMemoryStore()
        let consent = ConsentManager(store: storage)
        let account = AccountManager(store: storage)
        let layer = DataLayer(consent: consent, account: account, app: AppInfo(version: "1", build: "1"))
        let log = TrackingLog()
        let tracking = TrackingService(dataLayer: layer, destinations: [DryRunDestination(log: log)], log: log)
        tracking.bind(account: account)
        consent.acceptAll()
        let article = Article(id: "faz-0001", title: "T", teaser: "", kicker: "", lead: "", body: [], ressort: .sport,
                              author: "", authorLocation: "", publishedAt: Date(), imageName: "", imageCaption: "",
                              imageCredit: "", isPlus: false, isLiveblog: false, readingTimeMinutes: 1, tags: [])
        layer.setPage(.article(article))
        tracking.articleOpen(article, source: "top7")
        tracking.paywallView(articleId: "faz-0001", type: .hard)
        tracking.articleRead(article, readPercentage: 80, dwellTimeSeconds: 16)
        try account.register(email: "a@b.de", password: "geheim1")
        account.logout()
        try account.login(email: "a@b.de", password: "x")
        return log.entries.map(\.event)
    }

    /// Writes real events to $DUMMY_NEWS_DUMP_EVENTS for scripts/validate_events.py.
    func testDumpEventsForExternalValidation() throws {
        guard let path = ProcessInfo.processInfo.environment["DUMMY_NEWS_DUMP_EVENTS"] else { return }
        let data = try TrackingEvent.encoder.encode(try producedEvents())
        try data.write(to: URL(fileURLWithPath: path))
    }

    func testEveryEventNameIsInSchema() throws {
        let properties = try object(try loadSchema()["properties"])
        let names = try XCTUnwrap(try object(properties["name"])["enum"] as? [String])
        XCTAssertEqual(Set(names), Set(TrackingEventName.allCases.map(\.rawValue)))
    }

    func testProducedParametersMatchSchema() throws {
        let defs = try object(try object(try loadSchema()["$defs"])["parameters"])
        let events = try producedEvents()
        XCTAssertEqual(Set(events.map(\.name)), Set(TrackingEventName.allCases), "every event produced once")
        for event in events {
            let def = try object(defs[event.name.rawValue])
            let allowed = Set(try object(def["properties"]).keys)
            let required = Set(def["required"] as? [String] ?? [])
            let keys = Set(event.parameters.keys)
            XCTAssertTrue(required.isSubset(of: keys), "\(event.name): missing \(required.subtracting(keys))")
            XCTAssertTrue(keys.isSubset(of: allowed), "\(event.name): unexpected \(keys.subtracting(allowed))")
        }
    }

    func testDataLayerKeysMatchSchema() throws {
        let layerDef = try object(try object(try loadSchema()["$defs"])["dataLayer"])
        let layerProps = try object(layerDef["properties"])
        let event = try XCTUnwrap(try producedEvents().first)
        let encoded = try JSONSerialization.jsonObject(with: try TrackingEvent.encoder.encode(event)) as? [String: Any]
        let dataLayer = try object(encoded?["dataLayer"])
        XCTAssertEqual(Set(dataLayer.keys), Set(layerProps.keys))
        for (section, value) in dataLayer {
            let allowed = Set(try object(try object(layerProps[section])["properties"]).keys)
            let keys = Set(try object(value).keys)
            XCTAssertTrue(keys.isSubset(of: allowed), "\(section): unexpected \(keys.subtracting(allowed))")
        }
    }
}
