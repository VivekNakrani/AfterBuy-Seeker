export const short = (mint: string) => mint.slice(0, 5) + '…' + mint.slice(-4)
export function pct(n: number | null) {
  if (n === null || !Number.isFinite(n)) return '—'
  if (n === 0) return '0%'
  if (Math.abs(n) < 0.01) return n < 0 ? '−<0.01%' : '<0.01%'
  return (n < 0 ? '−' : '+') + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + '%'
}
export function money(n: number | null) {
  if (n === null || !Number.isFinite(n)) return '—'
  const options: Intl.NumberFormatOptions =
    n > 0 && n < 1 ? { maximumSignificantDigits: 5 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }
  return '$' + n.toLocaleString('en-US', options)
}
export const compact = (n: number) => n.toLocaleString('en-US', { maximumSignificantDigits: 6 })
