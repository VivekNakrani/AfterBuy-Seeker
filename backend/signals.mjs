const transactionPattern = /^[1-9A-HJ-NP-Za-km-z]{64,100}$/

export function finite(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function transactionUrl(signature) {
  return typeof signature === 'string' && transactionPattern.test(signature)
    ? 'https://solscan.io/tx/' + signature
    : null
}

const emptyTradeWindow = () => ({ count: 0, buyUsd: 0, sellUsd: 0 })

export async function readSellPressure({ request, path, mint, previousStart, start, end, volume24h, demo }) {
  const minimumUsd = volume24h === null ? 250 : Math.min(1_000, Math.max(50, Math.round(volume24h / 50_000) * 50))
  const unavailable = (status) => ({ status, minimumUsd, previous: null, current: null, largestSell: null })
  if (demo) return unavailable('unsupported')

  const params = {
    token: mint,
    per_page: 300,
    trade_volume_in_usd_greater_than: minimumUsd,
    include_anomalous: false,
  }
  const previous = emptyTradeWindow()
  const current = emptyTradeWindow()
  const seen = new Set()
  let largestSell = null
  try {
    // The provider accepts at most 30 days per trade range.
    for (let from = previousStart; from < end; from += 30 * 86400) {
      const to = Math.min(end, from + 30 * 86400)
      let cursor
      for (let page = 0; page < 3; page += 1) {
        const result = await request(path, { ...params, from, to, ...(cursor ? { cursor } : {}) })
        if (!Array.isArray(result.data) || !result.meta || !('next_cursor' in result.meta)) {
          return unavailable('partial')
        }

        for (const { id, attributes } of result.data) {
          const { block_timestamp, from_token_address, to_token_address, tx_hash, volume_in_usd } = attributes ?? {}
          const timestamp = Date.parse(block_timestamp) / 1000
          const amountUsd = finite(volume_in_usd)
          if (!Number.isFinite(timestamp) || amountUsd === null || typeof id !== 'string') {
            return unavailable('partial')
          }
          if (timestamp < previousStart || timestamp >= end || seen.has(id) || amountUsd <= minimumUsd) continue
          const soldMint = from_token_address === mint
          const boughtMint = to_token_address === mint
          if (soldMint === boughtMint) return unavailable('partial')
          seen.add(id)

          const bucket = timestamp < start ? previous : current
          bucket.count += 1
          if (boughtMint) {
            bucket.buyUsd += amountUsd
          } else {
            bucket.sellUsd += amountUsd
            if (bucket === current && (!largestSell || amountUsd > largestSell.amountUsd)) {
              largestSell = { amountUsd, timestamp: block_timestamp, transactionUrl: transactionUrl(tx_hash) }
            }
          }
        }

        cursor = result.meta.next_cursor
        if (!cursor) break
      }
      if (cursor) return unavailable('partial')
    }
    return { status: 'available', minimumUsd, previous, current, largestSell }
  } catch {
    return unavailable(seen.size > 0 ? 'partial' : 'unavailable')
  }
}

function sellShare(window) {
  const total = window.buyUsd + window.sellUsd
  return total > 0 ? (100 * window.sellUsd) / total : 0
}

export function findHighlights({ market, liquidity, sellPressure }) {
  const highlights = []
  const biggestRemoval = liquidity.events[0]
  if (biggestRemoval && biggestRemoval.amountUsd >= 1_000) {
    highlights.push({ kind: 'liquidity', priority: 4, eventId: biggestRemoval.id })
  }

  const { previous, current, minimumUsd } = sellPressure
  if (previous && current && previous.count >= 5 && current.count >= 5) {
    const previousShare = sellShare(previous)
    const currentShare = sellShare(current)
    if (currentShare >= 60 && currentShare - previousShare >= 15 && current.sellUsd - previous.sellUsd >= minimumUsd) {
      highlights.push({ kind: 'sellPressure', priority: 3, previousShare, currentShare })
    }
  }

  const { priceChangePercent, volumeChangePercent, volumeUsd, previousVolumeUsd } = market
  if (
    volumeChangePercent !== null &&
    volumeUsd !== null &&
    previousVolumeUsd !== null &&
    Math.abs(volumeChangePercent) >= 35 &&
    Math.abs(volumeUsd - previousVolumeUsd) >= 500
  ) {
    highlights.push({ kind: 'volume', priority: 2 })
  }

  if (priceChangePercent !== null && volumeUsd !== null && Math.abs(priceChangePercent) >= 8 && volumeUsd >= 500) {
    highlights.push({ kind: 'price', priority: 1 })
  }
  return highlights
}
