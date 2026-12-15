# Railway deployment

Afterbuy's backend is a Node-only Docker service. Use the repository root on Railway and deploy the GitHub main branch. Railway discovers the Dockerfile and railway.json. Configure the following service variables through Railway, never GitHub.

| Variable | Value |
|---|---|
| COINGECKO_API_KEY | Your private CoinGecko key |
| COINGECKO_PLAN | analyst for the Analyst key, demo for Demo |
| HOST | 0.0.0.0 |
| AFTERBUY_DATA_DIR | /data |
| AFTERBUY_DAILY_CALL_LIMIT | 2500 (adjust within your provider quota) |
| AFTERBUY_MAX_RANGE_DAYS | 31 |

Attach a Railway volume mounted at /data, keep the service running, and generate an HTTPS public domain in Settings. Railway metered hosting and storage may incur charges under your plan. Disable sleep if overnight monitoring is required.

Check the domain before building Android:

```sh
curl -fsS https://YOUR-DOMAIN/health
curl -fsS 'https://YOUR-DOMAIN/api/briefing?mint=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
```

Set `EXPO_PUBLIC_AFTERBUY_API_URL=https://YOUR-DOMAIN` before bundling the app, and regenerate the JS bundle whenever the endpoint changes. Install or sideload the APK on the Seeker. No ADB forwarding or local backend is required for a correctly configured hosted build.

The public service caps uncached upstream calls per UTC day per process, concurrent provider requests, custom range length and active snapshot mints. These are basic safeguards, not an authenticated public production API. Monitor quota usage and errors. Provider quota counters reset on restart.
