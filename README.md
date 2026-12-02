# CBBTC pullback recovery

[![make.fun - btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/GITLXR/cbbtc-pullback-bot/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/GITLXR/cbbtc-pullback-bot/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)


This long-only paper bot trades a recovery toward the median of the preceding
60 one-minute closes. It waits for the current close to beat all three preceding
closes. A missing bar resets the signal history. The previous hour's median
becomes the profit target and stays fixed for the life of the trade.

At entry, the distance to the target must cover twice the estimated round-trip
cost. The estimate uses both legs' fees, modeled slippage and price impact at
the current pool depth, rounding impact up and allowing at least 26 bps for
the round trip. The target is a hypothesis about a rebound, not a forecast
of its probability.

## Risk controls

- Spend 70% of marked equity at entry. Hold one position and never add to it.
- Track peak equity starting with the initial 1,000 USDC. At 15% drawdown,
  cut new entries to 35%. At 20%, sell any holding and stay in cash for the
  rest of the replay.
- Exit on a close 2% below the actual buy fill, a close reaching the target,
  or 120 elapsed bars from the fill. Retry a triggered exit until flat.
- Limit every order to 100 bps slippage. Orders execute at the next available
  scheduled open subject to acceptance. Gaps and rejected sells can carry the
  realized loss beyond a stop threshold.

Run with Node's TypeScript support using `node main.ts`. The vendored SDK
reads protocol messages from stdin and writes replies to stdout. Decisions use
only the replay stream and require no randomness.
