import { addDays, ymd } from './util'
const cents = (n: number) => Math.round(n * 100) / 100
export const sum = (xs: { amount: number }[]) => cents(xs.reduce((t, x) => t + Number(x.amount), 0))
export function group<T extends { amount: number }>(xs: T[], key: (t: T) => string) {
  const m: Record<string, number> = {}
  for (const x of xs) { const k = key(x); m[k] = cents((m[k] ?? 0) + Number(x.amount)) }
  return m
}
export const profit = (revenue: number, expenses: number) => cents(revenue - expenses)

// Indicadores móveis: não dependem do mês escolhido na tela (usam sempre a data de hoje, em America/Sao_Paulo).
export function rollingTotals(txs: { amount: number; paid_at: string }[], today: string) {
  const from = addDays(today, -6)
  const win = txs.filter((t) => { const d = ymd(t.paid_at); return d >= from && d <= today })
  return { today: sum(win.filter((t) => ymd(t.paid_at) === today)), week: sum(win) }
}
