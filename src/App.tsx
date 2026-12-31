import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useSyncExternalStore } from 'react'
import { Home } from './components/Home.tsx'
import { TripPage } from './components/TripPage.tsx'
import { Toast } from './components/Toast.tsx'
import { startSync } from './lib/cloud.ts'
import { db } from './lib/db.ts'

const subscribe = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}

export function App() {
  const tripId = useSyncExternalStore(subscribe, () => location.hash.match(/^#\/viaggio\/([\w-]+)$/)?.[1])
  // undefined = sto leggendo, null = viaggio inesistente
  const trip = useLiveQuery(async () => (tripId ? ((await db.trips.get(tripId)) ?? null) : null), [tripId])
  const open = trip && trip.id === tripId ? trip : null

  useEffect(startSync, [])
  useEffect(() => {
    document.title = open ? `${open.name} · Spese di viaggio` : 'Spese di viaggio'
  }, [open?.name])

  return (
    <>
      {open ? <TripPage key={open.id} trip={open} /> : tripId && trip === undefined ? null : <Home />}
      <Toast />
    </>
  )
}
