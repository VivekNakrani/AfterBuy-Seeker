import { cachePublicRequests, sharedCache } from './cache.mjs'
import { readMarket } from './market.mjs'
import { fileURLToPath } from 'node:url'
import { searchTokens } from './tokens.mjs'
import { monitor } from './observations.mjs'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { findHighlights, finite, readSellPressure, transactionUrl } from './signals.mjs'

const hour = 3600
const network = '/onchain/networks/solana'
const supportedDexes = new Set(['pumpswap', 'meteora-damm-v2'])
const addressPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function declineMessage(status) {
  if (status === 401 || status === 403) return 'Check the CoinGecko key and plan in backend/.env.'
  if (status === 429) return 'CoinGecko rate limit reached. Try again shortly.'
  return 'CoinGecko is temporarily unavailable.'
}

function iso(seconds) {
  return new Date(seconds * 1000).toISOString()
}

export function createCoinGeckoClient({ apiKey, demo = false }) {
  const base = demo ? 'https://api.coingecko.com/api/v3' : 'https://pro-api.coingecko.com/api/v3'
  const headers = { [demo ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key']: apiKey }
  return async (path, params) => {
    const url = new URL(base + path)
    for (const [key, value] of Object.entries(params ?? {})) {
      url.searchParams.set(key, String(value))
    }
    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(8_000),
    }).catch(() => {
      throw new RequestError(502, 'CoinGecko could not be reached. Try again shortly.')
    })
    if (!response.ok) throw new RequestError(response.status, declineMessage(response.status))
    return response.json()
  }
}

async function liquidityEvidence(request, path, start, end, pool) {
  const events = new Map()
  let cursor
  try {
    for (let page = 0; page < 3; page += 1) {
      const result = await request(path, {
        kind: 'remove',
        volume_in_usd_greater_than: 499,
        per_page: 50,
        ...(cursor ? { cursor } : {}),
      })
      if (!Array.isArray(result.data) || !result.meta || !('next_cursor' in result.meta)) {
        return { status: 'partial', events: [...events.values()] }
      }
      for (const { id, attributes } of result.data) {
        const { block_timestamp, kind, tx_hash, volume_in_usd } = attributes ?? {}
        const seconds = Date.parse(block_timestamp) / 1000
        const amountUsd = finite(volume_in_usd)
        const url = transactionUrl(tx_hash)
        if (
          kind === 'remove' &&
          seconds >= start &&
          seconds < end &&
          amountUsd !== null &&
          amountUsd >= 500 &&
          typeof id === 'string' &&
          url
        ) {
          events.set(id, {
            id,
            timestamp: iso(seconds),
            amountUsd,
            transactionUrl: url,
            pool,
          })
        }
      }
      cursor = result.meta.next_cursor
      if (!cursor) break
    }
    return {
      status: cursor ? 'partial' : 'available',
      events: [...events.values()].sort((a, b) => b.amountUsd - a.amountUsd),
    }
  } catch {
    return {
      status: events.size ? 'partial' : 'unavailable',
      events: [...events.values()].sort((a, b) => b.amountUsd - a.amountUsd),
    }
  }
}

function getPool(row, included) {
  const { address, name } = row.attributes
  const dexId = row.relationships.dex?.data?.id ?? ''
  const dex = included.find((item) => item.type === 'dex' && item.id === dexId)?.attributes?.name
  return {
    address,
    name: name ?? address,
    dex: dex ?? (dexId || 'Unknown DEX'),
    url: 'https://www.geckoterminal.com/solana/pools/' + address,
  }
}

async function scanLiquidity({ request, pools, included, start, end, demo }) {
  const selected = demo
    ? []
    : pools
        .filter((pool) => supportedDexes.has(pool.relationships.dex?.data?.id))
        .slice(0, 2)
        .map((row) => getPool(row, included))
  const results = await Promise.all(
    selected.map((pool) =>
      liquidityEvidence(request, network + '/pools/' + pool.address + '/liquidity_events', start, end, pool),
    ),
  )
  const poolsChecked = selected.map((pool, index) => ({
    ...pool,
    status: results[index].status,
  }))
  const events = results.flatMap((result) => result.events).sort((a, b) => b.amountUsd - a.amountUsd)

  let status = 'unsupported'
  if (results.length) {
    if (results.every((result) => result.status === 'available')) status = 'available'
    else if (results.every((result) => result.status === 'unavailable')) status = 'unavailable'
    else status = 'partial'
  }
  return { status, events, poolsChecked, minimumUsd: 500 }
}

