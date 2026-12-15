import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile, readdir, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'

const minute = 60_000
// Keep wallet data entirely outside this cache. Only public, server-generated
// CoinGecko requests reach the disk store.
export function sharedCache({ now = Date.now, capacity = 512, directory } = {}) {
  const values = new Map()
  const pending = new Map()
  let writes = 0
  async function prune() {
    const names = (await readdir(directory)).filter((name) => /^[a-f0-9]{64}\.json$/.test(name))
    const files = []
    for (const name of names) {
      const file = join(directory, name)
      const info = await stat(file).catch(() => null)
      if (info) files.push({ file, ...info })
    }
    let bytes = 0
    for (const entry of files.sort((a, b) => b.mtimeMs - a.mtimeMs)) {
      bytes += entry.size
      if (bytes > 64 * 1024 * 1024 || now() - entry.mtimeMs > 24 * 60 * minute) await unlink(entry.file).catch(() => {})
    }
  }
  async function load(key, ttl, fetchValue) {
    const file = directory && join(directory, createHash('sha256').update(key).digest('hex') + '.json')
    let entry
    if (file) {
      try {
        entry = JSON.parse(await readFile(file, 'utf8'))
      } catch {
        /* first request or invalid cache */
      }
    }
    if (!entry || !(entry.expires > now()) || entry.value === undefined) {
      const value = await fetchValue()
      entry = { expires: now() + ttl, value }
      if (file) {
        const temp = file + '.' + randomUUID()
        try {
          await mkdir(directory, { recursive: true })
          await writeFile(temp, JSON.stringify(entry))
          await rename(temp, file)
          if (writes++ % 64 === 0) void prune().catch(() => {})
        } catch {
          await unlink(temp).catch(() => {})
        }
      }
    }
    if (values.size >= capacity) values.delete(values.keys().next().value)
    values.set(key, entry)
    return entry.value
  }
  return (key, ttl, fetchValue) => {
    const hit = values.get(key)
    if (hit) {
      values.delete(key)
      if (hit.expires > now()) {
        values.set(key, hit)
        return Promise.resolve(hit.value)
      }
    }
    if (!pending.has(key)) {
      pending.set(
        key,
        load(key, ttl, fetchValue).finally(() => pending.delete(key)),
      )
    }
    return pending.get(key)
  }
}

export function cachePublicRequests(fetchValue, options = {}) {
  const read = sharedCache({ ...options, capacity: 128 })
  return (path, params = {}) => {
    const historical = path.includes('/ohlcv/') || path.endsWith('/trades/range')
    const ttl = historical ? 60 * minute : path.endsWith('/search/pools') ? 30 * minute : 5 * minute
    const key = JSON.stringify([path, Object.entries(params).sort(([a], [b]) => a.localeCompare(b))])
    return read(key, ttl, () => fetchValue(path, params))
  }
}
