import { useEffect, useState } from 'react'
import { cleanUrl, connect, disconnect, discard, newCode, sync, useCloud } from '../lib/cloud.ts'
import { cost, whenPaid } from '../lib/payments.ts'
import { Modal, Required } from './Modal.tsx'
import { toast, toastError } from './Toast.tsx'

const copy = (text: string) =>
  navigator.clipboard.writeText(text).then(() => toast('Copiato.'), () => toast('Copia non riuscita: tieni premuto sul testo per copiarlo.'))

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { link } = useCloud()
  return (
    <Modal title="Pagamenti automatici" onClose={onClose}>
      {link ? <Connected onClose={onClose} /> : <Setup onClose={onClose} />}
    </Modal>
  )
}

const DRAFT = 'spese-viaggio:bozza-'
function Setup({ onClose }: { onClose: () => void }) {
  // Quello che scrivi resta anche se chiudi l'app per andare a pubblicare il servizio sul PC.
  const [url, setUrl] = useState(() => localStorage.getItem(DRAFT + 'indirizzo') ?? '')
  const [code, setCode] = useState(() => localStorage.getItem(DRAFT + 'codice') ?? '')
  useEffect(() => {
    localStorage.setItem(DRAFT + 'indirizzo', url)
    localStorage.setItem(DRAFT + 'codice', code)
  }, [url, code])
  const [warning, setWarning] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    const address = cleanUrl(url)
    if (!address) return setWarning("Scrivi l'indirizzo del servizio, per esempio spese-viaggi.nome.workers.dev")
    if (code.replace(/[^a-z0-9]/gi, '').length < 20) return setWarning('Il codice deve avere almeno 20 lettere o numeri.')
    setBusy(true)
    setWarning('')
    try {
      await connect({ url: address, code: code.trim() })
      toast('Collegato.')
    } catch (e) {
      setWarning(e instanceof Error ? e.message : 'Collegamento non riuscito. Riprova.')
      setBusy(false)
    }
  }
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <p>Paghi con il telefono e trovi la spesa nel viaggio in corso, da confermare. Negozio, importo e data passano dal tuo servizio online, che li cancella quando l'app li ha salvati.</p>
      <div className="grid gap-1">
        <label className="font-bold" htmlFor="codice"><Required />Codice personale</label>
        <input id="codice" className="field" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={100} value={code} onChange={(e) => setCode(e.target.value)} />
        <div className="mt-1 flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => setCode(newCode())}>Crea codice</button>
          {code && <button type="button" className="btn" onClick={() => copy(code)}>Copia codice</button>}
        </div>
        <p className="text-[15px] text-soft">È lo stesso codice da dare al servizio e all'automazione. Vale come una password: non condividerlo.</p>
      </div>
      <label className="grid gap-1 font-bold">
        <span><Required />Indirizzo del servizio</span>
        <input className="field" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={200} placeholder="spese-viaggi.nome.workers.dev" value={url} onChange={(e) => setUrl(e.target.value)} />
      </label>
      <p role="alert" className="text-err empty:hidden">{warning}</p>
      <div className="flex justify-end gap-2.5">
        <button type="button" className="btn" onClick={onClose}>Chiudi</button>
        <button className="btn-main" disabled={busy}>Collega</button>
      </div>
    </form>
  )
}

function Connected({ onClose }: { onClose: () => void }) {
  const { link, busy, error, checked, outside, unread } = useCloud()
  const [sure, setSure] = useState(false)
  const remove = (id: string) => void discard([id]).catch((e) => toastError(e, 'Non eliminato. Riprova.'))
  const rows = outside.map((r) => ({ id: r.key, title: r.merchant, detail: `${whenPaid(r.at)}, ${cost(r)}` }))
  return (
    <div className="grid gap-4">
      <p role="status">
        {error ? <span className="text-err">{error}</span> : busy ? 'Controllo…' : checked ? `Collegato. Ultimo controllo alle ${new Date(checked).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.` : 'Collegato.'}
      </p>
      <button className="btn justify-self-start" disabled={busy} onClick={() => void sync()}>Controlla ora</button>
      {rows.length > 0 && (
        <section>
          <h3 className="text-lg">Fuori dalle date dei viaggi</h3>
          <p className="text-[15px] text-soft">Se cambi le date o crei il viaggio giusto, entrano da soli. Dopo 30 giorni si cancellano.</p>
          <List rows={rows} onRemove={remove} />
        </section>
      )}
      {unread.length > 0 && (
        <section>
          <h3 className="text-lg">Arrivati ma non leggibili</h3>
          <p className="text-[15px] text-soft">Una riga con solo la data è la prova fatta con ▶: vuol dire che il collegamento funziona.</p>
          <List rows={unread.map((r) => ({ id: r.id, title: r.testo, detail: '' }))} onRemove={remove} />
        </section>
      )}
      <Guide url={link!.url} code={link!.code} />
      <div className="flex flex-wrap justify-end gap-2.5">
        <button className="btn-del mr-auto" onClick={() => (sure ? disconnect() : setSure(true))}>{sure ? 'Conferma: scollega' : 'Scollega'}</button>
        <button className="btn-main" onClick={onClose}>Chiudi</button>
      </div>
    </div>
  )
}

const List = ({ rows, onRemove }: { rows: { id: string; title: string; detail: string }[]; onRemove: (id: string) => void }) => (
  <ul className="max-h-[30dvh] divide-y divide-line overflow-auto">
    {rows.map((r) => (
      <li key={r.id} className="flex items-center gap-2.5 py-1.5">
        <span className="min-w-0 grow wrap-anywhere"><b>{r.title}</b>{r.detail && <small className="block text-soft">{r.detail}</small>}</span>
        <button className="btn-del px-3" aria-label={`Elimina ${r.title}`} onClick={() => onRemove(r.id)}>Elimina</button>
      </li>
    ))}
  </ul>
)

const Guide = ({ url, code }: { url: string; code: string }) => (
  <details className="rounded-2xl bg-lav p-3.5">
    <summary className="cursor-pointer font-bold text-main">Come preparare l'iPhone</summary>
    <ol className="mt-2.5 list-decimal space-y-2 pl-5">
      <li>In <b>Comandi Rapidi</b> crea un'automazione, cerca <b>Wallet</b> e aggiungi l'evento che scatta quando avvicini una carta. Scegli la tua carta.</li>
      <li>Aggiungi il blocco <b>Testo</b> con <b>Data attuale</b>;<b>Esercente</b>;<b>Importo</b>, separati da punto e virgola. Esercente e Importo si scelgono toccando la variabile Transazione.</li>
      <li>Aggiungi <b>Ottieni contenuti dell'URL</b> e metti questo indirizzo: <button type="button" className="font-bold text-main underline" onClick={() => copy(url)}>copia indirizzo</button></li>
      <li>Apri le opzioni del blocco: metodo <b>POST</b>, corpo della richiesta <b>JSON</b>.</li>
      <li>Aggiungi il campo di testo <b>codice</b>, con il tuo codice: <button type="button" className="font-bold text-main underline" onClick={() => copy(code)}>copia codice</button></li>
      <li>Aggiungi il campo di testo <b>testo</b> e come valore scegli la variabile <b>Testo</b> con l'icona gialla. Non scriverla a mano.</li>
      <li>Premi <b>▶</b>, torna qui e tocca <b>Controlla ora</b>: deve arrivare una riga con la data.</li>
    </ol>
    <p className="mt-2.5">Collega un solo dispositivo: il primo che controlla ritira i pagamenti. Carta fisica e contanti si scrivono in chat.</p>
  </details>
)
