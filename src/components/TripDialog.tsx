import { useEffect, useRef, useState } from 'react'
import { sync } from '../lib/cloud.ts'
import { deleteTrip, newId, saveTrip, shrink } from '../lib/db.ts'
import { ARTS, type Art, type Trip } from '../lib/types.ts'
import { artUrl, blobUrl } from './Image.tsx'
import { Modal, Required } from './Modal.tsx'
import { toastError } from './Toast.tsx'

export function TripDialog({ trip, onClose, onCreated }: { trip?: Trip; onClose: () => void; onCreated?: (id: string) => void }) {
  const [name, setName] = useState(trip?.name ?? '')
  const [from, setFrom] = useState(trip?.from ?? '')
  const [to, setTo] = useState(trip?.to ?? '')
  const [art, setArt] = useState<Art>(trip?.art ?? 'monti')
  const [own, setOwn] = useState(trip?.cover && trip.coverKey ? { cover: trip.cover, coverKey: trip.coverKey } : null)
  const [useOwn, setUseOwn] = useState(!!own)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  useEffect(() => nameInput.current?.focus(), [])

  async function save() {
    if (!name.trim()) return
    setBusy(true)
    try {
      const cover = useOwn && own ? own : { cover: undefined, coverKey: undefined }
      const id = await saveTrip({ name: name.trim(), from, to, art, ...cover }, trip?.id)
      void sync() // Con le nuove date può entrare un pagamento in attesa.
      onClose()
      if (!trip) onCreated?.(id)
    } catch (e) {
      toastError(e, 'Viaggio non salvato. Riprova.')
      setBusy(false)
    }
  }

  if (trip && deleting)
    return (
      <Modal title="Eliminare il viaggio?" onClose={onClose} key="delete">
        <p className="mb-4">"{trip.name}" con tutte le sue spese e foto verrà cancellato. Non si può annullare.</p>
        <div className="flex justify-end gap-2.5">
          <button className="btn" onClick={() => setDeleting(false)}>Annulla</button>
          <button className="btn-del" onClick={() => deleteTrip(trip.id).then(onClose, (e) => toastError(e, 'Eliminazione non riuscita. Riprova.'))}>
            Elimina
          </button>
        </div>
      </Modal>
    )

  const choices = [
    ...(own ? [{ key: 'own', label: 'La tua', src: blobUrl(own.coverKey, own.cover), checked: useOwn, pick: () => setUseOwn(true) }] : []),
    ...Object.entries(ARTS).map(([key, label]) => ({
      key, label, src: artUrl(key), checked: !useOwn && art === key,
      pick: () => {
        setUseOwn(false)
        setArt(key as Art)
      },
    })),
  ]
  return (
    <Modal title={trip ? 'Modifica viaggio' : 'Nuovo viaggio'} onClose={onClose} key="edit">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <label className="grid gap-1 font-bold">
          <span><Required />Nome del viaggio</span>
          <input ref={nameInput} className="field" required maxLength={60} placeholder="es. Lisbona" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid min-w-0 gap-1 font-bold">Dal<input className="field" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="grid min-w-0 gap-1 font-bold">Al<input className="field" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <fieldset>
          <legend className="pb-1.5 font-bold">Immagine del viaggio</legend>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(78px,1fr))] gap-2.5">
            {choices.map((c) => (
              <label key={c.key} className="relative grid cursor-pointer justify-items-center gap-1 text-sm font-bold">
                <input type="radio" name="art" className="peer absolute opacity-0" checked={c.checked} onChange={c.pick} />
                <img src={c.src} alt="" className="size-18 rounded-full object-cover ring-main ring-offset-3 outline-offset-6 outline-[#8f83e0] peer-checked:ring-3 peer-focus-visible:outline-3" />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <button type="button" className="btn" onClick={() => file.current!.click()}>Carica una tua immagine</button>
          <input
            ref={file} type="file" accept="image/*" hidden aria-label="Carica una tua immagine"
            onChange={async (e) => {
              const picked = e.target.files![0]
              e.target.value = ''
              if (!picked) return
              try {
                setOwn({ cover: await shrink(picked), coverKey: newId() })
                setUseOwn(true)
              } catch (err) {
                toastError(err, 'Immagine non leggibile.')
              }
            }}
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2.5">
          {trip && <button type="button" className="btn-del mr-auto" onClick={() => setDeleting(true)}>Elimina viaggio</button>}
          <button type="button" className="btn" onClick={onClose}>Annulla</button>
          <button className="btn-main" disabled={busy}>{trip ? 'Salva' : 'Crea viaggio'}</button>
        </div>
      </form>
    </Modal>
  )
}
