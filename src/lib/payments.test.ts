import { describe, expect, it } from 'vitest'
import { cleanUrl, newCode } from './cloud.ts'
import { findTwin, parseDate, parseMoney, readRow, shopCategory, sortIncoming } from './payments.ts'
import type { Expense, Trip } from './types.ts'

const trip = (id: string, from: string, to: string): Trip => ({ id, name: id, from, to, art: 'mare', createdAt: 0 })
const spesa = (name: string, more: Partial<Expense> = {}): Expense => ({
  kind: 'spesa', id: name, tripId: 't', name, amount: 1000, category: 'altro', paid: false, createdAt: 0, ...more,
})

describe('parseDate', () => {
  it.each([
    ['2026-12-30T14:20:00+01:00', '2026-12-30T14:20'], ['2026-12-30 14:20', '2026-12-30T14:20'], ['2026-12-30', '2026-12-30T00:00'],
    ['30/12/2026, 14:20', '2026-12-30T14:20'], ['30/12/26, 9:05', '2026-12-30T09:05'], ['30 dic 2026 alle ore 14:20', '2026-12-30T14:20'],
    ['30 dicembre 2026 alle 14:20', '2026-12-30T14:20'], ['mercoledì 30 dic 2026, 14.20', '2026-12-30T14:20'],
  ])('%s', (text, at) => expect(parseDate(text)).toBe(at))
  it.each(['', 'Pagamenti', '31/02/2026', '30 xyz 2026', '2026-13-01'])('rifiuta %j', (text) => expect(parseDate(text)).toBeUndefined())
})

describe('parseMoney', () => {
  it.each([
    ['12,50 €', 1250], ['€ 12,50', 1250], ['€12.50', 1250], ['12.50 EUR', 1250], ['12,5', 1250], ['7', 700],
    ['1.234,50 €', 123450], ['1,234.50 €', 123450], ['1.200 €', 120000], ['12,50\u00a0€', 1250],
  ])('%s', (text, amount) => expect(parseMoney(text)).toEqual({ amount }))
  it.each(['$12.00', '12,00 CHF', '£3.40'])('%s resta nella sua valuta', (text) => expect(parseMoney(text)).toEqual({ amount: null, foreign: text }))
  it.each(['', '€', '-5,00 €', '0,00 €', 'dodici'])('rifiuta %j', (text) => expect(parseMoney(text)).toBeUndefined())
})

it('legge un pagamento come lo scrive l\'iPhone', () => {
  const read = (testo: string) => readRow({ id: 'k', testo })
  expect(read('30 dic 2026, 17:40;ALDI;4,97 €')).toEqual({ key: 'k', at: '2026-12-30T17:40', merchant: 'ALDI', amount: 497 })
  expect(read('30/12/2026, 14:20; Bar; Roma ; € 3,50')).toMatchObject({ merchant: 'Bar; Roma', amount: 350 })
  expect(read('30 dic 2026, 17:40;;5 €')).toMatchObject({ merchant: 'Pagamento senza nome' })
  // Quello che arriva premendo ▶ senza un pagamento vero
  expect(read('30 dic 2026, 17:22;;')).toBeUndefined()
  expect(read('Testo')).toBeUndefined()
})

it('assegna i pagamenti al viaggio in corso, estremi compresi', () => {
  const trips = [trip('Lisbona', '2026-12-28', '2026-12-30'), trip('Porto', '2026-12-30', '2027-01-02'), trip('Senza date', '', '')]
  const s = sortIncoming([
    { id: 'a', testo: '29 dic 2026, 10:00;Bar;2 €' }, { id: 'b', testo: '30 dic 2026, 23:59;Taxi;9 €' }, { id: 'c', testo: '27 dic 2026, 10:00;Edicola;3 €' },
    { id: 'd', testo: '30 dic 2026, 17:22;;' }, { id: 'e', testo: '29 dic 2026, 10:00;Bar;2 €' }, { id: 'f', testo: '29 dic 2026, 10:00;Bar;2 €' },
  ], trips, new Set(['f']))
  expect(s.fresh.map((f) => [f.row.key, f.trip.name])).toEqual([['a', 'Lisbona'], ['b', 'Porto'], ['e', 'Lisbona']])
  expect([s.outside.map((r) => r.key), s.unread.map((r) => r.id), s.known]).toEqual([['c'], ['d'], ['f']])
})

describe('categoria del negozio', () => {
  it.each([
    ['Esselunga Milano', 'cibo'], ['TRENITALIA SPA', 'trasporti'], ['Pizzeria da Gino', 'cibo'], ['Booking.com', 'hotel'], ['Rossi SRL', 'altro'],
  ])('%s', (name, category) => expect(shopCategory(name, [])).toBe(category))
  it('ricorda una correzione, anche se la voce ha cambiato nome', () => {
    const wallet = { merchant: 'Rossi SRL', at: '2026-12-29T10:00', draft: false }
    expect(shopCategory('ROSSI srl', [spesa('Calamite', { category: 'souvenir', wallet })])).toBe('souvenir')
  })
})

describe('doppioni', () => {
  const row = { key: 'k', merchant: 'Bar Roma', at: '2026-12-29T10:05', amount: 1000 }
  const wallet = (at: string) => ({ merchant: 'Bar Roma', at, draft: false })
  it('stesso negozio e importo a pochi minuti', () => expect(findTwin(row, [spesa('Bar', { wallet: wallet('2026-12-29T10:00') })])).toBe('Bar'))
  it('non dopo un\'ora', () => expect(findTwin(row, [spesa('Bar', { wallet: wallet('2026-12-29T11:05') })])).toBeUndefined())
  it('scritta a mano lo stesso giorno', () =>
    expect(findTwin(row, [spesa('Colazione', { createdAt: new Date('2026-12-29T18:00').getTime() })])).toBe('Colazione'))
  it('importo diverso', () => expect(findTwin(row, [spesa('Colazione', { amount: 900, createdAt: new Date('2026-12-29T18:00').getTime() })])).toBeUndefined())
})

describe('collegamento', () => {
  it.each([
    ['spese-viaggi.tizio.workers.dev', 'https://spese-viaggi.tizio.workers.dev/'], [' https://a.workers.dev/ ', 'https://a.workers.dev/'], ['http://localhost:8787', 'http://localhost:8787/'],
  ])('%s', (text, url) => expect(cleanUrl(text)).toBe(url))
  it.each(['', 'http://a.workers.dev', 'ciao', 'javascript:alert(1)'])('rifiuta %j', (text) => expect(cleanUrl(text)).toBeUndefined())
  it('crea codici lunghi e sempre diversi', () => {
    expect(newCode()).toMatch(/^[A-HJKMNP-Z2-9]{5}(-[A-HJKMNP-Z2-9]{5}){3}$/)
    expect(newCode()).not.toBe(newCode())
  })
})
