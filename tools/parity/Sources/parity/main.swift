// Scores random gardens with the app's own engine, for tools/check.mjs to score again with the site's.
import Foundation
import GardenEngine

struct Random: RandomNumberGenerator { var s: UInt64; mutating func next() -> UInt64 { s = s &* 6364136223846793005 &+ 1442695040888963407; return s ^ (s >> 29) } }
var rng = Random(s: 24)
let days = try JSONDecoder().decode([DailyPuzzle].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
for (n, day) in days.enumerated() {
    let table = ShadeTable(level: day.level)
    var tries = (0..<40).map { _ in zip(table.freeTiles.shuffled(using: &rng), day.level.inventory).map { Placement(tile: $0, kind: $1) } }
    tries += Solver(table: table).solve(cap: 8).solutions
    for t in tries {
        let spots = t.map { "\($0.kind.rawValue):\($0.tile.c):\($0.tile.r)" }.joined(separator: " ")
        print(n, table.litMasks(t).map(String.init).joined(separator: ","), table.isSolved(t) ? 1 : 0, spots)
    }
}
