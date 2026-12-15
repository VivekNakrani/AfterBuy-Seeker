import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { finite } from './signals.mjs'

const hour = 3600000
const valid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function compare(samples, end, start = end - 8 * hour) {
  const within = samples.filter((row) => row.at <= end && row.at >= start)
  const first = within[0]
  const last = within.at(-1)
  if (!last) return null
  const baseline = within.find((row) => row.pool === last.pool && row.reserve !== null)
  const holderSamples = within.filter((row) => row.holders.length && row.updated <= end && row.updated >= start)
  const before = holderSamples[0]
  const after = holderSamples.at(-1)
  const changes = []
  if (before && after.updated > before.updated) {
    for (const old of before.holders) {
      const match = after.holders.find((row) => row.address === old.address)
      if (!match || old.amount <= 0) continue
      const pct = 100 * (match.amount / old.amount - 1)
      if (Math.abs(pct) >= 1) changes.push({ ...old, current: match.amount, pct })
    }
  }
  return {
    at: last.at,
    since: first.at,
    pool: last.pool,
    reserve: last.reserve,
    prior: baseline && baseline.at < last.at ? baseline.reserve : null,
    priorAt: baseline?.at,
    before: before?.updated,
    after: after?.updated,
    changes: changes.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)),
  }
}

export function monitor(request, demo, file) {
  const records = new Map(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [])
  const pending = new Map()
  function save() {
    const temp = new URL('./observations.tmp', file)
    writeFileSync(temp, JSON.stringify([...records]))
    renameSync(temp, file)
  }
  async function collect(mint, pool, reserve) {
    const samples = records.get(mint)?.samples ?? []
    const recent = samples.at(-1)
    if (recent?.pool === pool && Date.now() - recent.at < 15 * 60000) return
    const base = '/onchain/networks/solana/'
    const [stats, top] = await Promise.all([
      reserve === undefined ? request(base + 'pools/' + pool).catch(() => null) : null,
      demo
        ? null
        : request(base + 'tokens/' + mint + '/top_holders', {
            holders: 10,
          }).catch(() => null),
    ])
    const attrs = top?.data?.attributes
    const holders = (attrs?.holders ?? [])
      .filter((row) => valid.test(row.address) && finite(row.amount) !== null)
      .map((row) => ({
        address: row.address,
        rank: row.rank,
        amount: Number(row.amount),
        label: row.label,
      }))
    const at = Date.now()
    const sample = {
      at,
      pool,
      reserve: finite(reserve ?? stats?.data?.attributes?.reserve_in_usd),
      updated: Date.parse(attrs?.last_updated_at) || null,
      holders,
    }
    const record = records.get(mint)
    if (!record) return
    record.samples = [...samples.filter((row) => row.at >= at - 24 * hour), sample]
    save()
  }
  function refresh(mint, pool, reserve) {
    if (!pending.has(mint)) {
      pending.set(
        mint,
        collect(mint, pool, reserve).finally(() => pending.delete(mint)),
      )
    }
    return pending.get(mint)
  }
  async function tick() {
    for (const [mint, record] of records) {
      if (Date.now() - record.active > 24 * hour) {
        records.delete(mint)
        save()
      } else if (record.samples.length) {
        await refresh(mint, record.samples.at(-1).pool)
      }
    }
  }
  setInterval(() => tick().catch(() => console.warn('Snapshot collection delayed')), hour).unref()
  return async (mint, row, { start, end, replay }) => {
    if (replay) return compare(records.get(mint)?.samples ?? [], end, start)
    if (!records.has(mint) && records.size >= 24) {
      const oldest = [...records].sort((a, b) => a[1].active - b[1].active)[0]?.[0]
      if (oldest) records.delete(oldest)
    }
    const record = records.get(mint) ?? { samples: [] }
    record.active = Date.now()
    records.set(mint, record)
    await refresh(mint, row.address, row.reserve_in_usd ?? null)
    return compare(record.samples, end, start)
  }
}
