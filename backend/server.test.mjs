import assert from 'node:assert/strict'
import test from 'node:test'
import { createBriefingService, createHandler } from './server.mjs'

const mint = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const pool = 'G9YxfMcZQiW7EmsU1Asxuomcm5iQrBDKpbozuTM2iwne'
const secondaryPool = '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9'
const sol = 'So11111111111111111111111111111111111111112'
const tx = 'ya1EoX4PYj6vh3h5iVnqpXrs1K4tB2u1xsYadxU27kbKzGgfNihLgek1qSU68ws3o4VYsngpGFw4HNGqfbKaoVv'
const now = () => Date.parse('2026-12-14T08:18:00Z')
const end = Date.parse('2026-12-14T08:00:00Z') / 1000
const hour = 3600

function fixture({
  missing = false,
  dex = 'pumpswap',
  partial = false,
  priorVolume = 10,
  extraPool = false,
  truncatedTrades = false,
} = {}) {
  const calls = []
  const candles = Array.from({ length: 17 }, (_, index) => [
    end - (16 - index) * hour,
    1,
    2,
    1,
    index === 15 ? 1.02 : 1,
    index < 8 ? priorVolume : 20,
  ])
  if (missing) candles.splice(10, 1)
  function removal(id, timestamp, amount) {
    return { id, attributes: { block_timestamp: timestamp, kind: 'remove', tx_hash: tx, volume_in_usd: amount } }
  }
  function trade(id, timestamp, side, amount) {
    return {
      id,
      attributes: {
        block_timestamp: timestamp,
        from_token_address: side === 'sell' ? mint : sol,
        to_token_address: side === 'sell' ? sol : mint,
        kind: 'buy',
        tx_hash: tx,
        volume_in_usd: String(amount),
      },
    }
  }
  const rows = [
    ...Array.from({ length: 5 }, (_, i) => trade('prior-' + i, '2026-12-13T21:00:00Z', i === 0 ? 'sell' : 'buy', 300)),
    ...Array.from({ length: 5 }, (_, i) =>
      trade('current-' + i, '2026-12-14T05:30:00Z', i === 4 ? 'buy' : 'sell', 400),
    ),
    trade('excluded', '2026-12-14T08:00:00Z', 'buy', 70_000),
    trade('below-floor', '2026-12-14T05:30:00Z', 'buy', 240),
  ]
  function poolRow(address, poolDex) {
    return {
      attributes: { address, name: 'BONK / SOL' },
      relationships: { quote_token: { data: { id: 'solana_' + mint } }, dex: { data: { id: poolDex } } },
    }
  }
  async function request(path, params) {
    calls.push({ path, params })
    if (path.endsWith('/ohlcv/hour')) return { data: { attributes: { ohlcv_list: candles } } }
    if (path.endsWith('/trades/range'))
      return {
        data: params.cursor ? [rows[0]] : rows,
        meta: { next_cursor: truncatedTrades || !params.cursor ? 'more' : null },
      }
    if (path.endsWith('/liquidity_events'))
      return {
        data: params.cursor
          ? []
          : [
              removal('event-in-window', '2026-12-14T05:30:00Z', '1234'),
              removal('event-at-end', '2026-12-14T08:00:00Z', '3333'),
              removal('event-before-start', '2026-12-13T23:59:59Z', '2222'),
            ],
        meta: { next_cursor: partial ? 'more' : null },
      }
    return {
      data: [poolRow(pool, dex), ...(extraPool ? [poolRow(secondaryPool, 'pumpswap')] : [])],
      included: [{ id: 'solana_' + mint, attributes: { symbol: 'BONK' } }],
    }
  }
  return { calls, get: createBriefingService({ request, now }) }
}

test('computes two same-pool windows and keeps boundary removals out', async () => {
  const { get, calls } = fixture()
  const data = await get(mint)
  assert.equal(data.token.symbol, 'BONK')
  assert.equal(data.window.start, '2026-12-14T00:00:00.000Z')
  assert.equal(data.window.end, '2026-12-14T08:00:00.000Z')
  assert.equal(data.market.previousVolumeUsd, 80)
  assert.equal(data.market.volumeUsd, 160)
  assert.equal(data.market.volumeChangePercent, 100)
  assert.ok(Math.abs(data.market.priceChangePercent - 2) < 1e-8)
  assert.equal(data.liquidity.status, 'available')
  assert.deepEqual(
    data.liquidity.events.map(({ id }) => id),
    ['event-in-window'],
  )
  assert.ok(data.liquidity.events[0].transactionUrl.endsWith(tx))
  assert.equal(calls.find(({ path }) => path.endsWith('/ohlcv/hour')).params.before_timestamp, end - 1)
  assert.equal(calls.find(({ path }) => path.endsWith('/ohlcv/hour')).params.token, mint)
  assert.equal(await get(mint), data)
  assert.equal(calls.length, 5)
})

