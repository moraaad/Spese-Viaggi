import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db.ts'
import { activeTrips, confirmItems, cost, excludeItem, moveDraft, restorePayment, whenPaid } from '../lib/payments.ts'
import { CATEGORIES, isExpense, type Category, type Item, type Payment, type Trip } from '../lib/types.ts'
import { toastError } from './Toast.tsx'

const run = (work: Promise<unknown>) => void work.catch((e) => toastError(e, 'Modifica non salvata. Riprova.'))

/** Pagamenti arrivati da iPhone: da confermare sopra, esclusi sotto. */
export function Drafts({ trip, items, payments, onOpen }: { trip: Trip; items: Item[]; payments: Payment[]; onOpen: (id: string) => void }) {
  const trips = useLiveQuery(() => db.trips.toArray()) ?? []
  const drafts = items.filter(isExpense).filter((i) => i.wallet?.draft)
  const ready = drafts.filter((i) => i.amount != null && !i.wallet!.twin)
  const present = new Set(items.map((i) => i.id))
  const excluded = payments.filter((p) => !present.has(p.itemId))
  if (!drafts.length && !excluded.length) return null

  return (
    <section className="card mb-4.5" aria-label="Pagamenti da iPhone">
      {drafts.length > 0 && (
        <>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-[22px]">Da confermare ({drafts.length})</h2>
            {ready.length > 1 && <button className="btn" onClick={() => run(confirmItems(ready.map((i) => i.id)))}>Conferma {ready.length === drafts.length ? 'tutte' : `le ${ready.length} senza dubbi`}</button>}
          </div>
          <ul className="divide-y divide-line">
            {drafts.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 grow basis-60">
                  <p className="flex gap-2.5"><b className="grow wrap-anywhere">{i.name}</b><b className="whitespace-nowrap">{cost({ amount: i.amount, foreign: i.wallet!.foreign })}</b></p>
                  <p className="text-[15px] text-soft">{whenPaid(i.wallet!.at)}</p>
                  {i.wallet!.twin && <p className="text-[15px] text-err">Forse c'è già: {i.wallet!.twin}</p>}
                  {i.amount == null && <p className="text-[15px] text-err">Non è in euro: scrivi quanto hai speso in €. Per ora non è nel totale.</p>}
                </div>
                {activeTrips(i.wallet!.at, trips).length > 1 && (
                  <select className="field" aria-label={`Viaggio di ${i.name}`} value={trip.id} onChange={(e) => run(moveDraft(i, e.target.value))}>
                    {[trip, ...activeTrips(i.wallet!.at, trips).filter((t) => t.id !== trip.id)].map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                )}
                <div className="flex w-full items-center gap-1.5 sm:w-auto">
                  <select
                    className="field w-auto grow basis-0 px-2.5 sm:basis-auto" aria-label={`Categoria di ${i.name}`} value={i.category}
                    onChange={(e) => run(db.items.put({ ...i, category: e.target.value as Category }))}
                  >
                    {Object.entries(CATEGORIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                  <button className="btn-del px-3" aria-label={`Escludi ${i.name}`} onClick={() => run(excludeItem(i.id))}>Escludi</button>
                  {i.amount == null
                    ? <button className="btn-main px-3.5" onClick={() => onOpen(i.id)}>Scrivi importo</button>
                    : <button className="btn-main px-3.5" aria-label={`Conferma ${i.name}`} onClick={() => run(confirmItems([i.id]))}>Conferma</button>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {excluded.length > 0 && (
        <details className="py-1.5">
          <summary className="min-h-11 cursor-pointer py-2.5 text-soft">Pagamenti esclusi: {excluded.length}</summary>
          <ul className="divide-y divide-line">
            {excluded.map((p) => (
              <li key={p.key} className="flex items-center gap-2.5 py-1.5">
                <span className="grow wrap-anywhere">{p.merchant}, {whenPaid(p.at)}</span>
                <b className="whitespace-nowrap">{cost(p)}</b>
                <button className="btn" aria-label={`Riprendi ${p.merchant}`} onClick={() => run(restorePayment(p))}>Riprendi</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
