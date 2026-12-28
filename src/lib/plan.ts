import { euro, sum, toPerson } from './format.ts'
import type { Action } from './parse.ts'
import { CATEGORIES, isDebt, isExpense, type Category, type Change, type Debt, type Item, type Trip } from './types.ts'

export interface Plan {
  changes: Change[]
  undo: Change[]
  added: string[]
  reply: string
  pending?: string
}

const debtLine = (d: Debt) =>
  d.direction === 'mi_deve' ? `${d.name} ti deve ${euro(d.amount)}.` : `Devi ${euro(d.amount)} ${toPerson(d.name)}.`

/** Trasforma le azioni in scritture, con la risposta e il modo di annullarle. Non tocca il database. */
export function makePlan(
  actions: Action[],
  trip: Trip,
  items: Item[],
  newId: () => string = () => crypto.randomUUID(),
  now = Date.now(),
): Plan {
  const after = new Map(items.map((i) => [i.id, i]))
  const touched = new Set<Category>()
  const lines: string[] = []
  const added: string[] = []
  let pending: string | undefined
  let rename: string | undefined

  for (const a of actions) {
    switch (a.do) {
      case 'add': {
        const id = newId()
        after.set(id, {
          kind: 'spesa', id, tripId: trip.id, name: a.name, amount: a.amount,
          category: a.category, paid: a.paid, createdAt: now + added.length,
        })
        added.push(id)
        touched.add(a.category)
        const amount = a.amount == null ? '' : ', ' + euro(a.amount)
        lines.push(`Aggiunto in ${CATEGORIES[a.category]}: ${a.name}${amount}${a.paid ? ' (già pagato o prenotato)' : ''}`)
        break
      }
      case 'remove':
        after.delete(a.item.id)
        if (isExpense(a.item)) touched.add(a.item.category)
        lines.push(isDebt(a.item) ? `Tolto il debito con ${a.item.name}.` : `Tolto: ${a.item.name}${a.item.amount == null ? '' : ', ' + euro(a.item.amount)}`)
        break
      case 'edit': {
        const next = { ...a.item }
        const what: string[] = []
        if (a.amount !== undefined && a.amount !== next.amount) {
          next.amount = a.amount
          what.push(euro(a.amount))
        }
        if (isExpense(next)) {
          touched.add(next.category)
          if (a.category && a.category !== next.category) {
            next.category = a.category
            touched.add(a.category)
            what.push('spostato in ' + CATEGORIES[a.category])
          }
          if (a.paid !== undefined && a.paid !== next.paid) {
            next.paid = a.paid
            what.push(a.paid ? 'già pagato o prenotato' : 'non ancora pagato')
          }
        }
        if (what.length) after.set(next.id, next)
        lines.push(`${next.name}: ${what.join(', ') || 'era già così'}`)
        break
      }
      case 'debt': {
        const old = [...after.values()].find(
          (i): i is Debt => isDebt(i) && i.direction === a.direction && i.name.toLowerCase() === a.person.toLowerCase(),
        )
        const debt: Debt = {
          kind: 'debito', id: old?.id ?? newId(), tripId: trip.id, name: old?.name ?? a.person,
          amount: (a.replace ? 0 : (old?.amount ?? 0)) + a.amount, direction: a.direction, createdAt: old?.createdAt ?? now,
        }
        after.set(debt.id, debt)
        lines.push((old ? 'In tutto: ' : '') + debtLine(debt))
        break
      }
      case 'rename':
        rename = a.name
        lines.push(`Il viaggio ora si chiama ${a.name}.`)
        break
      case 'total': {
        const list = items.filter(isExpense)
        lines.push(
          a.category
            ? `${CATEGORIES[a.category]}: ${euro(sum(list.filter((i) => i.category === a.category)))}.`
            : `Finale speso: ${euro(sum(list))}.`,
        )
        break
      }
      case 'debts': {
        const list = items.filter(isDebt)
        lines.push(...(list.length ? list.map(debtLine) : ['Nessun debito in questo viaggio.']))
        break
      }
      case 'say':
        lines.push(a.text)
        pending = a.pending
        break
      case 'undo':
        break
    }
  }

  const before = new Map(items.map((i) => [i.id, i]))
  const changes: Change[] = []
  const undo: Change[] = []
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const old = before.get(id) ?? null
    const next = after.get(id) ?? null
    if (old === next) continue
    changes.push({ type: 'item', id, item: next })
    undo.push({ type: 'item', id, item: old })
  }
  if (rename && rename !== trip.name) {
    changes.push({ type: 'rename', name: rename })
    undo.push({ type: 'rename', name: trip.name })
  }
  if (touched.size && changes.length) {
    const all = [...after.values()].filter(isExpense)
    const totals = [...touched].map((c) => `${CATEGORIES[c]} tot ${euro(sum(all.filter((i) => i.category === c)))}`)
    lines.push(`${totals.join(', ')}. Finale ${euro(sum(all))}.`)
  }
  return { changes, undo, added, reply: lines.join('\n'), pending }
}
