import { expect, it } from 'vitest'
import { readBackup } from './backup.ts'

const good = {
  format: 'spese-viaggio', version: 1,
  trips: [{ id: 't', name: 'Lisbona', from: '2026-05-01', to: '', art: 'mare', createdAt: 1 }],
  items: [{ id: 'i', tripId: 't', kind: 'spesa', name: 'Kebab', amount: 1000, category: 'cibo', paid: false, createdAt: 1 }],
  photos: [{ id: 'p', tripId: 't', itemId: 'i', blob: 'data:image/png;base64,AAAA', createdAt: 1 }],
  messages: [{ id: 'm', tripId: 't', role: 'me', text: 'kebab 10', createdAt: 1 }],
}

it('legge un backup valido', () => {
  const b = readBackup(JSON.stringify(good))
  expect(b.trips).toEqual(good.trips)
  expect(b.items).toEqual(good.items)
  expect(b.photos[0].blob.type).toBe('image/png')
})

it('conserva i pagamenti da iPhone e accetta i backup di prima', () => {
  const wallet = { merchant: 'Bar', at: '2026-05-01T10:00', draft: true, foreign: '$5.00' }
  const payment = { key: 'k', tripId: 't', itemId: 'i', merchant: 'Bar', at: '2026-05-01T10:00', amount: null, foreign: '$5.00', category: 'cibo' }
  const b = readBackup(JSON.stringify({ ...good, items: [{ ...good.items[0], amount: null, wallet }], payments: [payment] }))
  expect(b.items[0]).toMatchObject({ wallet })
  expect(b.payments).toEqual([payment])
  expect(readBackup(JSON.stringify(good)).payments).toEqual([])
})

it.each([
  JSON.stringify({ ...good, payments: [{ key: 'k', tripId: 'altro' }] }),
  JSON.stringify({ ...good, items: [{ ...good.items[0], wallet: { merchant: 'Bar', at: 'ieri', draft: true } }] }),
  'non json', '{}', JSON.stringify({ ...good, version: 9 }),
  JSON.stringify({ ...good, items: [{ ...good.items[0], tripId: 'altro' }] }),
  JSON.stringify({ ...good, items: [{ ...good.items[0], category: 'constructor' }] }),
  JSON.stringify({ ...good, items: [{ ...good.items[0], amount: -5 }] }),
  JSON.stringify({ ...good, photos: [{ ...good.photos[0], blob: 'data:text/html;base64,AAAA' }] }),
])('rifiuta un file rovinato', (json) => expect(() => readBackup(json)).toThrow('non è un backup valido'))
