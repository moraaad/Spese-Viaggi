import { useRef, useState } from 'react'
import { exportBackup, importBackup, readBackup, type Backup } from '../lib/backup.ts'
import { Modal } from './Modal.tsx'
import { toast, toastError } from './Toast.tsx'

export function BackupBar({ empty }: { empty: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<Backup | null>(null)

  async function save() {
    try {
      const url = URL.createObjectURL(await exportBackup())
      const a = document.createElement('a')
      a.href = url
      a.download = `spese-viaggio-${new Date().toLocaleDateString('sv')}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      toastError(e, 'Backup non riuscito. Riprova.')
    }
  }
  async function restore() {
    try {
      await importBackup(found!)
      toast('Backup importato.')
    } catch (e) {
      toastError(e, 'Importazione non riuscita: i tuoi dati sono rimasti come prima.')
    }
    setFound(null)
  }

  return (
    <footer className="mt-10 flex flex-wrap items-center gap-2.5 border-t border-line py-6 text-[15px] text-soft">
      <p className="grow basis-72">I viaggi restano solo su questo dispositivo. Fai un backup ogni tanto, o per passarli su un altro.</p>
      {!empty && <button className="btn" onClick={save}>Esporta backup</button>}
      <button className="btn" onClick={() => input.current!.click()}>Importa backup</button>
      <input
        ref={input} type="file" accept=".json,application/json" hidden aria-label="Importa backup"
        onChange={async (e) => {
          const file = e.target.files![0]
          if (!file) return
          const json = await file.text()
          e.target.value = ''
          try {
            setFound(readBackup(json))
          } catch (err) {
            toastError(err, 'File non leggibile.')
          }
        }}
      />
      {found && (
        <Modal title="Importare il backup?" onClose={() => setFound(null)}>
          <p className="mb-4 text-ink">
            Contiene {found.trips.length === 1 ? '1 viaggio' : `${found.trips.length} viaggi`}: {found.trips.map((t) => t.name).join(', ')}.
            Se un viaggio c'è già su questo dispositivo, viene sostituito con quello del backup.
          </p>
          <div className="flex justify-end gap-2.5">
            <button className="btn" onClick={() => setFound(null)}>Annulla</button>
            <button className="btn-main" onClick={restore}>Importa</button>
          </div>
        </Modal>
      )}
    </footer>
  )
}
