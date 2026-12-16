import XCTest
@testable import DummyNewsCore

final class ReadTrackerTests: XCTestCase {
    let t0 = Date(timeIntervalSince1970: 1_000)

    func testNeedsBothScrollAndDwell() {
        let tracker = ReadTracker(startedAt: t0)
        XCTAssertNil(tracker.update(fraction: 0.9, now: t0.addingTimeInterval(5)), "too short")
        XCTAssertNil(tracker.tick(now: t0.addingTimeInterval(14)))
        XCTAssertEqual(tracker.tick(now: t0.addingTimeInterval(15)), .init(readPercentage: 90, dwellTimeSeconds: 15))
    }

    func testLongDwellWithoutScrollingIsNotRead() {
        let tracker = ReadTracker(startedAt: t0)
        XCTAssertNil(tracker.update(fraction: 0.74, now: t0.addingTimeInterval(60)))
        XCTAssertNotNil(tracker.update(fraction: 0.75, now: t0.addingTimeInterval(61)))
    }

    func testFiresOnlyOnceAndKeepsMaxDepth() {
        let tracker = ReadTracker(startedAt: t0)
        _ = tracker.update(fraction: 0.8, now: t0)
        _ = tracker.update(fraction: 0.2, now: t0.addingTimeInterval(1))
        XCTAssertEqual(tracker.readPercentage, 80)
        XCTAssertNotNil(tracker.tick(now: t0.addingTimeInterval(20)))
        XCTAssertNil(tracker.update(fraction: 1, now: t0.addingTimeInterval(30)))
    }

    func testConfigurableDefinitionAndClamping() {
        let tracker = ReadTracker(definition: .init(minReadPercentage: 50, minDwellTimeSeconds: 0), startedAt: t0)
        XCTAssertEqual(tracker.update(fraction: 3, now: t0)?.readPercentage, 100)
        XCTAssertNil(ReadTracker(startedAt: t0).update(fraction: .nan, now: t0.addingTimeInterval(99)))
    }

    func testScrollDepth() {
        // Text from 100 to 1100 pt, viewport 800 pt high, not scrolled: 70 % reached.
        XCTAssertEqual(ScrollDepth.fraction(textTop: 100, textBottom: 1100, viewportHeight: 800), 0.7, accuracy: 0.001)
        // Scrolled 400 pt.
        XCTAssertEqual(ScrollDepth.fraction(textTop: -300, textBottom: 700, viewportHeight: 800), 1.1, accuracy: 0.001)
        XCTAssertEqual(ScrollDepth.fraction(textTop: 0, textBottom: 0, viewportHeight: 800), 1)
    }
}
