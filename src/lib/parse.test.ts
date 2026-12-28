import { describe, expect, it } from 'vitest'
import { parseAmount } from './format.ts'
import { parseMessage, type Action } from './parse.ts'
import { makePlan } from './plan.ts'
import type { Category, Debt, Expense, Item, Trip } from './types.ts'

const trip: Trip = { id: 't', name: 'Lisbona', from: '', to: '', art: 'mare', createdAt: 0 }
const spesa = (name: string, amount: number | null, category: Category, id = name): Expense => ({
  kind: 'spesa', id, tripId: 't', name, amount, category, paid: false, createdAt: 0,
})
const debito = (name: string, amount: number): Debt => ({
  kind: 'debito', id: name, tripId: 't', name, amount, direction: 'devo', createdAt: 0,
})
/** Le spese aggiunte come [categoria, nome, centesimi, pagata?] */
const adds = (text: string, items: Item[] = []) =>
  parseMessage(text, items).map((a) =>
    a.do === 'add' ? [a.category, a.name.replaceAll('\u00a0', ' '), a.amount, ...(a.paid ? ['pagata'] : [])] : a,
  )
const plan = (text: string, items: Item[] = []) => {
  let n = 0
  return makePlan(parseMessage(text, items), trip, items, () => 'n' + ++n, 1)
}

describe('parseAmount', () => {
  it.each([
    ['12', 1200], ['12,5', 1250], ['12.50', 1250], ['1.200', 120000], ['1.200,50', 120050], ['€ 7', 700], ['0,1', 10], ['19,99', 1999],
  ])('%s', (text, cents) => expect(parseAmount(text)).toBe(cents))
  it.each(['', 'abc', '-3', '1,234', '99999999999'])('rifiuta %j', (text) => expect(parseAmount(text)).toBeUndefined())
})

describe('nuove spese', () => {
  it.each<[string, unknown[][]]>([
    ['kebab 10 euro', [['cibo', 'Kebab', 1000]]],
    ['Kebab 10€', [['cibo', 'Kebab', 1000]]],
    ['10 euro kebab', [['cibo', 'Kebab', 1000]]],
    ['ho speso 12,50 euro per il taxi', [['trasporti', 'Taxi', 1250]]],
    ['taxi da 20 euro', [['trasporti', 'Taxi', 2000]]],
    ['hotel 115 euro, prenotato', [['hotel', 'Hotel', 11500, 'pagata']]],
    ['volo 1.200 euro già pagato', [['volo', 'Volo', 120000, 'pagata']]],
    ['hotel 90 da pagare', [['hotel', 'Hotel', 9000]]],
    ['caffè 1,50', [['cibo', 'Caffè', 150]]],
    ['tè 5', [['cibo', 'Tè', 500]]],
    ['pranzo al museo 14', [['cibo', 'Pranzo al museo', 1400]]],
    ['spesa taxi 20', [['trasporti', 'Spesa taxi', 2000]]],
    ['spesa 2° giorno 15', [['cibo', 'Spesa 2° giorno', 1500]]],
    ['treno delle 18:30 22 euro', [['trasporti', 'Treno delle 18:30', 2200]]],
    ['ho preso un gelato da 3 euro', [['cibo', 'Gelato', 300]]],
    ['ho pagato il taxi 20', [['trasporti', 'Taxi', 2000, 'pagata']]],
    ['La Scala 25', [['altro', 'La Scala', 2500]]],
    ['adattatore 8', [['altro', 'Adattatore', 800]]],
    ['cibo: poke 12', [['cibo', 'Poke', 1200]]],
    ['poke 12 in cibo', [['cibo', 'Poke', 1200]]],
    ['3 birre da 4 euro', [['cibo', '3 birre', 1200]]],
    ['2 biglietti metro 5 euro', [['trasporti', '2 biglietti metro', 500]]],
    ['cena 60 diviso 3', [['cibo', 'Cena', 2000]]],
    ['castello', [['attrazioni', 'Castello', null]]],
    ['museo gratis', [['attrazioni', 'Museo', 0]]],
    ['kebab 10,5, taxi 20', [['cibo', 'Kebab', 1050], ['trasporti', 'Taxi', 2000]]],
    ['taxi 20, pane e vino 8', [['trasporti', 'Taxi', 2000], ['cibo', 'Pane e vino', 800]]],
    ['metro 3\nmuseo 12\ncalamita 4', [['trasporti', 'Metro', 300], ['attrazioni', 'Museo', 1200], ['souvenir', 'Calamita', 400]]],
    ['colazione 6 e tè 5', [['cibo', 'Colazione 6 € + tè 5 €', 1100]]],
    ['pranzo 12 e cena 20', [['cibo', 'Pranzo', 1200], ['cibo', 'Cena', 2000]]],
    ['colazione 6 e museo 5', [['cibo', 'Colazione', 600], ['attrazioni', 'Museo', 500]]],
  ])('%s', (text, expected) => expect(adds(text)).toEqual(expected))

  it('ricorda la categoria scelta in precedenza', () =>
    expect(adds('adattatore 9', [spesa('Adattatore', 800, 'souvenir')])).toEqual([['souvenir', 'Adattatore', 900]]))
  it("chiede l'importo se manca", () => expect(parseMessage('taxi', [])).toMatchObject([{ do: 'say', pending: 'taxi' }]))
  it.each(['ciao', '10', 'cena 20 dollari', 'taxi $15'])('non inventa spese da %j', (text) =>
    expect(parseMessage(text, [])).toMatchObject([{ do: 'say' }]))
})

