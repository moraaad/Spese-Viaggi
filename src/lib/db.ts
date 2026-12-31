import Dexie, { type EntityTable, type Table } from 'dexie'
import { parseMessage } from './parse.ts'
import { makePlan } from './plan.ts'
import { capitalize } from './format.ts'
import type { Change, Item, Message, Payment, Photo, Trip } from './types.ts'

export const db = new Dexie('spese-viaggio') as Dexie & {
  trips: EntityTable<Trip, 'id'>
  items: Table<Item, string>
  photos: EntityTable<Photo, 'id'>
  messages: EntityTable<Message, 'id'>
  payments: EntityTable<Payment, 'key'>
}
// Per cambiare lo schema aggiungi una version(2): non modificare questa, o i dati già salvati si perdono.
db.version(1).stores({
  trips: 'id, createdAt',
  items: 'id, tripId, createdAt',
  photos: 'id, tripId, itemId, createdAt',
  messages: 'id, tripId, createdAt',
})

// Versione 2: pagamenti importati da iPhone. Le altre tabelle restano come sono.
db.version(2).stores({ payments: 'key, tripId' })

export const newId = () => crypto.randomUUID()

async function apply(tripId: string, changes: Change[]) {
  for (const c of changes) {
    if (c.type === 'rename') await db.trips.update(tripId, { name: c.name })
    else if (c.item) await db.items.put(c.item)
    else await db.items.delete(c.id)
  }
}

const say = (tripId: string, role: Message['role'], text: string, createdAt: number, extra: Partial<Message> = {}) =>
  db.messages.add({ id: newId(), tripId, role, text, createdAt, ...extra })

const lastMessage = async (tripId: string) => (await db.messages.where({ tripId }).sortBy('createdAt')).at(-1)

export const undoLast = (tripId: string) =>
  db.transaction('rw', db.trips, db.items, db.messages, async () => {
    const last = await lastMessage(tripId)
    const now = Math.max(Date.now(), (last?.createdAt ?? 0) + 1)
    if (!last?.undo?.length) return void (await say(tripId, 'app', "Non c'è una modifica da annullare.", now))
    await apply(tripId, last.undo)
    await db.messages.update(last.id, { undo: undefined, added: undefined })
    await say(tripId, 'app', 'Fatto, ho annullato la modifica.', now)
  })

/** Legge il messaggio, aggiorna le voci e scrive la risposta: tutto insieme oppure niente. */
export async function sendMessage(tripId: string, text: string) {
  if (/^annulla(?: l['’]ultima)?(?: modifica)?[.!]*$/i.test(text.trim())) return undoLast(tripId)
  await db.transaction('rw', db.trips, db.items, db.messages, async () => {
    const trip = await db.trips.get(tripId)
    if (!trip) return
    const last = await lastMessage(tripId)
    // "taxi" → "Quanto hai speso?" → "20"
    const answer = last?.pending && /^[\d.,\s€]+(?:euro)?$/i.test(text.trim()) ? `${last.pending} ${text.trim()}` : text
    const history = await db.items.orderBy('createdAt').toArray()
    const items = history.filter((i) => i.tripId === tripId)
    const now = Math.max(Date.now(), (last?.createdAt ?? 0) + 1)
    const plan = makePlan(parseMessage(answer, items, history), trip, items, newId, now)
    await apply(tripId, plan.changes)
    await say(tripId, 'me', text.trim(), now)
    await say(tripId, 'app', capitalize(plan.reply), now + 1, { undo: plan.undo, added: plan.added, pending: plan.pending })
  })
}

export async function saveTrip(data: Omit<Trip, 'id' | 'createdAt'>, id?: string) {
  if (id) {
    await db.trips.update(id, data)
    return id
  }
  // Chiede al browser di non cancellare i dati quando lo spazio scarseggia.
  void navigator.storage?.persist?.().catch(() => false)
  const trip = { ...data, id: newId(), createdAt: Date.now() }
  await db.trips.add(trip)
  return trip.id
}

export const deleteTrip = (id: string) =>
  db.transaction('rw', db.trips, db.items, db.photos, db.messages, db.payments, async () => {
    for (const table of [db.items, db.photos, db.messages, db.payments]) await table.where({ tripId: id }).delete()
    await db.trips.delete(id)
  })

export async function addPhotos(tripId: string, itemId: string | null, files: File[]) {
  for (const file of files) {
    const blob = await shrink(file)
    await db.photos.add({ id: newId(), tripId, itemId, blob, createdAt: Date.now() })
  }
}

/** Riduce la foto a 1800 px, così il database resta leggero. */
export async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Formato non leggibile: usa JPG, PNG o WebP.')
  })
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Foto non leggibile.'))), 'image/jpeg', 0.86),
  )
}
