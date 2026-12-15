# Backend and API

Run one Node.js process from the project root with a persistent writable backend folder. Copy `backend/.env.example` to `backend/.env` and supply the key there.

```sh
node --env-file=backend/.env backend/server.mjs
```

| Variable | Location | Meaning |
| --- | --- | --- |
| COINGECKO_API_KEY | Server | Required for live requests. Never embed it in an APK. |
| COINGECKO_PLAN | Server | Use demo for a Demo key. The analyst example uses the Pro host. Coverage depends on the plan. |
| HOST, PORT | Server | Defaults to 127.0.0.1 and 8787. |
| EXPO_PUBLIC_AFTERBUY_API_URL | App build | Public API origin. Defaults to the hosted Railway HTTPS address. Override with http://127.0.0.1:8787 for USB development. |
| EXPO_PUBLIC_AFTERBUY_REPLAY_END | App build | Optional past ISO timestamp for dated API requests. Unset for live mode. |

## GET endpoints

```sh
base=http://127.0.0.1:8787
mint=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
curl -fsS "$base/health"
curl -fsS "$base/api/search?q=bonk"
curl -fsS "$base/api/briefing?mint=$mint"
curl -fsS "$base/api/briefing?mint=$mint&start=2026-12-14T06:00:00Z&end=2026-12-14T14:00:00Z"
```

- **/health** returns `{"ok":true}` for a running process. It does not validate provider access.
- **/api/search** accepts a nonempty q up to 100 characters. Results contain token mints and available metadata. Mint addresses are case-sensitive.
- **/api/briefing** requires a Solana mint. With only end supplied, the server rounds down to the hour and selects eight hours. Custom start and end must be whole minutes, in order, from 2020 onwards, with end no later than now.

Briefings include token and pool identity, window boundaries, replay status, market candles summarized for charting, liquidity coverage, sell pressure, observations and ranked highlights. See [the response types](../src/features/briefing/briefing-data.ts) and [archived examples](../src/features/briefing/replay.json). Missing coverage may produce nulls or partial sections even with HTTP 200.

Errors use a JSON error string. Check 400 for input, 404 for a missing route or pool, 405 for non-GET requests, 429 for rate limits and 502 for upstream problems. Check the key and plan before retrying unavailable provider features.

## Hosting

Keep the server awake for hourly samples. Persist `backend/observations.json` on a writable volume and use a single writer. Provider cache files under `node_modules/.cache/afterbuy` are expendable. Briefings cache for five minutes, searches for thirty minutes, and historical candle and trade requests for one hour. Concurrent identical requests share work.

For a remote deployment use a secret manager, set HOST to 0.0.0.0 only behind appropriate network controls, terminate HTTPS and set the public URL before rebuilding Android. The sample server lacks user authentication and per-client rate limits. Add access controls, request quotas, range limits and monitoring before public exposure. Verify the provider plan permits the intended data distribution.
