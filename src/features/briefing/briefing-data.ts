import { address } from '@solana/kit'
import type { Address } from '@solana/kit'
import { createMMKV } from 'react-native-mmkv'
import { mainnetRpc } from '@/features/wallet/data-access/mainnet-rpc'

export const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
export const SOL = 'So11111111111111111111111111111111111111112'
export type Token = {
  mint: string
  symbol: string | null
  image?: string
  name?: string
}
export const popular: Token[] = [
  {
    mint: SOL,
    symbol: 'SOL',
    name: 'Solana',
    image: 'https://coin-images.coingecko.com/coins/images/4128/small/solana.png',
  },
  {
    mint: BONK,
    symbol: 'BONK',
    name: 'Bonk',
    image: 'https://coin-images.coingecko.com/coins/images/28600/small/bonk.jpg',
  },
  {
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    symbol: 'JUP',
    name: 'Jupiter',
    image: 'https://coin-images.coingecko.com/coins/images/34188/small/jup.png',
  },
  {
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    symbol: 'USDC',
    name: 'USD Coin',
    image: 'https://coin-images.coingecko.com/coins/images/6319/small/usdc.png',
  },
  {
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    symbol: 'WIF',
    name: 'dogwifhat',
    image: 'https://coin-images.coingecko.com/coins/images/33566/small/dogwifhat.jpg',
  },
  {
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    symbol: 'RAY',
    name: 'Raydium',
    image: 'https://coin-images.coingecko.com/coins/images/13928/small/PSigc4ie_400x400.jpg',
  },
]

export const storage = createMMKV({ id: 'afterbuy' })
const watchlistKey = 'watched-mints'
const tokenPrograms = [
  address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
  address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'),
]

export type Range = { start: number; end: number }
type Market = {
  times?: number[]
  prices?: (number | null)[]
  hourly?: (number | null)[]
  previousVolumeUsd: number | null
  volumeUsd: number | null
  volumeChangePercent: number | null
  startPriceUsd: number | null
  endPriceUsd: number | null
  priceChangePercent: number | null
  previousHoursCovered: number
  hoursCovered: number
}

type Coverage = 'unsupported' | 'unavailable' | 'partial' | 'available'
type Pool = { name: string; address: string; dex: string; url: string }
type TradeWindow = { count: number; buyUsd: number; sellUsd: number }

export type Highlight = { priority: number } & (
  | { kind: 'liquidity'; eventId: string }
  | { kind: 'sellPressure'; previousShare: number; currentShare: number }
  | { kind: 'volume' }
  | { kind: 'price' }
)

export type Briefing = {
  token: Token
  pool: Pool
  window: { previousStart: string; start: string; end: string }
  observations?: {
    at: number
    since: number
    pool: string
    reserve: number | null
    prior: number | null
    priorAt?: number
    before?: number
    after?: number
    changes: {
      rank: number
      address: string
      amount: number
      current: number
      pct: number
      label?: string
    }[]
  } | null
  replay: boolean
  market: Market
  liquidity: {
    status: Coverage
    events: {
      id: string
      timestamp: string
      amountUsd: number
      transactionUrl: string
      pool?: Pool
    }[]
    minimumUsd?: number
    poolsChecked?: (Pool & { status: Coverage })[]
  }
  sellPressure?: {
    status: Coverage
    minimumUsd: number
    previous: TradeWindow | null
    current: TradeWindow | null
    largestSell: {
      amountUsd: number
      timestamp: string
      transactionUrl: string | null
    } | null
  }
  highlights?: Highlight[]
}

export function readWatchlist(): string[] {
  try {
    const value: unknown = JSON.parse(storage.getString(watchlistKey) ?? '[]')
    return Array.isArray(value) ? value.filter((mint) => typeof mint === 'string') : []
  } catch {
    return []
  }
}

export function saveWatchlist(watchlist: string[]) {
  storage.set(watchlistKey, JSON.stringify(watchlist))
}

const base = (process.env.EXPO_PUBLIC_AFTERBUY_API_URL || 'https://afterbuy-seeker-production.up.railway.app').replace(
  /\/$/,
  '',
)

async function requestBriefing(mint: string, signal: AbortSignal, range?: Range): Promise<Briefing> {
  const params = new URLSearchParams({ mint })
  const replayEnd = process.env.EXPO_PUBLIC_AFTERBUY_REPLAY_END
  if (range) {
    params.set('start', new Date(range.start).toISOString())
    params.set('end', new Date(range.end).toISOString())
  } else if (replayEnd) params.set('end', replayEnd)
  const response = await fetch(base + '/api/briefing?' + params, {
    signal,
  }).catch((error: unknown) => {
    if (signal.aborted) throw error
    throw new Error('Can’t reach the Afterbuy market server. Check your connection to ' + base + '.')
  })
  const body = (await response.json()) as Briefing & { error?: string }
  if (!response.ok) throw new Error(body.error ?? 'Briefing unavailable.')
  return body
}

// Only start a few pool scans at a time, even for large wallets.
const waiting: (() => void)[] = []
let active = 0
export async function fetchBriefing(mint: string, signal: AbortSignal, range?: Range) {
  if (active >= 3) await new Promise<void>((resolve) => waiting.push(resolve))
  else active++
  try {
    if (signal.aborted) throw new Error('Cancelled')
    return await requestBriefing(mint, signal, range)
  } finally {
    const next = waiting.shift()
    if (next) next()
    else active--
  }
}

export async function searchTokens(query: string, signal: AbortSignal): Promise<Token[]> {
  const response = await fetch(base + '/api/search?q=' + encodeURIComponent(query), { signal })
  if (response.status === 404) return []
  if (!response.ok) throw new Error('Token search unavailable. Try again.')
  const tokens: Token[] = await response.json()
  return tokens.filter((t) => {
    try {
      return !!address(t.mint)
    } catch {
      return false
    }
  })
}

export async function fetchWallet(owner: Address, signal: AbortSignal) {
  const [native, ...accounts] = await Promise.all([
    mainnetRpc.getBalance(owner).send({ abortSignal: signal }),
    ...tokenPrograms.map((programId) =>
      mainnetRpc
        .getTokenAccountsByOwner(owner, { programId }, { encoding: 'jsonParsed' })
        .send({ abortSignal: signal }),
    ),
  ] as const)
  const balances = new Map<string, number>()
  const sol = Number(native.value) / 1e9
  if (sol > 0) balances.set(SOL, sol)
  for (const result of accounts) {
    for (const { account } of result.value) {
      const data = account.data as {
        parsed?: {
          info?: { mint?: string; tokenAmount?: { uiAmountString?: string } }
        }
      }
      const info = data.parsed?.info
      const amount = Number(info?.tokenAmount?.uiAmountString)
      if (info?.mint && Number.isFinite(amount) && amount > 0) {
        balances.set(info.mint, (balances.get(info.mint) ?? 0) + amount)
      }
    }
  }
  return { sol, balances }
}
