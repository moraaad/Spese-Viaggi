import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useCloud } from '../lib/cloud.ts'
import { db } from '../lib/db.ts'
import { euro, sum, tripDates } from '../lib/format.ts'
import { isExpense, type Trip } from '../lib/types.ts'
import { BackupBar } from './BackupBar.tsx'
import { ImportDialog } from './ImportDialog.tsx'
import { Cover } from './Image.tsx'
import { TripDialog } from './TripDialog.tsx'

export function Home() {
  const [editing, setEditing] = useState<Trip | 'new' | null>(null)
  const [connecting, setConnecting] = useState(false)
  const cloud = useCloud()
  const tiles = useLiveQuery(async () => {
    const trips = await db.trips.orderBy('createdAt').reverse().toArray()
    return Promise.all(
      trips.map(async (trip) => {
        const items = (await db.items.where({ tripId: trip.id }).toArray()).filter(isExpense)
        return { trip, spent: sum(items), count: items.length, drafts: items.filter((i) => i.wallet?.draft).length, photos: await db.photos.where({ tripId: trip.id }).count() }
      }),
    )
  })
  if (!tiles) return null

  return (
    <div className="mx-auto max-w-[1200px] px-[max(3vw,16px)]">
      <header className="flex flex-wrap items-center gap-3 pt-8 pb-6">
        <h1 className="grow text-[clamp(30px,5vw,40px)] font-extrabold">I miei viaggi</h1>
        <button className="btn" onClick={() => setConnecting(true)}>Pagamenti automatici</button>
        <button className="btn-main" onClick={() => setEditing('new')}>+NUOVO</button>
      </header>
      {cloud.error && <p role="alert" className="mb-5 rounded-2xl bg-pink p-3.5">Pagamenti automatici: {cloud.error}</p>}
      {!cloud.error && cloud.outside.length > 0 && (
        <p className="mb-5 rounded-2xl bg-lav p-3.5">
          {cloud.outside.length === 1 ? '1 pagamento è fuori' : `${cloud.outside.length} pagamenti sono fuori`} dalle date dei tuoi viaggi. Apri Pagamenti automatici per vederli.
        </p>
      )}
      <main>
        {!tiles.length && (
          <div className="grid justify-items-start gap-3.5 rounded-3xl bg-linear-120 from-sky via-lav to-pink p-[clamp(24px,5vw,56px)]">
            <h2 className="text-3xl">Dove si va?</h2>
            <p>Crea il primo viaggio, poi scrivi le spese in chat: categorie e totali si aggiornano da soli.</p>
            <button className="btn-main" onClick={() => setEditing('new')}>+NUOVO</button>
          </div>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-6">
          {tiles.map(({ trip, spent, count, drafts, photos }) => (
            <li key={trip.id} className="relative rounded-3xl border border-line bg-white p-3 shadow-card">
              <a href={`#/viaggio/${trip.id}`} className="block rounded-2xl">
                <div className="h-[200px] overflow-hidden rounded-2xl bg-lav"><Cover trip={trip} /></div>
                <div className="px-2 pt-4 pb-2">
                  <h2 className="pr-28 text-[22px] wrap-anywhere">{trip.name}</h2>
                  <p className="min-h-6 text-soft">{tripDates(trip)}</p>
                  <p className="mt-2.5 flex items-baseline justify-between text-soft">
                    <b className="text-[28px] font-extrabold tracking-tight text-ink">{euro(spent)}</b>
                    <span>{count === 1 ? '1 voce' : `${count} voci`}{photos > 0 && `, ${photos} foto`}</span>
                  </p>
                  {drafts > 0 && <p className="text-main">{drafts} da confermare</p>}
                </div>
              </a>
              <button className="btn absolute top-[220px] right-4.5 px-3.5" aria-label={`Modifica ${trip.name}`} onClick={() => setEditing(trip)}>
                Modifica
              </button>
            </li>
          ))}
        </ul>
      </main>
      <BackupBar empty={!tiles.length} />
      {connecting && <ImportDialog onClose={() => setConnecting(false)} />}
      {editing && (
        <TripDialog
          trip={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onCreated={(id) => (location.hash = `/viaggio/${id}`)}
        />
      )}
    </div>
  )
}
