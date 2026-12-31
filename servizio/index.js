// Riceve i pagamenti dal telefono e li tiene finché l'app non li ha salvati.
//   POST   { registra: true }   dall'app, attiva un codice nuovo
//   POST   { codice, testo }   dal telefono, testo = "data;negozio;importo"
//   GET    pagamenti in attesa, per l'app
//   DELETE { ids }             pagamenti già salvati nell'app
// Registrazione, GET e DELETE vogliono il codice nell'intestazione Authorization: Bearer <codice>.

const DAYS = 30
const MAX_WAITING = 500
const MAX_NEW_PER_DAY = 20
const UNUSED_DAYS = 365
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-max-age': '86400',
}
const reply = (data, status = 200) => Response.json(data, { status, headers: { ...CORS, 'cache-control': 'no-store' } })

/** Maiuscole, spazi e trattini non contano: il codice si può scrivere a mano. */
const clean = (code) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
async function hash(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const isCode = (code) => code.length >= 20 && code.length <= 100

/** Ogni codice ha la sua casella: vale se è in CODICI o se l'app lo ha registrato. */
async function known(box, env) {
  const fixed = await Promise.all(String(env.CODICI ?? '').split(',').map(clean).filter(isCode).map(hash))
  return fixed.includes(box) || !!(await env.DB.prepare('SELECT 1 FROM caselle WHERE id = ?').bind(box).first())
}
/** Registra un codice nuovo, entro il tetto di persone e di iscrizioni al giorno. */
async function register(box, env) {
  if (await known(box, env)) return reply({ ok: true })
  const now = Date.now()
  const { meta } = await env.DB.prepare(
    'INSERT INTO caselle (id, creata, vista) SELECT ?1, ?2, ?2 WHERE (SELECT count(*) FROM caselle) < ?3 AND (SELECT count(*) FROM caselle WHERE creata > ?4) < ?5 ON CONFLICT DO NOTHING',
  )
    .bind(box, now, Number(env.MASSIMO_PERSONE ?? 100) || 0, now - 86_400_000, MAX_NEW_PER_DAY)
    .run()
  return meta.changes || (await known(box, env)) ? reply({ ok: true }) : reply({ errore: 'Per ora non ci sono posti liberi. Riprova domani.' }, 403)
}

let ready
const prepare = (db) =>
  (ready ??= db
    .batch([
      db.prepare('CREATE TABLE IF NOT EXISTS pagamenti (id TEXT PRIMARY KEY, casella TEXT NOT NULL, testo TEXT NOT NULL, ricevuto INTEGER NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS caselle (id TEXT PRIMARY KEY, creata INTEGER NOT NULL, vista INTEGER NOT NULL)'),
      db.prepare('CREATE INDEX IF NOT EXISTS per_casella ON pagamenti (casella, ricevuto)'),
    ])
    .catch((e) => {
      ready = undefined
      throw e
    }))

async function body(request) {
  const text = await request.text()
  if (text.length > 60_000) return null
  try {
    const data = JSON.parse(text)
    if (!data || typeof data !== 'object') return null
    // La tastiera del telefono può scrivere "Testo" o "Codice ": i nomi dei campi valgono lo stesso.
    return Object.fromEntries(Object.entries(data).map(([key, value]) => [key.trim().toLowerCase(), value]))
  } catch {
    return null
  }
}

async function handle(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (!['GET', 'POST', 'DELETE'].includes(request.method)) return reply({ errore: 'Metodo non previsto.' }, 405)
  const data = request.method === 'GET' ? {} : await body(request)
  if (!data) return reply({ errore: 'Dati non leggibili: serve un corpo JSON.' }, 400)

  const code = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? data.codice
  const denied = () => reply({ errore: 'Il servizio è attivo, ma il codice manca o non è giusto.' }, 401)
  const mine = clean(code)
  if (!isCode(mine)) return denied()
  const box = await hash(mine)
  await prepare(env.DB)
  if (request.method === 'POST' && data.registra === true) return register(box, env)
  if (!(await known(box, env))) return denied()

  if (request.method === 'POST') {
    const text = typeof data.testo === 'string' ? data.testo.trim() : ''
    if (!text || text.length > 500) return reply({ errore: 'Il campo "testo" è vuoto o troppo lungo.' }, 400)
    const { n } = await env.DB.prepare('SELECT count(*) AS n FROM pagamenti WHERE casella = ?').bind(box).first()
    if (n >= MAX_WAITING) return reply({ errore: "Troppi pagamenti in attesa: apri l'app." }, 429)
    await env.DB.prepare('INSERT INTO pagamenti (id, casella, testo, ricevuto) VALUES (?, ?, ?, ?)')
      .bind(crypto.randomUUID(), box, text, Date.now())
      .run()
    return reply({ ok: true })
  }
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, testo, ricevuto FROM pagamenti WHERE casella = ? ORDER BY ricevuto, id').bind(box).all()
    // Al massimo una scrittura al giorno, per sapere quali caselle sono ancora usate.
    await env.DB.prepare('UPDATE caselle SET vista = ?1 WHERE id = ?2 AND vista < ?1 - 86400000').bind(Date.now(), box).run()
    return reply({ pagamenti: results })
  }
  const ids = Array.isArray(data.ids) ? data.ids.filter((id) => typeof id === 'string').slice(0, MAX_WAITING) : []
  const remove = env.DB.prepare('DELETE FROM pagamenti WHERE id = ? AND casella = ?')
  if (ids.length) await env.DB.batch(ids.map((id) => remove.bind(id, box)))
  return reply({ ok: true })
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env)
    } catch (e) {
      console.error(e)
      return reply({ errore: 'Il servizio ha avuto un problema. Riprova.' }, 500)
    }
  },
  /** Ogni notte cancella i pagamenti che nessuno ha ritirato e le caselle ferme da un anno. */
  async scheduled(_event, env) {
    await prepare(env.DB)
    await env.DB.prepare('DELETE FROM pagamenti WHERE ricevuto < ?').bind(Date.now() - DAYS * 86_400_000).run()
    await env.DB.prepare('DELETE FROM caselle WHERE vista < ?').bind(Date.now() - UNUSED_DAYS * 86_400_000).run()
  },
}
