import { useRef, useState } from 'react'
import { addPhotos } from '../lib/db.ts'
import { Icon } from './Icon.tsx'
import { toast, toastError } from './Toast.tsx'

export function PhotoButton({ tripId, itemId = null, label = 'Aggiungi foto', className = 'btn' }: {
  tripId: string
  itemId?: string | null
  label?: string
  className?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function pick(files: File[]) {
    if (!files.length) return
    setBusy(true)
    try {
      await addPhotos(tripId, itemId, files)
      toast(files.length === 1 ? 'Foto aggiunta.' : `${files.length} foto aggiunte.`)
    } catch (e) {
      toastError(e, 'Foto non salvata. Riprova.')
    }
    setBusy(false)
  }
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => input.current!.click()}>
        <Icon name="foto" /> {busy ? 'Salvo…' : label}
      </button>
      <input
        ref={input} type="file" accept="image/*" multiple hidden aria-label={label}
        onChange={(e) => {
          const files = [...e.target.files!]
          e.target.value = ''
          void pick(files)
        }}
      />
    </>
  )
}
