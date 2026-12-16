import XCTest
@testable import DummyNewsCore

final class FormattingTests: XCTestCase {
    func testGermanFormats() throws {
        let date = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-12-16T10:09:00Z"))
        XCTAssertEqual(Formatting.time(date), "11:09")
        XCTAssertEqual(Formatting.dateTime(date), "16.12.2026, 11:09")
    }
}