export function createBriefingService({ request, demo = false, now = Date.now, observe, maxRangeDays = Infinity }) {
  const read = sharedCache({ now })

  async function loadBriefing(mint, start, end, replay) {
    const tokenId = 'solana_' + mint
    const discovery = await request(network + '/tokens/' + mint + '/pools', {
      include: 'base_token,quote_token,dex',
    }).catch((error) => {
      if (error.status === 404) throw new RequestError(404, 'CoinGecko has no tracked pool for this mint.')
      throw error
    })

    const pools = (discovery.data ?? []).filter(
      (row) =>
        ['base_token', 'quote_token'].some((role) => row.relationships?.[role]?.data?.id === tokenId) &&
        addressPattern.test(row.attributes?.address ?? ''),
    )
    const pool = pools[0]
    if (!pool) throw new RequestError(404, 'CoinGecko has no tracked pool for this mint.')

    const included = discovery.included ?? []
    const token = included.find((item) => item.id === tokenId)?.attributes
    const path = network + '/pools/' + pool.attributes.address
    const previousStart = start - (end - start)
    const [{ market, metadata }, liquidity, sellPressure, observations] = await Promise.all([
      readMarket({ request, path, mint, previousStart, start, end }),
      scanLiquidity({ request, pools, included, start, end, demo }),
      readSellPressure({
        request,
        path: path + '/trades/range',
        mint,
        previousStart,
        start,
        end,
        volume24h: finite(pool.attributes.volume_usd?.h24),
        demo,
      }),
      observe
        ? observe(mint, pool.attributes, { start: start * 1000, end: end * 1000, replay }).catch(() => null)
        : null,
    ])
    const metaToken = [metadata?.base, metadata?.quote].find((item) => item?.address === mint)
    return {
      token: {
        mint,
        symbol: token?.symbol ?? metaToken?.symbol ?? null,
        image: token?.image_url,
        name: token?.name,
      },
      pool: getPool(pool, included),
      window: {
        previousStart: iso(previousStart),
        start: iso(start),
        end: iso(end),
      },
      observations,
      replay,
      market,
      liquidity,
      sellPressure,
      highlights: findHighlights({ market, liquidity, sellPressure }),
    }
  }

  return async function getBriefing(mint, replayEnd = null, rangeStart = null) {
    if (!addressPattern.test(mint ?? '')) throw new RequestError(400, 'Enter a Solana token mint address.')
    const requestedEnd = replayEnd === null ? now() : Date.parse(replayEnd)
    if (!Number.isFinite(requestedEnd) || requestedEnd > now() || requestedEnd < Date.UTC(2020, 0)) {
      throw new RequestError(400, 'Use a valid past date and time for replay.')
    }

    const custom = rangeStart !== null
    const end = custom ? requestedEnd / 1000 : Math.floor(requestedEnd / (hour * 1000)) * hour
    const start = custom ? Date.parse(rangeStart) / 1000 : end - 8 * hour
    if (
      custom &&
      (!replayEnd ||
        !Number.isFinite(start) ||
        start < Date.UTC(2020, 0) / 1000 ||
        start >= end ||
        start % 60 ||
        end % 60)
    ) {
      throw new RequestError(400, 'Choose a start before the end, using whole minutes.')
    }
    if (end - start > maxRangeDays * 86400)
      throw new RequestError(400, 'Choose a time range of at most ' + maxRangeDays + ' days.')
    const replay = replayEnd !== null
    const key = [mint, start, end, replay].join(':')
    return read(key, 5 * 60_000, () => loadBriefing(mint, start, end, replay))
  }
}

export function createHandler(getBriefing, client) {
  const search = sharedCache()
  return async function handle(request, response) {
    const url = new URL(request.url, 'http://localhost')
    const reply = (status, data) => {
      response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
      })
      response.end(JSON.stringify(data))
    }
    if (request.method !== 'GET') return reply(405, { error: 'Use GET.' })
    if (url.pathname === '/health') return reply(200, { ok: true })
    try {
      if (url.pathname === '/api/search' && client) {
        const query = url.searchParams.get('q')?.trim()
        if (!query || query.length > 100) return reply(400, { error: 'Enter a token name or mint.' })
        const term = addressPattern.test(query) ? query : query.toLowerCase()
        return reply(200, await search(term, 30 * 60_000, () => searchTokens(client, term)))
      }
      if (url.pathname !== '/api/briefing') return reply(404, { error: 'Route not found.' })
      return reply(
        200,
        await getBriefing(url.searchParams.get('mint'), url.searchParams.get('end'), url.searchParams.get('start')),
      )
    } catch (error) {
      const status = [400, 404, 429].includes(error.status) ? error.status : 502
      return reply(status, {
        error: error instanceof RequestError ? error.message : 'Briefing unavailable. Try again.',
      })
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const apiKey = process.env.COINGECKO_API_KEY?.trim()
  if (!apiKey) {
    console.error('Set COINGECKO_API_KEY in backend/.env.')
    process.exitCode = 1
  } else {
    const demo = process.env.COINGECKO_PLAN === 'demo'
    const dataDir = process.env.AFTERBUY_DATA_DIR?.trim()
    const directory = dataDir
      ? join(resolve(dataDir), 'cache', demo ? 'demo' : 'pro')
      : fileURLToPath(new URL('../node_modules/.cache/afterbuy/' + (demo ? 'demo' : 'pro') + '/', import.meta.url))
    if (dataDir) mkdirSync(resolve(dataDir), { recursive: true })
    const upstream = createCoinGeckoClient({ apiKey, demo })
    let budgetDay = 0,
      calls = 0,
      active = 0
    const limit = Number(process.env.AFTERBUY_DAILY_CALL_LIMIT || 2500)
    const request = cachePublicRequests(
      async (path, params) => {
        const day = Math.floor(Date.now() / 86400000)
        if (day !== budgetDay) {
          budgetDay = day
          calls = 0
        }
        if (calls >= limit || active >= 12)
          throw new RequestError(429, 'Backend quota or concurrency limit reached. Try again later.')
        calls++
        active++
        try {
          return await upstream(path, params)
        } finally {
          active--
        }
      },
      { directory },
    )
    const host = process.env.HOST ?? '127.0.0.1'
    const port = Number(process.env.PORT ?? 8787)
    const observe = monitor(
      request,
      demo,
      dataDir
        ? pathToFileURL(join(resolve(dataDir), 'observations.json'))
        : new URL('./observations.json', import.meta.url),
    )
    createServer(
      createHandler(
        createBriefingService({
          request,
          demo,
          observe,
          maxRangeDays: Number(process.env.AFTERBUY_MAX_RANGE_DAYS || 31),
        }),
        request,
      ),
    ).listen(port, host, () => {
      console.log('Afterbuy listening on ' + host + ':' + port)
    })
  }
}
