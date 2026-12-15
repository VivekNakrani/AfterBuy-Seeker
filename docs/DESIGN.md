# Architecture and data quality

The React Native client stores preferences and watched mints in MMKV. A wallet connection reads native SOL and positive token balances over Solana mainnet RPC. Manual and wallet mints are combined and deduplicated. The app requests up to three briefings concurrently. Wallet connection is optional.

The Node server discovers pools through CoinGecko, selects the first matching tracked pool for market and swap data, checks supported pools for liquidity events, and records periodic reserve and holder observations. A pool is one trading venue. Its figures do not represent every exchange.

## Interpreting signals

| Signal | Trigger or limitation |
| --- | --- |
| Volume | Absolute change of at least 35% and at least $500 between comparable periods |
| Price | Absolute move of at least 8% and at least $500 in current volume |
| Selling | At least five qualifying swaps per period, current sell share of at least 60%, a rise of at least 15 percentage points and an increase in sold dollars at least equal to the threshold |
| Removals | Evidence starts at $500. The largest removal becomes a highlight at $1,000. |
| Holders | Compare the same addresses across snapshots. Show changes of at least 1% in magnitude. A missing address is not proof of a sale. |
| Reserves | Compare snapshots of the same pool. A dollar-value change may reflect price changes alone. |

Swap thresholds vary by pool volume. Sell share is sold USD divided by combined bought and sold USD among qualifying swaps. Incomplete pagination can prevent a comparison. Missing data is distinct from a measured zero.

Hourly monitoring continues for roughly 24 hours after the last live request while the backend runs. Holder comparisons require distinct provider update times inside the selected window. A fresh installation cannot reconstruct snapshots it never collected. The offline replay reads bundled records and never requests alternative ranges.

## Privacy and maintenance

The backend receives queried mints and time ranges. Those queries may reveal interests. The wallet address is used with the RPC provider, and opening an explorer contacts that provider. No private keys or seed phrases are needed. Do not share environment files, private logs, observation files, local wallet state or signing keys.

- [Server routes and pool selection](../backend/server.mjs)
- [Candle alignment](../backend/market.mjs) and [swap rules](../backend/signals.mjs)
- [Snapshot comparison](../backend/observations.mjs) and [cache](../backend/cache.mjs)
- [Watchlist and onboarding](../src/features/briefing/briefing-screen.tsx) and [evidence tabs](../src/features/briefing/details.tsx)
- [Backend tests](../backend/server.test.mjs) and [simulated screen checks](../tests/screens.cjs)

## Price blind spots

The briefing compares a quiet pool price (absolute change no more than 3%) with substantial underlying events. Full current-period price coverage is required. Volume also needs full previous-period coverage. Swap signals require available trade coverage, liquidity removals must match the priced pool, and holder changes require two timestamps within the window and at least a 5% balance change. Show the strongest qualifying signal per mint, with other evidence available in token details. Shared receipts include the exact window and links. Sorting is display priority, not a financial risk rating.
