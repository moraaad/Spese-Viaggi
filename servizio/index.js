// Riceve i pagamenti dal telefono e li tiene finché l'app non li ha salvati.
//   POST   { codice, testo }   dal telefono, testo = "data;negozio;importo"
//   GET    pagamenti in attesa, per l'app
//   DELETE { ids }             pagamenti già salvati nell'app
// GET e DELETE vogliono il codice nell'intestazione Authorization: Bearer <codice>.

const DAYS = 30
const MAX_WAITING = 500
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
/** Ogni codice in CODICI (separati da virgola) ha la sua casella. Nel database finisce solo l'impronta. */
async function mailbox(code, env) {
  const mine = clean(code)
  if (mine.length < 20) return null
  const allowed = await Promise.all(String(env.CODICI ?? '').split(',').map(clean).filter((c) => c.length >= 20).map(hash))
  const box = await hash(mine)
  return allowed.includes(box) ? box : null
}

let ready
const prepare = (db) =>
  (ready ??= db
    .batch([
      db.prepare('CREATE TABLE IF NOT EXISTS pagamenti (id TEXT PRIMARY KEY, casella TEXT NOT NULL, testo TEXT NOT NULL, ricevuto INTEGER NOT NULL)'),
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
    return data && typeof data === 'object' ? data : null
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
  const box = await mailbox(code, env)
  if (!box) return reply({ errore: 'Il servizio è attivo, ma il codice manca o non è giusto.' }, 401)
  await prepare(env.DB)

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
  /** Ogni notte cancella quello che nessuno ha ritirato. */
  async scheduled(_event, env) {
    await prepare(env.DB)
    await env.DB.prepare('DELETE FROM pagamenti WHERE ricevuto < ?').bind(Date.now() - DAYS * 86_400_000).run()
  },
}
