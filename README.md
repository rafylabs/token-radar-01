# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/rafylabs/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/rafylabs/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token-launch **radar**: it reads a frozen DefiLlama snapshot and ranks protocols
that record no token yet by what a token would plausibly be worth if the protocol's
record stayed as it is — then gives a concrete farm plan for each.

- **Full watchlist coverage** — every one of the snapshot's 40 no-token protocols is
  ranked, alongside the highest-TVL pre-token protocols below the floor (178 rows).
- **Category-aware value model** — implied value is derived from the snapshot's own
  figures (TVL, 7-day change, time since listing) and weighted by category, so RWA,
  DEX and infrastructure are valued differently from risk-curation vaults; each row
  shows its breakdown.
- **Live vs. pre-token contrast** — protocols that already trade a token are kept as
  benchmarks and set apart from the ones still ahead of a launch.
- **Concrete farm plans** — each protocol carries ordered steps with cost and time.
- **Sortable, filterable dashboard** with a per-protocol detail view; deterministic,
  standard-library-only `main.ts` (same bytes on every run, no network).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=pakmb191&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
