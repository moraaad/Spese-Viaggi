import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db, sendMessage, undoLast } from '../lib/db.ts'
import type { Item } from '../lib/types.ts'
import { PhotoButton } from './PhotoButton.tsx'
import { toastError } from './Toast.tsx'

const EXAMPLES = ['kebab 10 euro', 'hotel 115 euro, prenotato', 'colazione 6 e tè 5']
const CHIP = 'btn max-w-full border border-[#cfc8ee] bg-white wrap-anywhere'

export function Chat({ tripId, items }: { tripId: string; items: Item[] }) {
  const messages = useLiveQuery(() => db.messages.where({ tripId }).sortBy('createdAt'), [tripId])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    log.current?.scrollTo(0, log.current.scrollHeight)
  }, [messages, open])
  useEffect(() => {
    const area = input.current!
    area.style.height = 'auto'
    area.style.height = Math.min(140, area.scrollHeight + 3) + 'px'
  }, [text])

  async function send() {
    if (!text.trim() || busy) return
    setBusy(true)
    try {
      await sendMessage(tripId, text)
      setText('')
    } catch (e) {
      toastError(e, 'Salvataggio non riuscito: non ho cambiato nulla. Riprova.')
    }
    setBusy(false)
    input.current?.focus()
  }

  const last = messages?.at(-1)
  const added = (last?.added ?? []).map((id) => items.find((i) => i.id === id)).filter((i) => !!i).slice(0, 5)
  return (
    <aside aria-label="Chat delle spese" className="z-10 flex min-h-0 flex-col rounded-t-[20px] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_#2d236522] min-[860px]:rounded-none min-[860px]:border-l min-[860px]:border-line min-[860px]:shadow-none">
      <header className="flex items-center justify-between px-4.5 py-1.5 min-[860px]:min-h-16">
        <h2 className="text-[19px]">Scrivi una spesa</h2>
        <button className="btn min-[860px]:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Chiudi chat' : 'Apri chat'}</button>
      </header>
      <div
        ref={log} aria-live="polite"
        className={`flex flex-col gap-2.5 overflow-auto px-4.5 pt-1 pb-3 *:shrink-0 min-[860px]:max-h-none min-[860px]:grow ${open ? 'max-h-[56dvh]' : 'max-h-[min(20dvh,150px)]'}`}
      >
        <Bubble>Scrivimi cosa hai speso e quanto. Puoi anche correggere, togliere una voce, segnarla come pagata o chiedermi un totale.</Bubble>
        {messages?.length === 0 && !items.length && (
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((e) => <button key={e} className={CHIP} onClick={() => { setText(e); input.current?.focus() }}>{e}</button>)}
          </div>
        )}
        {messages?.map((m) => <Bubble key={m.id} me={m.role === 'me'}>{m.text}</Bubble>)}
        {(added.length > 0 || !!last?.undo?.length) && (
          <div className="flex flex-wrap gap-2">
            {added.map((i) => (
              <PhotoButton key={i.id} tripId={tripId} itemId={i.id} className={CHIP} label={added.length > 1 ? `Foto: ${i.name}` : 'Aggiungi foto'} />
            ))}
            {!!last?.undo?.length && (
              <button className={CHIP} onClick={() => undoLast(tripId).catch((e) => toastError(e, 'Annullamento non riuscito. Riprova.'))}>Annulla modifica</button>
            )}
          </div>
        )}
      </div>
      <form className="flex items-end gap-2 px-3.5 pt-3 pb-3.5" onSubmit={(e) => { e.preventDefault(); void send() }}>
        <textarea
          ref={input} rows={1} maxLength={1500} aria-label="Messaggio" placeholder="es. kebab 10 euro" value={text}
          className="min-h-12.5 min-w-0 grow resize-none rounded-[25px] border-[1.5px] border-[#b9b1e0] bg-white px-4 py-3 leading-snug"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
            e.preventDefault()
            void send()
          }}
        />
        <button className="btn-main min-h-12.5" disabled={busy}>Invia</button>
      </form>
    </aside>
  )
}

const Bubble = ({ me, children }: { me?: boolean; children: string }) => (
  <p className={`max-w-[90%] rounded-[18px] px-3.5 py-2.5 whitespace-pre-line wrap-anywhere ${me ? 'self-end rounded-br-[5px] bg-main text-white' : 'self-start rounded-bl-[5px] bg-lav'}`}>
    {children}
  </p>
)
