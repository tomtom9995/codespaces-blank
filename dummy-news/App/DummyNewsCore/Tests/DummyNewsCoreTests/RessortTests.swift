import XCTest
@testable import DummyNewsCore

final class RessortTests: XCTestCase {
    func testEightRessortsWithTitles() {
        XCTAssertEqual(Ressort.allCases.count, 8)
        XCTAssertTrue(Ressort.allCases.allSatisfy { !$0.title.isEmpty })
    }

    func testThreeTabs() {
        XCTAssertEqual(AppTab.allCases.map(\.title), ["Start", "Ressorts", "Konto"])
    }
}
