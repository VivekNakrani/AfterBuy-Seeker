import { finite } from './signals.mjs'

const hour = 3600
const day = 24 * hour

// Choose a resolution that covers both comparison windows exactly. When a
// long range has non-aligned edges, use minute candles only at its boundaries.
function segments(previous, start, end) {
  const span = end - start
  const aligned = (step) => previous % step === 0 && span % step === 0
  if (span <= 2 * hour) return [[previous, end, 60]]
  if (aligned(hour) && span <= 14 * day) return [[previous, end, hour]]
  if (aligned(900) && span <= 4 * day) return [[previous, end, 900]]
  if (aligned(300) && span <= day) return [[previous, end, 300]]
  if (span <= 8 * hour) return [[previous, end, 60]]
  const pieces = []
  function cover(from, to, units) {
    if (from >= to) return
    const [step, ...smaller] = units
    const left = Math.ceil(from / step) * step
    const right = Math.floor(to / step) * step
    if (right <= left) return cover(from, to, smaller)
    cover(from, left, smaller)
    const last = pieces.at(-1)
    if (last?.[1] === left && last[2] === step) last[1] = right
    else pieces.push([left, right, step])
    cover(right, to, smaller)
  }
  const units = span > 14 * day ? [day, hour, 60] : [hour, 60]
  cover(previous, start, units)
  cover(start, end, units)
  return pieces
}

export async function readMarket({ request, path, mint, previousStart, start, end }) {
  let metadata
  const rows = []
  for (const [from, to, step] of segments(previousStart, start, end)) {
    const unit = step === day ? 'day' : step === hour ? 'hour' : 'minute'
    const pageSize = unit === 'day' ? 180 : 1000
    for (let until = to; until > from;) {
      const limit = Math.min(pageSize, (until - from) / step)
      const pageStart = until - limit * step
      const result = await request(path + '/ohlcv/' + unit, {
        token: mint,
        currency: 'usd',
        limit,
        before_timestamp: until - 1,
        include_empty_intervals: true,
        ...(unit === 'minute' ? { aggregate: step / 60 } : {}),
      }).catch((error) => {
        if (error.status !== 404) throw error
        return null
      })
      metadata ??= result?.meta
      const list = result?.data?.attributes?.ohlcv_list ?? []
      const index = new Map(list.filter((row) => Array.isArray(row) && row.length >= 6).map((row) => [row[0], row]))
      for (let time = pageStart; time < until; time += step) {
        const candle = index.get(time)
        rows.push({
          time,
          end: time + step,
          open: finite(candle?.[1]),
          close: finite(candle?.[4]),
          volume: finite(candle?.[5]),
        })
      }
      until = pageStart
    }
  }
  rows.sort((a, b) => a.time - b.time)
  const prior = rows.filter((row) => row.time < start)
  const current = rows.filter((row) => row.time >= start)
  const previousVolumeUsd = volume(prior)
  const volumeUsd = volume(current)
  const startPriceUsd = current[0]?.open ?? null
  const endPriceUsd = current.at(-1)?.close ?? null
  const buckets = []
  const stride = Math.ceil(current.length / 96)
  for (let i = 0; i < current.length; i += stride) {
    const group = current.slice(i, i + stride)
    const last = group.at(-1)
    buckets.push({
      end: last.end * 1000,
      volume: volume(group),
      price: group.every((row) => row.close !== null) ? last.close : null,
    })
  }
  return {
    metadata,
    market: {
      times: [start * 1000, ...buckets.map((b) => b.end)],
      prices: [startPriceUsd, ...buckets.map((b) => b.price)],
      hourly: buckets.map((b) => b.volume),
      previousVolumeUsd,
      volumeUsd,
      volumeChangePercent: change(previousVolumeUsd, volumeUsd),
      startPriceUsd,
      endPriceUsd,
      priceChangePercent: change(startPriceUsd, endPriceUsd),
      previousHoursCovered: covered(prior),
      hoursCovered: covered(current),
    },
  }
}

function change(before, after) {
  return before > 0 && after !== null ? 100 * (after / before - 1) : null
}
function volume(rows) {
  return rows.length && rows.every((r) => r.volume !== null && r.volume >= 0)
    ? rows.reduce((sum, r) => sum + r.volume, 0)
    : null
}
function covered(rows) {
  return rows.reduce((sum, r) => sum + (r.close === null ? 0 : r.end - r.time), 0) / hour
}
