// swift-tools-version:5.9
import PackageDescription

// UI-free app logic (models, consent, data layer, tracking) so it can be
// built and tested with `swift test` on any platform, including Linux.
let package = Package(
    name: "DummyNewsCore",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "DummyNewsCore", targets: ["DummyNewsCore"])
    ],
    dependencies: [
        .package(path: "../../SDK")
    ],
    targets: [
        .target(name: "DummyNewsCore", dependencies: [
            .product(name: "PersonalizationSDK", package: "SDK")
        ]),
        .testTarget(name: "DummyNewsCoreTests", dependencies: ["DummyNewsCore"])
    ]
)
