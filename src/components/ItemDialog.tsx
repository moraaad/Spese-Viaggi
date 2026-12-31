import { useState } from 'react'
import { db } from '../lib/db.ts'
import { euro, parseAmount } from '../lib/format.ts'
import { confirmed, whenPaid } from '../lib/payments.ts'
import { ALL_CATEGORIES, CATEGORIES, isDebt, isExpense, type Category, type Item, type Photo } from '../lib/types.ts'
import { Modal, Required } from './Modal.tsx'
import { PhotoButton } from './PhotoButton.tsx'
import { Thumbs } from './Photos.tsx'
import { toast, toastError } from './Toast.tsx'

export function ItemDialog({ item, photos, onPhoto, onClose }: { item: Item; photos: Photo[]; onPhoto: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState(item.name)
  const [amount, setAmount] = useState(item.amount == null ? '' : euro(item.amount).replace(/[^\d,]/g, ''))
  const [category, setCategory] = useState<Category>(isExpense(item) ? item.category : 'altro')
  const [paid, setPaid] = useState(isExpense(item) && item.paid)
  const [sure, setSure] = useState(false)
  const [warning, setWarning] = useState('')

  const wallet = isExpense(item) ? item.wallet : undefined

  async function save() {
    const cents = amount.trim() ? parseAmount(amount) : null
    if (!name.trim()) return setWarning('Scrivi un nome.')
    if (cents === undefined || (isDebt(item) && !cents)) return setWarning("Scrivi l'importo così: 12,50")
    try {
      if (isDebt(item)) await db.items.put({ ...item, name: name.trim(), amount: cents! })
      else {
        const next = { ...item, name: name.trim(), amount: cents, category, paid }
        await db.items.put(cents == null ? next : confirmed(next))
      }
      onClose()
    } catch (e) {
      toastError(e, 'Modifica non salvata. Riprova.')
    }
  }
  async function remove() {
    if (!sure) return setSure(true)
    try {
      await db.items.delete(item.id)
      toast(photos.length ? 'Voce eliminata. Le sue foto restano nella raccolta.' : 'Voce eliminata.')
      onClose()
    } catch (e) {
      toastError(e, 'Voce non eliminata. Riprova.')
    }
  }

  return (
    <Modal title="Modifica voce" onClose={onClose}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        {wallet && <p className="text-soft">Pagamento da iPhone: {wallet.merchant}, {whenPaid(wallet.at)}{wallet.foreign && `, ${wallet.foreign}`}</p>}
        <label className="grid gap-1 font-bold">
          <span><Required />Nome</span>
          <input className="field" required maxLength={90} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid min-w-0 gap-1 font-bold">
            Importo in €
            <input className="field" inputMode="decimal" autoComplete="off" placeholder="senza importo" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          {isExpense(item) && (
            <label className="grid min-w-0 gap-1 font-bold">
              Categoria
              <select className="field" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORIES[c]}</option>)}
              </select>
            </label>
          )}
        </div>
        {isExpense(item) && (
          <>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-bold">
              <input type="checkbox" className="size-5.5 accent-main" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
              Già pagata o prenotata
            </label>
            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-2.5"><b>Foto</b><PhotoButton tripId={item.tripId} itemId={item.id} /></div>
              {photos.length > 0 && <Thumbs photos={photos} onOpen={onPhoto} />}
            </div>
          </>
        )}
        <p role="alert" className="text-err empty:hidden">{warning}</p>
        <div className="flex flex-wrap justify-end gap-2.5">
          <button type="button" className="btn-del mr-auto" onClick={remove}>{sure ? 'Conferma eliminazione' : 'Elimina voce'}</button>
          <button type="button" className="btn" onClick={onClose}>Annulla</button>
          <button className="btn-main">{wallet?.draft ? 'Salva e conferma' : 'Salva'}</button>
        </div>
      </form>
    </Modal>
  )
}
