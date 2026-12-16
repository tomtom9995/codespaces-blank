import XCTest
@testable import DummyNewsCore

final class SearchTests: XCTestCase {
    private func article(_ id: String, title: String, tags: [String] = []) -> Article {
        Article(id: id, title: title, teaser: "Teaser", kicker: "Kicker", lead: "", body: [], ressort: .sport,
                author: "A", authorLocation: "B", publishedAt: Date(timeIntervalSince1970: 0), imageName: id,
                imageCaption: "", imageCredit: "", isPlus: false, isLiveblog: false, readingTimeMinutes: 1, tags: tags)
    }

    func testMatchesAllWordsIgnoringCaseAndUmlauts() {
        let store = ArticleStore(articles: [
            article("a", title: "Großer Sieg für Bergheim"),
            article("b", title: "Niederlage in München", tags: ["Fußball"]),
        ])
        XCTAssertEqual(store.search("sieg BERGHEIM").map(\.id), ["a"])
        XCTAssertEqual(store.search("münchen fußball").map(\.id), ["b"])
        XCTAssertEqual(store.search("Munchen").map(\.id), ["b"])
        XCTAssertTrue(store.search("   ").isEmpty)
    }
}
