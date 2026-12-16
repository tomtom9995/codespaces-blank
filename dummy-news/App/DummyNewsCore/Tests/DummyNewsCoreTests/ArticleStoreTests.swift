import XCTest
@testable import DummyNewsCore

/// Tests against the real generated `articles.json` of the app bundle.
final class ArticleStoreTests: XCTestCase {
    static let jsonURL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent()
        .appendingPathComponent("../../../DummyNews/Resources/articles.json")
        .standardized

    private func loadStore() throws -> ArticleStore {
        try ArticleStore(jsonData: try Data(contentsOf: Self.jsonURL))
    }

    func testLoadsHundredArticles() throws {
        let store = try loadStore()
        XCTAssertEqual(store.articles.count, 100)
        XCTAssertEqual(store.article(id: "faz-0001")?.id, "faz-0001")
        XCTAssertNotNil(store.article(id: "faz-0100"))
        XCTAssertEqual(Set(store.articles.map(\.ressort)), Set(Ressort.allCases))
    }

    func testAboutThirtyPercentPlus() throws {
        XCTAssertEqual(try loadStore().plusArticles.count, 30)
    }

    func testNewestFirst() throws {
        let dates = try loadStore().articles.map(\.publishedAt)
        XCTAssertEqual(dates, dates.sorted(by: >))
    }

    func testUnknownIdsAreSkipped() throws {
        let store = try loadStore()
        XCTAssertEqual(store.articles(ids: ["faz-0002", "nope", "faz-0001"]).map(\.id), ["faz-0002", "faz-0001"])
    }

    func testEveryArticleHasAnImage() throws {
        let images = Self.jsonURL.deletingLastPathComponent().appendingPathComponent("Images")
        for article in try loadStore().articles {
            let path = images.appendingPathComponent(article.imageName + ".jpg").path
            XCTAssertTrue(FileManager.default.fileExists(atPath: path), article.imageName)
        }
    }

    func testMissingBundleFileGivesEmptyStore() {
        XCTAssertTrue(ArticleStore.load(from: Bundle(for: Self.self)).articles.isEmpty)
    }

    func testEditorialHomeFillsSlotsWithoutDuplicates() throws {
        let home = EditorialHome(store: try loadStore())
        for slot in HomeSlot.allCases {
            XCTAssertEqual(home.articles(for: slot).count, slot.capacity, slot.rawValue)
        }
        XCTAssertTrue(home.articles(for: .plusbox).allSatisfy(\.isPlus))
        XCTAssertTrue(home.articles(for: .nachrichtenzeile).first?.isLiveblog == true)
        let all = HomeSlot.allCases.flatMap { home.articles(for: $0) } + home.ressortBlocks.flatMap(\.articles)
        XCTAssertEqual(all.count, Set(all.map(\.id)).count)
        XCTAssertEqual(home.ressortBlocks.count, Ressort.allCases.count)
    }
}
