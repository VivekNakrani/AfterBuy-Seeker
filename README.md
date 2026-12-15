<p align="center"><img src="assets/brand/afterbuy.svg" alt="Afterbuy AB monogram" width="104"></p>

# Afterbuy for Solana Seeker

**What changed in your tokens while you were away?** Afterbuy compares the last eight complete hours with the eight before them. Follow a few Solana tokens or connect a wallet, then open a briefing to see which pools changed and when.

In the December 14 replay, PENGU fell **0.63%** in its tracked pool while trading volume climbed **71.47%**. The price chart alone misses that change.

### Price blind spots

Afterbuy automatically finds tokens whose pool price moved 3% or less while substantial volume, selling, liquidity or holder changes were observed. One tap opens the relevant evidence tab. The native Android share sheet creates a timestamped evidence receipt with the exact comparison and pool or transaction link. The replay highlights three genuine examples, including PENGU and $WIF.

## Try it without a wallet

1. Open Afterbuy on Android and choose **Explore a sample briefing** on the welcome screen or below the watchlist.
2. Expand **Price blind spots**. Select **PENGU** to go straight to its volume chart, then tap a bar for the recorded interval.
3. Open the **$WIF** blind spot. Sells rose from about 21% to 66% of qualifying dollar volume. Follow the largest sell to Solscan to inspect the transaction.
4. Share a timestamped evidence receipt using the Android share sheet. Return to the welcome screen for live mode. Connect a Mobile Wallet Adapter wallet or skip it and choose at least three tokens.

The sample contains six archived CoinGecko reports for December 14, 2026, 06:00–14:00 UTC. It works offline after installation. Explorer links require internet. The archive has no holder snapshots. Live data uses the [Railway API](https://afterbuy-seeker-production.up.railway.app/health) by default. Local development can override the URL.

## What you can inspect

| View | Evidence |
| --- | --- |
| Market | Opening and closing prices, interval volume, comparison period and chart gaps |
| Swaps | Buy and sell totals above the displayed threshold, trade count and largest recorded sell |
| Liquidity | Supported pool coverage, removals of $500 or more and recorded reserve changes |
| Holders | Balance changes for addresses present in comparable top-holder snapshots |

Pick a preset or a custom local time range in a live token detail view. Each comparison uses an immediately preceding window of the same length. Afterbuy is read-only and does not place trades.

## Run locally

Use Node.js 22.13+ or 24.3+, npm, Android Studio with its Android SDK and JDK, and an unlocked USB-connected Seeker with debugging authorized. This is a native Expo app. It requires a development build or standalone APK.

```sh
git clone https://github.com/VivekNakrani/AfterBuy-Seeker.git
cd AfterBuy-Seeker
npm ci
cp backend/.env.example backend/.env
```

For live mode, put your CoinGecko API key in the local backend environment file. Keep the key on the server. You can skip the backend and use the sample for an offline review.

```sh
# Terminal 1, for live mode
node --env-file=backend/.env backend/server.mjs
```

```sh
# Terminal 2, from the project root
adb devices
adb reverse tcp:8787 tcp:8787
EXPO_PUBLIC_AFTERBUY_API_URL=http://127.0.0.1:8787 npm run android
```

## Verification

```sh
npm test
node tests/screens.cjs
npx tsc --noEmit
npx eslint src
```

The backend suite uses fixtures. The screen checks simulate native components in light and dark mode. Complete the [device checklist](docs/ANDROID.md#device-checklist) before recording or distributing a build.

## How CoinGecko is used

CoinGecko onchain pool discovery, OHLCV, trade ranges, supported liquidity events and top-holder data power the evidence comparisons. CoinGecko attribution is displayed in the watchlist, search and evidence screens, and shared receipts. See the [API guide](docs/API.md).

## How Solana Mobile is used

The native Expo/React Native client uses the Solana Mobile Wallet Adapter through the wallet UI kit to connect to a wallet on an Android device. It retrieves SOL and SPL/Token-2022 balances using Solana Kit RPC on mainnet, then requests briefings for the associated mints. The app does not request seed phrases or execute transactions. The native share sheet, device-local storage and Android navigation are integrated into the mobile workflow.

## Project guide

- [Build an APK, connect Seeker and troubleshoot](docs/ANDROID.md)
- [Backend configuration, HTTP API, caching and deployment](docs/API.md)
- [Deploy a standalone HTTPS backend on Railway](docs/RAILWAY.md)
- [Architecture, signal rules, privacy and limitations](docs/DESIGN.md)
- [Six archived reports](src/features/briefing/replay.json) and [AB logo](assets/brand/afterbuy.svg)

The app uses React Native, Expo, TypeScript, Solana Mobile Wallet Adapter, Solana Kit, TanStack Query and MMKV. The server uses Node.js and CoinGecko onchain data. External evidence opens on GeckoTerminal and Solscan.

## License and credits

See the [Apache 2.0 license](LICENSE). Space Grotesk is bundled under the [SIL Open Font License](assets/fonts/OFL.txt). CoinGecko provides the market data. Third-party data and marks remain subject to their respective terms.
