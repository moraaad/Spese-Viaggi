import { useSyncExternalStore } from 'react'
import { toast } from '../components/Toast.tsx'
import { db } from './db.ts'
import { importRows, sortIncoming, type Incoming, type Row } from './payments.ts'

/** Il servizio pubblicato insieme all'app. Chi copia il progetto può metterci il suo. */
export const SERVICE = 'https://spese-viaggi.viaggi-app.workers.dev/'

/** Il servizio che riceve i pagamenti dal telefono (cartella servizio/). Resta su questo dispositivo, fuori dal backup. */
export interface Link {
  url: string
  code: string
}
interface State {
  link: Link | null
  busy: boolean
  error: string
  /** Ora dell'ultimo controllo riuscito */
  checked: number | null
  /** Pagamenti fuori dalle date dei viaggi: restano nel servizio e riprovano a ogni controllo */
  outside: Row[]
  unread: Incoming[]
}

const KEY = 'spese-viaggio:servizio'
function saved(): Link | null {
  try {
    const link = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Link | null
    return link?.url && link.code ? link : null
  } catch {
    return null
  }
}
const empty = { busy: false, error: '', checked: null, outside: [], unread: [] }
let state: State = { link: typeof localStorage === 'undefined' ? null : saved(), ...empty }
const listeners = new Set<() => void>()
const set = (next: Partial<State>) => {
  state = { ...state, ...next }
  listeners.forEach((f) => f())
}
const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const useCloud = () => useSyncExternalStore(subscribe, () => state)

/** Solo https, tranne che per le prove sul PC. */
export function cleanUrl(text: string): string | undefined {
  const s = text.trim()
  try {
    const url = new URL(/^[a-z]+:/i.test(s) && !/^[\w.-]+:\d/.test(s) ? s : 'https://' + s)
    const local = url.hostname === 'localhost'
    if (!(url.protocol === 'https:' || (local && url.protocol === 'http:')) || !(local || url.hostname.includes('.'))) return undefined
    return url.origin + '/'
  } catch {
    return undefined
  }
}

/** 20 caratteri casuali, senza quelli che si confondono (0 O, 1 I L). */
export function newCode() {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let code = ''
  while (code.length < 20) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && code.length < 20) code += letters[b % 31]
  return code.match(/.{5}/g)!.join('-')
}

async function call(link: Link, method: 'GET' | 'POST' | 'DELETE', data?: unknown): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(link.url, {
      method, headers: { authorization: `Bearer ${link.code}` }, body: data === undefined ? undefined : JSON.stringify(data), cache: 'no-store', signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new Error("Non raggiungo il servizio: controlla la connessione e l'indirizzo.")
  }
  if (response.status === 401) throw new Error('Il codice personale non è quello del servizio.')
  if (response.status === 403) throw new Error('Per ora non ci sono posti liberi. Riprova domani.')
  if (!response.ok) throw new Error('Il servizio non risponde come previsto. Riprova più tardi.')
  return response.json().catch(() => {
    throw new Error("A questo indirizzo non c'è il servizio dei pagamenti.")
  })
}
async function waiting(link: Link): Promise<Incoming[]> {
  const list = ((await call(link, 'GET')) as { pagamenti?: unknown })?.pagamenti
  if (!Array.isArray(list)) throw new Error("A questo indirizzo non c'è il servizio dei pagamenti.")
  return list.filter((p): p is Incoming => typeof p?.id === 'string' && typeof p.testo === 'string')
}

async function collect(link: Link) {
  const incoming = await waiting(link)
  const known = new Set((await db.payments.toCollection().primaryKeys()) as string[])
  const sorted = sortIncoming(incoming, await db.trips.toArray(), known)
  const count = await importRows(sorted.fresh.map(({ row, trip }) => ({ row, tripId: trip.id })))
  if (count) toast(count === 1 ? '1 pagamento da confermare.' : `${count} pagamenti da confermare.`)
  set({ outside: sorted.outside, unread: sorted.unread, checked: Date.now() })
  // Si cancella dal servizio solo quello che è già salvato qui. Se fallisce, al prossimo giro risulta già noto.
  const done = [...sorted.known, ...sorted.fresh.map(({ row }) => row.key)]
  if (done.length) await call(link, 'DELETE', { ids: done })
}

let running: Promise<void> | undefined
/** Prende i pagamenti in attesa. Più richieste insieme diventano una sola. */
export function sync(): Promise<void> {
  const { link } = state
  if (!link) return Promise.resolve()
  running ??= (async () => {
    set({ busy: true })
    try {
      await collect(link)
      set({ error: '' })
    } catch (e) {
      console.warn(e)
      // Senza rete non è un errore: i pagamenti restano nel servizio.
      set({ error: navigator.onLine ? (e instanceof Error && e.name === 'Error' ? e.message : 'Controllo non riuscito. Riprova.') : '' })
    } finally {
      set({ busy: false })
      running = undefined
    }
  })()
  return running
}

/** Crea un codice nuovo, lo registra nel servizio e collega l'app. */
export async function activate() {
  const link = { url: SERVICE, code: newCode() }
  await call(link, 'POST', { registra: true })
  await connect(link)
}

/** Controlla il collegamento e lo salva solo se funziona. */
export async function connect(link: Link) {
  await waiting(link)
  localStorage.setItem(KEY, JSON.stringify(link))
  set({ link, ...empty })
  await sync()
}
export function disconnect() {
  localStorage.removeItem(KEY)
  set({ link: null, ...empty })
}
/** Toglie dal servizio pagamenti che non interessano. */
export async function discard(ids: string[]) {
  if (!state.link) return
  await call(state.link, 'DELETE', { ids })
  set({ outside: state.outside.filter((r) => !ids.includes(r.key)), unread: state.unread.filter((r) => !ids.includes(r.id)) })
}

/** All'apertura, al ritorno nell'app, quando torna la rete e quando cambiano i viaggi. */
export function startSync() {
  const check = () => {
    if (document.visibilityState === 'visible') void sync()
  }
  check()
  document.addEventListener('visibilitychange', check)
  addEventListener('online', check)
  return () => {
    document.removeEventListener('visibilitychange', check)
    removeEventListener('online', check)
  }
}
