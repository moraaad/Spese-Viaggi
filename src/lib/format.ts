import type { Item, Trip } from './types.ts'

export const euro = (cents: number) =>
  new Intl.NumberFormat('it-IT', {
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
    useGrouping: 'always',
  }).format(cents / 100) + '\u00a0€'

export const sum = (items: Item[]) => items.reduce((total, i) => total + (i.amount ?? 0), 0)

const day = (date: string) =>
  date
    ? new Date(date + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })
    : ''
export const tripDates = (t: Trip) => [day(t.from), day(t.to)].filter(Boolean).join(' – ')

/** "ad Ali", "a Marta" */
export const toPerson = (name: string) => (/^a/i.test(name) ? 'ad ' : 'a ') + name

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const AMOUNT = /^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:[.,]\d{1,2})?$/
/** "12,50", "12.5", "1.200" e "1.200,50" in centesimi; undefined se non è un importo valido. */
export function parseAmount(text: string): number | undefined {
  const s = text.replace(/[€\s]/g, '')
  if (!AMOUNT.test(s)) return undefined
  const plain = s.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.')
  const cents = Math.round(Number(plain) * 100)
  return cents < 1e9 ? cents : undefined
}
