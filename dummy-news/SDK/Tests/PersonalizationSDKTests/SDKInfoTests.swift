import XCTest
@testable import PersonalizationSDK

final class SDKInfoTests: XCTestCase {
    func testVersionIsSemver() {
        let parts = SDKInfo.version.split(separator: ".")
        XCTAssertEqual(parts.count, 3)
        XCTAssertTrue(parts.allSatisfy { Int($0) != nil })
    }

    func testPlatform() {
        XCTAssertEqual(SDKInfo.platform, "ios")
    }
}
