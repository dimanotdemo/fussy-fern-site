// swift-tools-version: 6.2
import Foundation
import PackageDescription

// GARDEN_ENGINE is the app's Packages/GardenEngine folder.
let engine = ProcessInfo.processInfo.environment["GARDEN_ENGINE"]!
let package = Package(
    name: "parity",
    platforms: [.macOS(.v26)],
    dependencies: [.package(name: "GardenEngine", path: engine)],
    targets: [.executableTarget(name: "parity", dependencies: ["GardenEngine"])]
)