describe('debiti', () => {
  it.each<[string, Partial<Action>]>([
    ['73 ad ali', { do: 'debt', person: 'Ali', amount: 7300, direction: 'devo' }],
    ['devo 73 euro ad Ali', { do: 'debt', person: 'Ali', amount: 7300, direction: 'devo' }],
    ['devo ad Ali 73', { do: 'debt', person: 'Ali', amount: 7300, direction: 'devo' }],
    ['Marta mi deve 20', { do: 'debt', person: 'Marta', amount: 2000, direction: 'mi_deve' }],
  ])('%s', (text, expected) => expect(parseMessage(text, [])).toMatchObject([expected]))
  it('somma i debiti con la stessa persona e non tocca i totali', () => {
    const p = plan('devo 20 ad ali', [debito('Ali', 5000)])
    expect(p.changes).toMatchObject([{ id: 'Ali', item: { amount: 7000 } }])
    expect(p.reply).not.toContain('Finale')
  })
  it('salda', () => expect(plan('ho saldato con Ali', [debito('Ali', 5000)]).changes).toEqual([{ type: 'item', id: 'Ali', item: null }]))
})

describe('correzioni', () => {
  const items = [spesa('Kebab', 1000, 'cibo'), spesa('Hotel', 11500, 'hotel'), spesa('Poke', 1200, 'altro')]
  it.each([
    ['togli il kebab', 'Kebab', null],
    ['cambia kebab a 12', 'Kebab', { amount: 1200 }],
    ['kebab 12 invece di 10', 'Kebab', { amount: 1200 }],
    ['kebab era 12', 'Kebab', { amount: 1200 }],
    ['sposta poke in cibo', 'Poke', { category: 'cibo' }],
    ['hotel prenotato', 'Hotel', { paid: true }],
    ['metti hotel come pagato', 'Hotel', { paid: true }],
    ["l'hotel è già pagato", 'Hotel', { paid: true }],
  ])('%s', (text, id, item) => {
    const p = plan(text, items)
    expect(p.changes).toMatchObject([{ id, item }])
    expect(p.undo).toEqual([{ type: 'item', id, item: items.find((i) => i.id === id) }])
  })
  it('non sceglie a caso tra due voci uguali', () => {
    const two = [spesa('Kebab', 1000, 'cibo', 'a'), spesa('Kebab', 800, 'cibo', 'b')]
    expect(plan('togli kebab', two).changes).toEqual([])
    expect(plan('togli kebab 8', two).changes).toMatchObject([{ id: 'b', item: null }])
  })
  it('non trova la voce', () => expect(plan('togli sushi', items).changes).toEqual([]))
  it('risponde con i totali', () => {
    expect(plan('quanto ho speso?', items).reply).toContain('137')
    expect(plan('quanto ho speso per il cibo?', items).reply).toContain('Cibo: 10')
  })
  it('rinomina e sa tornare indietro', () => {
    const p = plan('rinomina in Porto')
    expect(p.changes).toEqual([{ type: 'rename', name: 'Porto' }])
    expect(p.undo).toEqual([{ type: 'rename', name: 'Lisbona' }])
  })
})
