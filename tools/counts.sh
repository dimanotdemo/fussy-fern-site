#!/bin/sh
# How today's garden is doing, day by day: tools/counts.sh [live|preview]
site=live; [ "$1" = preview ] && site=preview
cd "$(dirname "$0")/.." && npx wrangler d1 execute fussy-fern-counts --remote --command "SELECT day, garden, $(for e in opened started solved shared store; do printf "SUM(CASE event WHEN '%s' THEN total ELSE 0 END) AS %s, " $e $e; done | sed 's/, $//') FROM counts WHERE site = '$site' GROUP BY day, garden ORDER BY day DESC, garden DESC LIMIT 60" --json | python3 -I -c '
import json, sys
rows = json.load(sys.stdin)[0]["results"]; heads = ["day", "garden", "opened", "started", "solved", "shared", "store"]
for r in [heads] + [[r[h] for h in heads] for r in rows]: print("{:<12}{:>7}{:>8}{:>9}{:>8}{:>8}{:>7}".format(*r))'
