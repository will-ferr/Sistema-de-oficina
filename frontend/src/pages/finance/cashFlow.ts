import type { CashFlowDay } from '@/types/finance'

/** One row per day of the period (days without movement included), labeled dd/mm. */
/** Days without movement are shown as zero, so the time axis stays proportional. */
export function fillCashFlowDays(from: string, to: string, days: CashFlowDay[]) {
  const byDate = new Map(days.map((d) => [d.date, d]))
  const rows: { label: string; inflow: number; outflow: number }[] = []
  const end = new Date(`${to}T12:00:00Z`)
  for (let d = new Date(`${from}T12:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10)
    const day = byDate.get(iso)
    rows.push({ label: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`, inflow: day?.inflow ?? 0, outflow: day?.outflow ?? 0 })
  }
  return rows
}