test('preserves market data for unsupported DEXs and missing hours', async () => {
  const { get, calls } = fixture({ missing: true, dex: 'orca' })
  const data = await get(mint)
  assert.equal(data.market.hoursCovered, 7)
  assert.equal(data.market.volumeUsd, null)
  assert.equal(data.market.volumeChangePercent, null)
  assert.equal(data.liquidity.status, 'unsupported')
  assert.equal(calls.length, 4)
})

test('use a secondary supported pool for verified events and keep sell calculations on the primary pool', async () => {
  const { get, calls } = fixture({ dex: 'orca', extraPool: true })
  const data = await get(mint)
  assert.equal(data.pool.address, pool)
  assert.equal(data.liquidity.events[0].pool.address, secondaryPool)
  assert.equal(data.liquidity.poolsChecked[0].address, secondaryPool)
  const tradeRequest = calls.find(({ path }) => path.endsWith('/trades/range'))
  assert.ok(tradeRequest.path.includes(pool))
  assert.equal(tradeRequest.params.token, mint)
  assert.equal(tradeRequest.params.from, end - 16 * hour)
  assert.deepEqual(data.sellPressure.previous, { count: 5, buyUsd: 1200, sellUsd: 300 })
  assert.deepEqual(data.sellPressure.current, { count: 5, buyUsd: 400, sellUsd: 1600 })
  assert.deepEqual(data.highlights, [
    { kind: 'liquidity', priority: 4, eventId: 'event-in-window' },
    { kind: 'sellPressure', priority: 3, previousShare: 20, currentShare: 80 },
  ])
})

test('does not publish an aggregate sell signal when the trade cursor is still open', async () => {
  const { get } = fixture({ truncatedTrades: true })
  const data = await get(mint)
  assert.equal(data.sellPressure.status, 'partial')
  assert.equal(data.sellPressure.current, null)
  assert.ok(!data.highlights.some((item) => item.kind === 'sellPressure'))
  assert.ok(data.highlights.some((item) => item.kind === 'liquidity'))
})

test('highlights a substantial drop in volume even when price barely moves', async () => {
  const { get } = fixture({ priorVolume: 300 })
  const data = await get(mint)
  assert.ok(data.market.volumeChangePercent < -90)
  assert.ok(Math.abs(data.market.priceChangePercent) < 3)
  assert.ok(data.highlights.some((item) => item.kind === 'volume'))
  assert.ok(!data.highlights.some((item) => item.kind === 'price'))
})

test('labels partial event coverage and handles a zero comparison baseline', async () => {
  const { get, calls } = fixture({ partial: true, priorVolume: 0 })
  const data = await get(mint, '2026-12-14T08:00:00Z')
  assert.equal(data.replay, true)
  assert.equal(data.market.previousVolumeUsd, 0)
  assert.equal(data.market.volumeChangePercent, null)
  assert.equal(data.liquidity.status, 'partial')
  assert.equal(data.liquidity.events.length, 1)
  assert.equal(calls.filter(({ path }) => path.endsWith('/liquidity_events')).length, 3)
})

test('checks health, input validation, and the briefing JSON route', async () => {
  const { get } = fixture()
  const handler = createHandler(get)
  async function send(url) {
    const reply = {}
    await handler(
      { method: 'GET', url },
      {
        writeHead(status) {
          reply.status = status
        },
        end(body) {
          reply.body = JSON.parse(body)
        },
      },
    )
    return reply
  }
  assert.deepEqual(await send('/health'), { status: 200, body: { ok: true } })
  assert.equal((await send('/api/briefing?mint=nope')).status, 400)
  const reply = await send('/api/briefing?mint=' + mint)
  assert.equal(reply.status, 200)
  assert.equal(reply.body.pool.address, pool)
})

import { compare } from './observations.mjs'

test('compares by address, skips disappeared holders and avoids comparing different pools', () => {
  const at = Date.now()
  const first = {
    at: at - 3600000,
    updated: at - 3600000,
    reserve: 12000,
    pool,
    holders: [
      { address: 'a', amount: 100, rank: 1 },
      { address: 'b', amount: 90, rank: 2 },
    ],
  }
  const last = {
    at,
    updated: at,
    reserve: 9000,
    pool: secondaryPool,
    holders: [
      { address: 'c', amount: 500, rank: 1 },
      { address: 'a', amount: 65, rank: 2 },
    ],
  }
  const result = compare([first, last], at)
  assert.equal(result.prior, null)
  assert.equal(result.changes.length, 1)
  assert.equal(result.changes[0].pct, -35)
  assert.equal(compare([first, { ...last, pool }], at).prior, 12000)
  assert.equal(compare([first, { ...last, updated: first.updated }], at).changes.length, 0)
  assert.equal(compare([first, last], at + 9 * 3600000), null)
})

