import XCTest
@testable import DummyNewsCore

final class PaywallTests: XCTestCase {
    private func article(isPlus: Bool) -> Article {
        Article(id: "x", title: "T", teaser: "", kicker: "", lead: "", body: ["1", "2", "3"], ressort: .politik,
                author: "", authorLocation: "", publishedAt: Date(), imageName: "x", imageCaption: "",
                imageCredit: "", isPlus: isPlus, isLiveblog: false, readingTimeMinutes: 1, tags: [])
    }

    func testFreeArticleIsNeverBlocked() {
        let decision = PaywallPolicy.decide(article: article(isPlus: false), isSubscribed: false)
        XCTAssertFalse(decision.isBlocked)
        XCTAssertEqual(decision.visibleParagraphs, 3)
    }

    func testPlusWithoutSubscriptionIsBlocked() {
        let decision = PaywallPolicy.decide(article: article(isPlus: true), isSubscribed: false)
        XCTAssertEqual(decision.paywallType, .hard)
        XCTAssertEqual(decision.visibleParagraphs, 1)
    }

    func testPlusWithSubscriptionIsOpen() {
        XCTAssertFalse(PaywallPolicy.decide(article: article(isPlus: true), isSubscribed: true).isBlocked)
    }

    func testTypeIsPassedThrough() {
        XCTAssertEqual(PaywallPolicy.decide(article: article(isPlus: true), isSubscribed: false, type: .metered).paywallType, .metered)
    }

    func testEuroFormatting() {
        // Normalize the non-breaking space some platforms insert before "€".
        let text = Formatting.euro(PlusOffer.regularMonthlyPrice).replacingOccurrences(of: "\u{00A0}", with: " ")
        XCTAssertEqual(text, "21,99 €")
    }
}
