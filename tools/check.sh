#!/bin/sh
# The whole check, against the app's code: tools/check.sh <app checkout> [branch or commit]
set -e
here=$(cd "$(dirname "$0")" && pwd); tmp=$(mktemp -d); trap 'rm -r "$tmp"' EXIT
git -C "$1" archive "${2:-origin/v1-vertical-slice}" Packages/GardenEngine FussyFern/Resources/dailies.json | tar -x -C "$tmp"
cp -R "$here/parity" "$tmp/parity"; days="$tmp/FussyFern/Resources/dailies.json"
GARDEN_ENGINE="$tmp/Packages/GardenEngine" swift run -c release --package-path "$tmp/parity" parity "$days" > "$tmp/scored.txt"
node "$here/check.mjs" "$days" "$tmp/scored.txt"
