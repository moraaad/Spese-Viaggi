import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../lib/db.ts'
import { euro, sum, toPerson, tripDates } from '../lib/format.ts'
import { isDebt, isExpense, type Trip } from '../lib/types.ts'
import { Chat } from './Chat.tsx'
import { Drafts } from './Drafts.tsx'
import { Cover } from './Image.tsx'
import { ItemDialog } from './ItemDialog.tsx'
import { Ledger } from './Ledger.tsx'
import { PhotoButton } from './PhotoButton.tsx'
import { PhotoViewer, Thumbs } from './Photos.tsx'
import { TripDialog } from './TripDialog.tsx'

export function TripPage({ trip }: { trip: Trip }) {
  const items = useLiveQuery(() => db.items.where({ tripId: trip.id }).sortBy('createdAt'), [trip.id])
  const photos = useLiveQuery(() => db.photos.where({ tripId: trip.id }).sortBy('createdAt'), [trip.id])
  const payments = useLiveQuery(() => db.payments.where({ tripId: trip.id }).toArray(), [trip.id])
  const [editTrip, setEditTrip] = useState(false)
  const [itemId, setItemId] = useState<string | null>(null)
  const [photoId, setPhotoId] = useState<string | null>(null)
  if (!items || !photos || !payments) return null

  const expenses = items.filter(isExpense)
  const debts = items.filter(isDebt)
  const paid = sum(expenses.filter((i) => i.paid))
  const item = items.find((i) => i.id === itemId)
  const photo = photos.find((p) => p.id === photoId)

  return (
    <div className="grid h-dvh grid-cols-1 grid-rows-[minmax(0,1fr)_auto] min-[860px]:grid-cols-[minmax(0,1fr)_minmax(330px,390px)] min-[860px]:grid-rows-1">
      <main className="overflow-auto">
        <div className="bg-linear-115 from-sky via-lav to-pink px-[max(2.5vw,16px)] pt-4 pb-7">
          <div className="flex justify-between gap-2.5">
            <a href="#/" className="btn bg-white">← Viaggi</a>
            <button className="btn bg-white" onClick={() => setEditTrip(true)}>Modifica</button>
          </div>
          <div className="mt-4 flex items-center gap-[clamp(14px,4vw,44px)]">
            <div className="relative aspect-square w-[clamp(150px,24vw,236px)] shrink-0 overflow-hidden rounded-full bg-main text-white shadow-xl">
              <Cover trip={trip} />
              <div className="absolute inset-0 grid place-content-center bg-linear-to-b from-ink/40 to-ink/60 text-center">
                <b className="text-[clamp(28px,4.6vw,46px)] leading-tight font-semibold tracking-tighter">{euro(sum(expenses))}</b>
                <span>Finale speso</span>
              </div>
            </div>
            <div className="min-w-0">
              <h1 className="text-[clamp(26px,4.4vw,42px)] font-extrabold wrap-anywhere">{trip.name}</h1>
              <p>{tripDates(trip)}</p>
              <ul className="mt-3 text-soft [&_b]:text-ink">
                {paid > 0 && <li>Già pagato o prenotato <b>{euro(paid)}</b></li>}
                {debts.map((d) => (
                  <li key={d.id}>
                    {d.direction === 'mi_deve' ? <>{d.name} ti deve <b>{euro(d.amount)}</b></> : <>Devi <b>{euro(d.amount)}</b> {toPerson(d.name)}</>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        <div className="px-[max(2.5vw,16px)] pt-6 pb-10">
          <Drafts trip={trip} items={items} payments={payments} onOpen={setItemId} />
          <Ledger items={items} photos={photos} onOpen={setItemId} />
          <section className="mt-7">
            <div className="mb-3 flex items-center justify-between gap-2.5">
              <h2 className="text-[22px]">Foto del viaggio</h2>
              <PhotoButton tripId={trip.id} />
            </div>
            {photos.length ? <Thumbs photos={photos} onOpen={setPhotoId} /> : <p className="text-soft">Dopo ogni spesa puoi aggiungere le foto: le ritrovi tutte qui.</p>}
          </section>
          <p className="mt-5 text-[15px] text-soft">Le voci barrate sono già pagate o prenotate. Tocca una voce per modificarla.</p>
        </div>
      </main>
      <Chat tripId={trip.id} items={items} />
      {editTrip && <TripDialog trip={trip} onClose={() => setEditTrip(false)} />}
      {item && <ItemDialog key={item.id} item={item} photos={photos.filter((p) => p.itemId === item.id)} onPhoto={setPhotoId} onClose={() => setItemId(null)} />}
      {photo && <PhotoViewer photo={photo} photos={photos} items={items} onMove={setPhotoId} onClose={() => setPhotoId(null)} />}
    </div>
  )
}