test('search filters nonmatching pair tokens, deduplicates results and respects exact mint case', async () => {
  const { searchTokens } = await import('./tokens.mjs')
  const bonk = { id: 'solana_' + mint, attributes: { address: mint, symbol: 'BONK', name: 'Bonk' } }
  const other = { id: 'solana_' + sol, attributes: { address: sol, symbol: 'SOL', name: 'Solana' } }
  const search = async (path, params) => {
    assert.equal(path, '/onchain/search/pools')
    assert.equal(params.network, 'solana')
    return { included: [bonk, other, bonk] }
  }
  assert.deepEqual(
    (await searchTokens(search, 'bOnK')).map((t) => t.mint),
    [mint],
  )
  const exact = await searchTokens(async (path) => {
    assert.equal(path, '/onchain/networks/solana/tokens/' + mint)
    return { data: bonk }
  }, mint)
  assert.equal(exact[0].mint, mint)
  assert.deepEqual(await searchTokens(async () => ({ data: other }), mint), [])
})

test('chart includes opening price and eight hourly closes with gaps preserved', async () => {
  const { get } = fixture({ missing: true })
  const { market } = await get(mint)
  assert.equal(market.prices.length, 9)
  assert.equal(market.prices[0], market.startPriceUsd)
  assert.equal(market.prices.at(-1), market.endPriceUsd)
  assert.ok(market.prices.includes(null))
})

test('many users share one briefing and separate ranges are cached independently', async () => {
  const { get, calls } = fixture()
  const users = await Promise.all(Array.from({ length: 25 }, () => get(mint)))
  assert.ok(users.every((b) => b === users[0]))
  assert.equal(calls.length, 5)
  const custom = await get(mint, '2026-12-14T08:00:00Z', '2026-12-14T04:00:00Z')
  assert.equal(custom.market.volumeUsd, 80)
  assert.equal(custom.market.previousVolumeUsd, 80)
  assert.equal(custom.window.previousStart, '2026-12-14T00:00:00.000Z')
  assert.equal(await get(mint, '2026-12-14T09:00:00+01:00', '2026-12-14T05:00:00+01:00'), custom)
  assert.equal(calls.length, 10)
  await assert.rejects(get(mint, '2026-12-14T08:00:00Z', '2026-12-14T08:01:00Z'), /before the end/)
  await assert.rejects(get(mint, '2026-12-14T08:13:00Z', '2026-12-14T08:00:05Z'), /whole minutes/)
})

test('warm public cache survives restart, expires, and retries failed requests', async (t) => {
  const { mkdtemp, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { cachePublicRequests } = await import('./cache.mjs')
  const directory = await mkdtemp(join(tmpdir(), 'afterbuy-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  let calls = 0,
    time = Date.now()
  const client = () =>
    cachePublicRequests(
      async (path) => {
        calls++
        if (path === '/error' && calls === 3) throw new Error('recoverable')
        return { id: calls }
      },
      { directory, now: () => time },
    )
  const first = client()
  const response = await first('/pools', { b: 1, a: 2 })
  assert.deepEqual(await client()('/pools', { a: 2, b: 1 }), response)
  assert.equal(calls, 1)
  time += 301000
  assert.equal((await first('/pools', { b: 1, a: 2 })).id, 2)
  await assert.rejects(first('/error'), /recoverable/)
  assert.equal((await first('/error')).id, 4)
})

test('simultaneous searches share case-insensitive names while preserving mint case', async () => {
  let calls = 0
  const handler = createHandler(null, async (path) => {
    calls++
    if (path.endsWith('/pools')) return { included: [] }
    return { data: null }
  })
  const send = (q) =>
    handler(
      { url: '/api/search?q=' + q, method: 'GET' },
      { writeHead: (status) => assert.equal(status, 200), end() {} },
    )
  await Promise.all(['bonk', 'BONK', 'Bonk'].map(send))
  assert.equal(calls, 1)
  await Promise.all([mint, mint, mint.replace('D', 'd')].map(send))
  assert.equal(calls, 3)
})

test('minute edges and long-range pages cover exactly two consecutive periods', async () => {
  const { readMarket } = await import('./market.mjs')
  const request = async (path, { limit, before_timestamp, aggregate = 1 }) => {
    assert.ok(limit > 0 && limit <= 1000 && Number.isInteger(limit))
    const step = path.endsWith('/day') ? 86400 : path.endsWith('/hour') ? 3600 : aggregate * 60
    assert.equal((before_timestamp + 1) % step, 0)
    const ohlcv_list = Array.from({ length: limit }, (_, i) => {
      const at = before_timestamp + 1 - (i + 1) * step
      return [at, at, 0, 0, at + step, step]
    })
    return { data: { attributes: { ohlcv_list } } }
  }
  const finish = end - 17 * 60
  for (const minutes of [1, 55, 121, 480, 611, 1440, 10080, 21240, 612345]) {
    const duration = minutes * 60
    const { market } = await readMarket({
      request,
      mint,
      path: '/pool',
      start: finish - duration,
      end: finish,
      previousStart: finish - duration * 2,
    })
    assert.equal(market.startPriceUsd, finish - duration)
    assert.equal(market.endPriceUsd, finish)
    assert.equal(market.volumeUsd, duration)
    assert.equal(market.previousVolumeUsd, duration)
    assert.equal(
      market.hourly.reduce((a, b) => a + b, 0),
      duration,
    )
    assert.equal(market.times.length, market.prices.length)
    assert.equal(market.times.at(-1), finish * 1000)
  }
})
