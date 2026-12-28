import { useState } from 'react'
import { db, newId } from '../lib/db.ts'
import { euro } from '../lib/format.ts'
import type { Item, Photo } from '../lib/types.ts'
import { blobUrl } from './Image.tsx'
import { Modal } from './Modal.tsx'
import { toast, toastError } from './Toast.tsx'

export const Thumbs = ({ photos, onOpen }: { photos: Photo[]; onOpen: (id: string) => void }) => (
  <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2.5">
    {photos.map((p) => (
      <button key={p.id} type="button" className="aspect-square overflow-hidden rounded-2xl bg-lav" aria-label="Apri foto" onClick={() => onOpen(p.id)}>
        <img alt="" className="size-full object-cover" src={blobUrl(p.id, p.blob)} />
      </button>
    ))}
  </div>
)

export function PhotoViewer({ photo, photos, items, onMove, onClose }: {
  photo: Photo
  photos: Photo[]
  items: Item[]
  onMove: (id: string) => void
  onClose: () => void
}) {
  const [sure, setSure] = useState('')
  const item = items.find((i) => i.id === photo.itemId)
  const caption = item ? item.name + (item.amount == null ? '' : ', ' + euro(item.amount)) : 'Foto del viaggio'
  const step = (d: number) => onMove(photos[(photos.indexOf(photo) + d + photos.length) % photos.length].id)

  const setCover = () =>
    db.trips.update(photo.tripId, { cover: photo.blob, coverKey: newId() }).then(
      () => toast('Copertina aggiornata.'),
      (e) => toastError(e, 'Copertina non salvata. Riprova.'),
    )
  const remove = () => {
    if (sure !== photo.id) return setSure(photo.id)
    db.photos.delete(photo.id).then(onClose, (e) => toastError(e, 'Foto non eliminata. Riprova.'))
  }

  return (
    <Modal title={caption} onClose={onClose} wide>
      <div onKeyDown={(e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1) }}>
        <img className="max-h-[66dvh] w-full rounded-2xl bg-lav object-contain" alt={caption} src={blobUrl(photo.id, photo.blob)} />
        <p className="px-1 py-3 font-bold">{caption}</p>
        <div className="flex flex-wrap justify-end gap-2.5">
          <button className="btn-del mr-auto" onClick={remove}>{sure === photo.id ? 'Conferma eliminazione' : 'Elimina foto'}</button>
          {photos.length > 1 && (
            <>
              <button className="btn" aria-label="Foto precedente" onClick={() => step(-1)}>←</button>
              <button className="btn" aria-label="Foto successiva" onClick={() => step(1)}>→</button>
            </>
          )}
          <button className="btn" onClick={setCover}>Usa come copertina</button>
          <button className="btn-main" onClick={onClose}>Chiudi</button>
        </div>
      </div>
    </Modal>
  )
}
