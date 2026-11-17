import { onlyDigits } from './validation'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })
const dateTimeFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
})

export const formatCurrency = (value: number) => currency.format(value)
export const formatNumber = (value: number) => number.format(value)
export const formatDateTime = (iso: string) => dateTimeFormat.format(new Date(iso))

/** Accepts ISO date-time or date-only ("2026-11-17"); date-only is not shifted by the time zone. */
export function formatDate(iso: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split('-')
    return `${d}/${m}/${y}`
  }
  return dateFormat.format(new Date(iso))
}

export function formatDocument(value: string) {
  const d = onlyDigits(value)
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return value
}

export function formatPhone(value: string) {
  const d = onlyDigits(value)
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  return value
}

export function formatPlate(value: string) {
  const p = value.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  // Old format gets the traditional hyphen (ABC-1234); Mercosul (ABC1D23) has none.
  return /^[A-Z]{3}\d{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p
}

export const formatCep = (value: string) => onlyDigits(value).replace(/(\d{5})(\d{3})/, '$1-$2')

/** Today's date (São Paulo) as yyyy-mm-dd, for date inputs. */
export function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}
