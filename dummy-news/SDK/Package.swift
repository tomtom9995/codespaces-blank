// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "PersonalizationSDK",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "PersonalizationSDK", targets: ["PersonalizationSDK"])
    ],
    targets: [
        .target(name: "PersonalizationSDK"),
        .testTarget(name: "PersonalizationSDKTests", dependencies: ["PersonalizationSDK"])
    ]
)
