import { db, newId } from './db.ts'
import { euro, parseAmount } from './format.ts'
import { guessCategory } from './parse.ts'
import { isExpense, type Category, type Expense, type Item, type Payment, type Trip } from './types.ts'

/** Un pagamento arrivato dal servizio. */
export interface Row {
  /** Identificativo dato dal servizio: lo stesso pagamento non entra due volte */
  key: string
  merchant: string
  at: string
  /** Centesimi, null se la valuta non è l'euro */
  amount: number | null
  foreign?: string
}
/** Com'è scritto dal telefono: testo = "data;negozio;importo" */
export interface Incoming {
  id: string
  testo: string
}
export interface Sorted {
  fresh: { row: Row; trip: Trip }[]
  /** Già salvati nell'app: si possono togliere dal servizio */
  known: string[]
  outside: Row[]
  unread: Incoming[]
}

const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
const two = (n: string | number) => String(n).padStart(2, '0')

/** Data ISO oppure nei formati italiani di iPhone: "30/12/2026, 14:20", "30 dic 2026 alle ore 14:20". */
export function parseDate(text: string): string | undefined {
  const s = text.trim().toLowerCase()
  let y: string, mo: string | number, d: string, rest: string
  let m = s.match(/^(\d{4})-(\d\d)-(\d\d)(.*)$/)
  if (m) [, y, mo, d, rest] = m
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d\d)(?!\d)(.*)$/))) [, d, mo, y, rest] = m
  else if ((m = s.match(/^(?:\p{L}+\s+)?(\d{1,2})\s+(\p{L}{3})\p{L}*\.?\s+(\d{4})(.*)$/u))) {
    ;[, d, mo, y, rest] = m
    mo = MONTHS.indexOf(mo as string) + 1
  } else return undefined
  if (y.length === 2) y = '20' + y
  const time = rest.match(/(?<!\d)([01]?\d|2[0-3])[:.]([0-5]\d)/)
  const day = `${y}-${two(mo)}-${two(d)}`
  const real = new Date(day + 'T12:00Z')
  if (Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== day) return undefined
  return `${day}T${time ? `${two(time[1])}:${time[2]}` : '00:00'}`
}

