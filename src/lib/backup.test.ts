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

it.each([
  'non json', '{}', JSON.stringify({ ...good, version: 9 }),
  JSON.stringify({ ...good, items: [{ ...good.items[0], tripId: 'altro' }] }),
  JSON.stringify({ ...good, items: [{ ...good.items[0], category: 'constructor' }] }),
  JSON.stringify({ ...good, items: [{ ...good.items[0], amount: -5 }] }),
  JSON.stringify({ ...good, photos: [{ ...good.photos[0], blob: 'data:text/html;base64,AAAA' }] }),
])('rifiuta un file rovinato', (json) => expect(() => readBackup(json)).toThrow('non è un backup valido'))
