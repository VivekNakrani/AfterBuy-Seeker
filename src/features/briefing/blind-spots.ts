import type { Briefing } from './briefing-data'
import { money, pct } from './format'

export type EvidenceSection = 'Market' | 'Swaps' | 'Liquidity' | 'Holders'
export type BlindSpot = {
  data: Briefing
  section: EvidenceSection
  metric: string
  comparison: string
  evidence: string
  sourceUrl: string
  score: number
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
export const QUIET_PRICE_LIMIT = 3

// These are observations over the selected period, not predictions or a risk score.
// No signal is inferred from missing data or incomplete candle coverage.
export function blindSpots(data: Briefing): BlindSpot[] {
  const { market: m, liquidity, sellPressure: flow, observations: obs, pool } = data
  const hours = (Date.parse(data.window.end) - Date.parse(data.window.start)) / 3600000
  if (
    !finite(m.priceChangePercent) ||
    !finite(hours) ||
    hours <= 0 ||
    m.hoursCovered < hours - 0.00001 ||
    !finite(m.hoursCovered) ||
    Math.abs(m.priceChangePercent) > QUIET_PRICE_LIMIT
  )
    return []
  const found: BlindSpot[] = []
  function add(
    section: EvidenceSection,
    metric: string,
    comparison: string,
    evidence: string,
    score: number,
    sourceUrl = pool.url,
  ) {
    found.push({ data, section, metric, comparison, evidence, score, sourceUrl })
  }
  for (const item of data.highlights ?? []) {
    if (
      item.kind === 'volume' &&
      finite(m.volumeChangePercent) &&
      finite(m.previousVolumeUsd) &&
      finite(m.volumeUsd) &&
      finite(m.previousHoursCovered) &&
      m.previousHoursCovered >= hours - 0.00001
    ) {
      add(
        'Market',
        'Trading volume',
        pct(m.volumeChangePercent),
        money(m.previousVolumeUsd) + ' → ' + money(m.volumeUsd) + ' vs previous period',
        50 + Math.min(Math.abs(m.volumeChangePercent), 300) / 10,
      )
    }
    if (
      item.kind === 'sellPressure' &&
      flow?.status === 'available' &&
      flow.previous &&
      flow.current &&
      finite(item.previousShare) &&
      finite(item.currentShare)
    ) {
      const pp = item.currentShare - item.previousShare
      add(
        'Swaps',
        'Sell share',
        '+' + pp.toFixed(1) + ' pp',
        item.previousShare.toFixed(1) +
          '% → ' +
          item.currentShare.toFixed(1) +
          '% of swaps by USD, above ' +
          money(flow.minimumUsd),
        65 + Math.min(pp, 100) / 10,
        flow.largestSell?.transactionUrl ?? pool.url,
      )
    }
    if (item.kind === 'liquidity') {
      const event = liquidity.events.find((row) => row.id === item.eventId)
      // Only a recorded removal in the same pool can be compared with its price.
      if (event && (event.pool?.address ?? pool.address) === pool.address && finite(event.amountUsd)) {
        add(
          'Liquidity',
          'Liquidity removed',
          money(event.amountUsd),
          'Recorded on-chain removal in ' + pool.dex + ' at ' + new Date(event.timestamp).toISOString(),
          97,
          event.transactionUrl,
        )
      }
    }
  }
  if (
    obs?.before &&
    obs.after &&
    obs.after > obs.before &&
    obs.before >= Date.parse(data.window.start) &&
    obs.after <= Date.parse(data.window.end)
  ) {
    const holder = obs.changes.find((row) => finite(row.pct) && Math.abs(row.pct) >= 5)
    if (holder)
      add(
        'Holders',
        'Holder #' + holder.rank + ' balance',
        pct(holder.pct),
        'Same address in two recorded snapshots; a transfer can change its balance',
        85,
        'https://solscan.io/account/' + holder.address,
      )
  }
  return found.sort((a, b) => b.score - a.score)
}

export function evidenceReceipt(spot: BlindSpot): string {
  const { data } = spot
  return [
    'AFTERBUY · PRICE BLIND SPOT',
    (data.token.symbol ?? data.token.mint) + ' · ' + data.pool.name,
    data.replay ? 'Historical replay' : 'Live briefing',
    data.window.start + ' → ' + data.window.end,
    'Price: ' + pct(data.market.priceChangePercent),
    spot.metric + ': ' + spot.comparison,
    spot.evidence,
    'Data: CoinGecko · ' + data.pool.dex,
    'Pool: ' + data.pool.url,
    ...(spot.sourceUrl === data.pool.url ? [] : ['Evidence: ' + spot.sourceUrl]),
  ].join('\n')
}
