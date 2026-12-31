import { useState } from 'react'
import { activate, cleanUrl, connect, disconnect, discard, SERVICE, sync, useCloud } from '../lib/cloud.ts'
import { cost, whenPaid } from '../lib/payments.ts'
import { Modal, Required } from './Modal.tsx'
import { toast, toastError } from './Toast.tsx'

const copy = (text: string) =>
  navigator.clipboard.writeText(text).then(() => toast('Copiato.'), () => toast('Copia non riuscita: tieni premuto sul testo per copiarlo.'))

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { link } = useCloud()
  // Appena attivato, la guida è già aperta: è il passo successivo.
  const [before] = useState(!!link)
  return (
    <Modal title="Pagamenti automatici" onClose={onClose}>
      {link ? <Connected guide={!before} onClose={onClose} /> : <Setup onClose={onClose} />}
    </Modal>
  )
}

function Setup({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState(SERVICE)
  const [code, setCode] = useState('')
  const [warning, setWarning] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setWarning('')
    try {
      await work()
      toast('Attivato. Ora prepara l\'iPhone.')
    } catch (e) {
      setWarning(e instanceof Error ? e.message : 'Attivazione non riuscita. Riprova.')
      setBusy(false)
    }
  }
  function reuse() {
    const address = cleanUrl(url)
    if (!address) return setWarning("L'indirizzo del servizio non è valido.")
    if (code.replace(/[^a-z0-9]/gi, '').length < 20) return setWarning('Il codice deve avere almeno 20 lettere o numeri.')
    void run(() => connect({ url: address, code: code.trim() }))
  }
  return (
    <div className="grid gap-4">
      <p>Paghi con l'iPhone e trovi la spesa nel viaggio in corso, da confermare.</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Tocca <b>Attiva</b>.</li>
        <li>Segui i passi per preparare l'iPhone, una volta sola.</li>
      </ol>
      <p className="text-[15px] text-soft">
        Negozio, importo e data passano dal servizio online di chi pubblica questa app, che tecnicamente può leggerli. Si cancellano appena l'app li salva, o dopo 30 giorni. I viaggi restano solo su questo dispositivo.
      </p>
      <p role="alert" className="text-err empty:hidden">{warning}</p>
      <details className="rounded-2xl bg-lav p-3.5">
        <summary className="cursor-pointer font-bold text-main">Ho già un codice</summary>
        <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); reuse() }}>
          <label className="grid gap-1 font-bold">
            <span><Required />Codice personale</span>
            <input className="field" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={100} value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <label className="grid gap-1 font-bold">
            <span><Required />Indirizzo del servizio</span>
            <input className="field" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={200} value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <button className="btn justify-self-start bg-white" disabled={busy}>Collega</button>
        </form>
      </details>
      <div className="flex justify-end gap-2.5">
        <button className="btn" onClick={onClose}>Chiudi</button>
        <button className="btn-main" disabled={busy} onClick={() => void run(activate)}>Attiva</button>
      </div>
    </div>
  )
}

function Connected({ guide, onClose }: { guide: boolean; onClose: () => void }) {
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
      {sure && <p className="text-[15px] text-soft">Copia prima il codice se vuoi ricollegarti. Elimina anche l'automazione in Comandi Rapidi, altrimenti il telefono continua a inviare i pagamenti.</p>}
      <Guide url={link!.url} code={link!.code} open={guide} />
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

const Guide = ({ url, code, open }: { url: string; code: string; open: boolean }) => (
  <details className="rounded-2xl bg-lav p-3.5" open={open}>
    <summary className="cursor-pointer font-bold text-main">Come preparare l'iPhone</summary>
    <ol className="mt-2.5 list-decimal space-y-2 pl-5">
      <li>In <b>Comandi Rapidi</b> crea un'automazione, cerca <b>Wallet</b> e aggiungi l'evento che scatta quando avvicini una carta. Scegli la tua carta.</li>
      <li>Aggiungi il blocco <b>Testo</b> con <b>Data attuale</b>;<b>Esercente</b>;<b>Importo</b>, separati da punto e virgola. Esercente e Importo si scelgono toccando la variabile Transazione.</li>
      <li>Cerca <b>URL</b>, aggiungi il blocco che si chiama solo <b>URL</b> e incolla l'indirizzo: <span className="break-all">{url}</span> <button type="button" className="font-bold text-main underline" onClick={() => copy(url)}>copia indirizzo</button></li>
      <li>Sotto, aggiungi <b>Ottieni contenuti dell'URL</b>. Accanto al nome deve comparire <b>URL</b>, non Testo.</li>
      <li>Apri le opzioni del blocco: metodo <b>POST</b>, corpo della richiesta <b>JSON</b>. Lascia vuote le <b>Intestazioni</b>.</li>
      <li>Sotto JSON aggiungi un campo di tipo Testo, chiamalo <b>codice</b> e come valore incolla il tuo codice personale. Lo copi da qui: <button type="button" className="font-bold text-main underline" onClick={() => copy(code)}>copia codice</button></li>
      <li>Aggiungi un altro campo di tipo Testo, chiamalo <b>testo</b> e come valore scegli la variabile <b>Testo</b> con l'icona gialla. Non scriverla a mano e non rinominarla.</li>
      <li>Premi <b>▶</b> e, se richiesto, scegli <b>Consenti sempre</b>. Poi torna qui e tocca <b>Controlla ora</b>: deve arrivare una riga con la data.</li>
    </ol>
    <p className="mt-2.5">Il codice vale come una password: non condividerlo. Usalo su un solo dispositivo, dall'icona nella Home: il primo che controlla ritira i pagamenti. Carta fisica e contanti si scrivono in chat.</p>
  </details>
)
