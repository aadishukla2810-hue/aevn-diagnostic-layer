// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "AEVNObserver",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "aevn-observer", targets: ["AEVNObserver"])
    ],
    targets: [
        .executableTarget(
            name: "AEVNObserver",
            swiftSettings: [
                .swiftLanguageMode(.v5),
                .unsafeFlags(["-parse-as-library"])
            ]
        )
    ]
)