/** "€ 12,50", "12.50 EUR", "$1,234.50". Rimborsi, zero e testi senza cifre non sono pagamenti. */
export function parseMoney(text: string): Pick<Row, 'amount' | 'foreign'> | undefined {
  const s = text.replace(/\s+/g, ' ').trim()
  const m = s.match(/^([^\d\s.,+-]{0,4}) ?(\d[\d.,' ]*?) ?([^\d\s.,+-]{0,4})$/u)
  if (!m || (m[1] && m[3])) return undefined
  // L'ultimo separatore seguito da una o due cifre divide i centesimi, gli altri le migliaia.
  const parts = m[2].match(/^(.*?)(?:[.,](\d{1,2}))?$/)!
  const cents = parseAmount(parts[1].replace(/[.,' ]/g, '') + (parts[2] ? '.' + parts[2] : ''))
  if (!cents) return undefined
  return /^(?:|€|eur|euro)$/i.test(m[1] || m[3]) ? { amount: cents } : { amount: null, foreign: s.slice(0, 40) }
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export function readRow({ id, testo }: Incoming): Row | undefined {
  const parts = testo.split(';')
  const at = parseDate(parts[0])
  const money = parts.length > 2 ? parseMoney(parts.at(-1)!) : undefined
  if (!at || !money) return undefined
  return { key: id, at, merchant: parts.slice(1, -1).join(';').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Pagamento senza nome', ...money }
}

/** I viaggi in corso in quella data, il più recente per primo. */
export const activeTrips = (at: string, trips: Trip[]) => {
  const day = at.slice(0, 10)
  return trips
    .filter((t) => t.from && t.to && t.from <= day && day <= t.to)
    .sort((a, b) => b.from.localeCompare(a.from) || b.createdAt - a.createdAt)
}

export function sortIncoming(incoming: Incoming[], trips: Trip[], known: Set<string>): Sorted {
  const result: Sorted = { fresh: [], known: [], outside: [], unread: [] }
  for (const payment of incoming) {
    if (known.has(payment.id)) {
      result.known.push(payment.id)
      continue
    }
    const row = readRow(payment)
    const trip = row && activeTrips(row.at, trips)[0]
    if (!row) result.unread.push(payment)
    else if (trip) result.fresh.push({ row, trip })
    else result.outside.push(row)
  }
  return result
}

const word = (list: string) => new RegExp(String.raw`(?<![\p{L}\d])(?:${list})(?![\p{L}\d])`, 'iu')
/** Insegne che non contengono una parola già riconosciuta dalla chat. */
const SHOPS: [Category, RegExp][] = [
  ['volo', word('lufthansa|vueling|air france|klm|volotea|iberia|british airways')],
  ['hotel', word('ibis|novotel|mercure|hilton|marriott|hostel|hostelworld')],
  ['cibo', word('esselunga|conad|coop|lidl|carrefour|eurospin|aldi|spar|despar|penny|rewe|billa|starbucks|burger king|kfc|autogrill|deliveroo|glovo|just eat|cafe|café|restaurant|bakery|backerei|bäckerei|market|supermarket')],
  ['trasporti', word('trenitalia|trenord|italo|atm|atac|eni|agip|q8|esso|shell|tamoil|bolt|freenow|telepass|öbb|obb|sncf|renfe|parking')],
  ['attrazioni', word('museum|tickets?|ticketone|getyourguide|tiqets')],
]

/** Prima quello che hai già corretto per lo stesso negozio, poi le parole note. */
export function shopCategory(merchant: string, history: Item[]): Category {
  const same = history
    .filter(isExpense)
    .filter((i) => plain(i.wallet?.merchant ?? i.name) === plain(merchant))
    .sort((a, b) => a.createdAt - b.createdAt)
  const learned = same.findLast((i) => !i.wallet?.draft) ?? same.findLast((i) => i.category !== 'altro')
  return learned?.category ?? SHOPS.find(([, words]) => words.test(merchant))?.[0] ?? guessCategory(merchant) ?? 'altro'
}

const minutes = (at: string) => Date.parse(at + 'Z') / 60_000
const localDay = (time: number) => new Date(time).toLocaleDateString('sv')

/** Una voce che potrebbe essere la stessa spesa: stesso negozio a pochi minuti, o scritta a mano quel giorno. */
export function findTwin(row: Row, items: Item[]): string | undefined {
  if (row.amount == null) return undefined
  return items.filter(isExpense).find((i) =>
    i.amount === row.amount &&
    (i.wallet
      ? plain(i.wallet.merchant) === plain(row.merchant) && Math.abs(minutes(i.wallet.at) - minutes(row.at)) <= 10
      : localDay(i.createdAt) === row.at.slice(0, 10)),
  )?.name
}

/** Scrive le spese da confermare. Ricontrolla quelli già importati, così due schede aperte non fanno danni. */
export const importRows = (chosen: { row: Row; tripId: string }[]) =>
  db.transaction('rw', db.trips, db.items, db.payments, async () => {
    const history = await db.items.toArray()
    let count = 0
    for (const { row, tripId } of chosen) {
      if (!(await db.trips.get(tripId)) || (await db.payments.get(row.key))) continue
      const { key, merchant, at, amount, foreign } = row
      const category = shopCategory(merchant, history)
      const twin = findTwin(row, history.filter((i) => i.tripId === tripId))
      const item: Expense = {
        kind: 'spesa', id: newId(), tripId, name: merchant, amount, category, paid: false, createdAt: Date.now() + count,
        wallet: { merchant, at, draft: true, ...(foreign && { foreign }), ...(twin && { twin }) },
      }
      await db.items.add(item)
      await db.payments.add({ key, tripId, itemId: item.id, merchant, at, amount, category, ...(foreign && { foreign }) })
      history.push(item)
      count++
    }
    return count
  })

/** Quello che resta dopo la conferma: il dubbio sul doppione non serve più. */
export const confirmed = (i: Expense): Expense => {
  if (!i.wallet) return i
  const { twin: _twin, ...wallet } = i.wallet
  return { ...i, wallet: { ...wallet, draft: false } }
}

/** Conferma solo le spese con un importo in euro. */
export const confirmItems = (ids: string[]) =>
  db.transaction('rw', db.items, async () => {
    for (const item of await db.items.bulkGet(ids))
      if (item && isExpense(item) && item.wallet?.draft && item.amount != null) await db.items.put(confirmed(item))
  })

/** Sposta un pagamento in un altro viaggio in corso negli stessi giorni. */
export const moveDraft = (item: Expense, tripId: string) =>
  db.transaction('rw', db.items, db.payments, async () => {
    await db.items.update(item.id, { tripId })
    await db.payments.where({ tripId: item.tripId }).and((p) => p.itemId === item.id).modify({ tripId })
  })

/** L'esclusione cancella la voce: il pagamento resta tra quelli già visti e non ritorna. */
export const excludeItem = (id: string) => db.items.delete(id)

export const restorePayment = (p: Payment) =>
  db.items.put({
    kind: 'spesa', id: p.itemId, tripId: p.tripId, name: p.merchant, amount: p.amount, category: p.category, paid: false, createdAt: Date.now(),
    wallet: { merchant: p.merchant, at: p.at, draft: true, ...(p.foreign && { foreign: p.foreign }) },
  })

export const whenPaid = (at: string) => {
  const day = new Date(at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
  return at.endsWith('T00:00') ? day : `${day}, ${at.slice(11)}`
}
export const cost = (p: Pick<Row, 'amount' | 'foreign'>) => (p.amount == null ? (p.foreign ?? '') : euro(p.amount))
