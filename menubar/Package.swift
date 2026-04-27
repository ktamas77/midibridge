// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "MidiBridgeMenuBar",
    platforms: [
        .macOS(.v13)
    ],
    products: [
        .executable(name: "MidiBridgeMenuBar", targets: ["MidiBridgeMenuBar"])
    ],
    targets: [
        .executableTarget(
            name: "MidiBridgeMenuBar",
            path: "Sources/MidiBridgeMenuBar"
        )
    ]
)
