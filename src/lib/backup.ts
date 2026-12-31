import { db } from './db.ts'
import { ARTS, CATEGORIES, type Item, type Message, type Payment, type Photo, type Trip, type Wallet } from './types.ts'

const FORMAT = 'spese-viaggio'

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

export async function exportBackup(): Promise<Blob> {
  const [trips, items, photos, messages, payments] = await db.transaction('r', db.trips, db.items, db.photos, db.messages, db.payments, () =>
    Promise.all([db.trips.toArray(), db.items.toArray(), db.photos.toArray(), db.messages.toArray(), db.payments.toArray()]),
  )
  const data = {
    format: FORMAT,
    version: 1,
    trips: await Promise.all(trips.map(async (t) => ({ ...t, cover: t.cover && (await toDataUrl(t.cover)) }))),
    items,
    photos: await Promise.all(photos.map(async (p) => ({ ...p, blob: await toDataUrl(p.blob) }))),
    messages: messages.map(({ undo: _undo, added: _added, pending: _pending, ...m }) => m),
    payments,
  }
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export interface Backup {
  trips: Trip[]
  items: Item[]
  photos: Photo[]
  messages: Message[]
  payments: Payment[]
}

type Raw = Record<string, unknown>
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error()
}
const text = (v: unknown, max = 5000): string => {
  check(typeof v === 'string' && v.length <= max)
  return v as string
}
const id = (v: unknown) => {
  const s = text(v, 64)
  check(s.length > 0)
  return s
}
const time = (v: unknown): number => {
  check(Number.isFinite(v))
  return v as number
}
const date = (v: unknown) => {
  const s = text(v, 10)
  check(s === '' || /^\d{4}-\d\d-\d\d$/.test(s))
  return s
}
const localTime = (v: unknown) => {
  const s = text(v, 16)
  check(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s))
  return s
}
const image = (v: unknown): Blob => {
  const m = text(v, 5e7).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/)
  check(m)
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: m[1] })
}
const list = (v: unknown): Raw[] => {
  check(Array.isArray(v) && v.every((x) => x && typeof x === 'object'))
  return v as Raw[]
}

/** Controlla ogni campo: un file rovinato non deve entrare nemmeno in parte. */
export function readBackup(json: string): Backup {
  try {
    const raw = JSON.parse(json) as Raw
    check(raw?.format === FORMAT && raw.version === 1)
    const trips = list(raw.trips).map((t): Trip => {
      check(Object.hasOwn(ARTS, text(t.art)))
      return {
        id: id(t.id), name: text(t.name, 60), from: date(t.from), to: date(t.to), art: t.art as Trip['art'], createdAt: time(t.createdAt),
        ...(t.cover ? { cover: image(t.cover), coverKey: id(t.coverKey) } : {}),
      }
    })
    const known = new Set(trips.map((t) => t.id))
    const tripId = (v: unknown) => {
      check(known.has(v as string))
      return v as string
    }
    const amount = (v: unknown) => {
      check(Number.isSafeInteger(v) && (v as number) >= 0)
      return v as number
    }
    const cents = (v: unknown) => (v === null ? null : amount(v))
    const category = (v: unknown) => {
      check(Object.hasOwn(CATEGORIES, text(v)))
      return v as keyof typeof CATEGORIES
    }
    const wallet = (v: unknown): Wallet => {
      check(v && typeof v === 'object')
      const w = v as Raw
      check(typeof w.draft === 'boolean')
      return {
        merchant: text(w.merchant, 90), at: localTime(w.at), draft: w.draft as boolean,
        ...(w.foreign === undefined ? {} : { foreign: text(w.foreign, 40) }),
        ...(w.twin === undefined ? {} : { twin: text(w.twin, 90) }),
      }
    }
    return {
      trips,
      items: list(raw.items).map((i): Item => {
        const base = { id: id(i.id), tripId: tripId(i.tripId), name: text(i.name, 90), createdAt: time(i.createdAt) }
        if (i.kind === 'debito') {
          check(i.direction === 'devo' || i.direction === 'mi_deve')
          return { ...base, kind: 'debito', amount: amount(i.amount), direction: i.direction as 'devo' | 'mi_deve' }
        }
        check(i.kind === 'spesa' && typeof i.paid === 'boolean')
        return {
          ...base, kind: 'spesa', amount: cents(i.amount), category: category(i.category), paid: i.paid as boolean,
          ...(i.wallet === undefined ? {} : { wallet: wallet(i.wallet) }),
        }
      }),
      photos: list(raw.photos).map((p) => ({
        id: id(p.id), tripId: tripId(p.tripId), itemId: p.itemId === null ? null : id(p.itemId), blob: image(p.blob), createdAt: time(p.createdAt),
      })),
      messages: list(raw.messages).map((m) => {
        check(m.role === 'me' || m.role === 'app')
        return { id: id(m.id), tripId: tripId(m.tripId), role: m.role as Message['role'], text: text(m.text, 20000), createdAt: time(m.createdAt) }
      }),
      // I backup fatti prima dei pagamenti da iPhone non hanno questo elenco.
      payments: list(raw.payments ?? []).map((p) => ({
        key: text(p.key, 200), tripId: tripId(p.tripId), itemId: id(p.itemId), merchant: text(p.merchant, 90), at: localTime(p.at),
        amount: cents(p.amount), category: category(p.category), ...(p.foreign === undefined ? {} : { foreign: text(p.foreign, 40) }),
      })),
    }
  } catch {
    throw new Error('Questo file non è un backup valido di Spese di viaggio.')
  }
}

/** Sostituisce per intero i viaggi presenti nel backup. Gli altri restano come sono. */
export const importBackup = (b: Backup) =>
  db.transaction('rw', db.trips, db.items, db.photos, db.messages, db.payments, async () => {
    const ids = b.trips.map((t) => t.id)
    for (const table of [db.items, db.photos, db.messages, db.payments]) await table.where('tripId').anyOf(ids).delete()
    await db.trips.bulkPut(b.trips)
    await db.items.bulkPut(b.items)
    await db.photos.bulkPut(b.photos)
    await db.messages.bulkPut(b.messages)
    await db.payments.bulkPut(b.payments)
  })
