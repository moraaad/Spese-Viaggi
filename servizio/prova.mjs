import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createTestHarness } from 'wrangler'

const CODE = 'AAAAA-BBBBB-CCCCC-DDDDD'
const OTHER = 'EEEEE-FFFFF-GGGGG-HHHHH'
const server = createTestHarness({
  root: import.meta.dirname,
  workers: [{ configPath: 'wrangler.jsonc', secrets: { CODICI: `${CODE}, ${OTHER}` }, vars: { MASSIMO_PERSONE: '2' } }],
})
before(() => server.listen())
after(() => server.close())
const call = async (method, data, code) => {
  const r = await server.fetch('/', {
    method, body: data && JSON.stringify(data), headers: code ? { authorization: `Bearer ${code}` } : {},
  })
  return [r.status, await r.json()]
}
const waiting = async (code) => (await call('GET', undefined, code))[1].pagamenti.map((p) => p.testo)

test('senza codice giusto non entra e non legge nessuno', async () => {
  for (const code of [undefined, '', 'corto', 'AAAAA-BBBBB-CCCCC-DDDDE']) {
    assert.equal((await call('POST', { codice: code, testo: 'x' }))[0], 401)
    assert.equal((await call('GET', undefined, code))[0], 401)
  }
})
test('riceve, consegna solo alla propria casella e cancella', async () => {
  assert.equal((await call('POST', { codice: 'aaaaa bbbbb ccccc ddddd', testo: '30 dic 2026, 17:40;ALDI;4,97 €' }))[0], 200)
  await call('POST', { codice: OTHER, testo: 'altro' })
  assert.deepEqual(await waiting(CODE), ['30 dic 2026, 17:40;ALDI;4,97 €'])
  const ids = (await call('GET', undefined, CODE))[1].pagamenti.map((p) => p.id)
  await call('DELETE', { ids }, OTHER)
  assert.equal((await waiting(CODE)).length, 1)
  await call('DELETE', { ids }, CODE)
  assert.deepEqual([await waiting(CODE), await waiting(OTHER)], [[], ['altro']])
})
test('un cliente attiva il suo codice da solo, entro il tetto', async () => {
  const [a, b, c] = ['A', 'B', 'C'].map((x) => `22222-33333-44444-5555${x}`)
  assert.equal((await call('POST', { codice: a, testo: 'x' }))[0], 401)
  assert.equal((await call('POST', { registra: true }, 'corto'))[0], 401)
  assert.equal((await call('POST', { registra: true }, a))[0], 200)
  assert.equal((await call('POST', { registra: true }, a))[0], 200)
  assert.equal((await call('POST', { registra: true }, b))[0], 200)
  assert.equal((await call('POST', { registra: true }, c))[0], 403)
  assert.equal((await call('POST', { registra: true }, CODE))[0], 200)
  assert.equal((await call('POST', { codice: a, testo: 'di A' }))[0], 200)
  assert.deepEqual([await waiting(a), await waiting(b)], [['di A'], []])
  assert.equal((await call('GET', undefined, c))[0], 401)
})
test('accetta i nomi dei campi con la maiuscola', async () => {
  assert.equal((await call('POST', { 'Codice ': OTHER, Testo: 'maiuscolo' }))[0], 200)
  assert.ok((await waiting(OTHER)).includes('maiuscolo'))
})
test('rifiuta dati sbagliati', async () => {
  assert.equal((await call('POST', { codice: CODE, testo: '' }))[0], 400)
  assert.equal((await call('POST', { codice: CODE, testo: 'x'.repeat(501) }))[0], 400)
  assert.equal((await server.fetch('/', { method: 'POST', body: 'non json' })).status, 400)
})
test('la pulizia toglie solo i pagamenti vecchi', async () => {
  const worker = server.getWorker()
  const { DB: db } = await worker.getEnv()
  await call('POST', { codice: CODE, testo: 'vecchio' })
  await db.prepare("UPDATE pagamenti SET ricevuto = ? WHERE testo = 'vecchio'").bind(Date.now() - 31 * 86_400_000).run()
  await call('POST', { codice: CODE, testo: 'nuovo' })
  await worker.scheduled({ cron: '0 3 * * *' })
  assert.deepEqual(await waiting(CODE), ['nuovo'])
})
