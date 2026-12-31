import { useEffect, useRef, type ReactNode } from 'react'
import { euro, sum, toPerson } from '../lib/format.ts'
import { APART_CATEGORIES, CATEGORIES, isDebt, isExpense, MAIN_CATEGORIES, type Item, type Photo } from '../lib/types.ts'
import { Icon } from './Icon.tsx'
import { blobUrl } from './Image.tsx'

const ROW = 'flex min-h-11 w-full items-center gap-2.5 rounded-lg py-1.5 text-left'
const Total = ({ label, amount, big }: { label: string; amount: number; big?: boolean }) => (
  <li className={ROW + (big ? ' text-xl font-bold' : '')}>
    <span className="grow">{label}</span>
    <span className={big ? 'text-[34px] font-extrabold tracking-tight' : 'font-bold'}>{euro(amount)}</span>
  </li>
)

export function Ledger({ items, photos, onOpen }: { items: Item[]; photos: Photo[]; onOpen: (id: string) => void }) {
  // Evidenzia solo le voci arrivate dopo l'apertura del viaggio.
  const seen = useRef(new Set(items.map((i) => i.id)))
  const fresh = new Set(items.filter((i) => !seen.current.has(i.id)).map((i) => i.id))
  useEffect(() => {
    const timer = setTimeout(() => items.forEach((i) => seen.current.add(i.id)), 2400)
    return () => clearTimeout(timer)
  }, [items])

  const expenses = items.filter(isExpense)
  const of = (category: string) => expenses.filter((i) => i.category === category)
  const row = (item: Item, label = item.name, sub = false): ReactNode => {
    const pics = photos.filter((p) => p.itemId === item.id)
    const struck = isExpense(item) && item.paid ? 'text-soft line-through decoration-2' : ''
    return (
      <li key={item.id}>
        <button className={`${ROW} hover:bg-lav ${sub ? 'pl-3.5 text-[15px]' : ''} ${fresh.has(item.id) ? 'animate-fresh' : ''}`} title="Modifica" onClick={() => onOpen(item.id)}>
          {pics.length > 0 && <img className="size-8 rounded-lg object-cover" alt={`${pics.length} foto`} src={blobUrl(pics.at(-1)!.id, pics.at(-1)!.blob)} />}
          <span className={`grow wrap-anywhere ${struck}`}>{label}{isExpense(item) && item.wallet?.draft && <small className="block text-soft">da confermare</small>}</span>
          <span className={`font-bold whitespace-nowrap tabular-nums ${struck}`}>{item.amount != null && euro(item.amount)}</span>
          <Icon name="modifica" className="size-4 text-[#8a83b5]" />
        </button>
      </li>
    )
  }

  return (
    <>
      <div className="columns-[290px_2] gap-4.5">
        {MAIN_CATEGORIES.filter((c) => c !== 'altro' || of(c).length).map((c) => (
          <section key={c} className="card mb-4.5 break-inside-avoid">
            <h3 className="mb-2 flex items-center gap-2.5 text-lg">
              <i className="grid size-10 place-items-center rounded-full bg-lav text-main"><Icon name={c} /></i>
              <span className="grow">{CATEGORIES[c]}</span>
              <span className="whitespace-nowrap">tot {euro(sum(of(c)))}</span>
            </h3>
            {of(c).length ? <ul className="divide-y divide-line">{of(c).map((i) => row(i))}</ul> : <p className="pb-2 text-soft">Ancora nessuna voce</p>}
          </section>
        ))}
      </div>
      <section className="rounded-[20px] bg-lav px-4.5 py-3 [&_button:hover]:bg-lav-dark">
        <ul className="divide-y divide-[#dcd7f1]">
          <Total label="Totale categorie" amount={sum(MAIN_CATEGORIES.flatMap(of))} />
          {items.filter(isDebt).map((d) => row(d, d.direction === 'mi_deve' ? `${d.name} ti deve` : `di cui ${toPerson(d.name)}`, true))}
          {APART_CATEGORIES.flatMap((c) => {
            const list = of(c)
            // Una sola voce chiamata "Hotel" non ha bisogno di una riga di totale sopra.
            if (list.length === 1 && list[0].name.toLowerCase() === c) return [row(list[0])]
            return [<Total key={c} label={CATEGORIES[c]} amount={sum(list)} />, ...list.map((i) => row(i, i.name, true))]
          })}
          <Total label="Finale speso" amount={sum(expenses)} big />
        </ul>
      </section>
    </>
  )
}
