import { useEffect, useRef, type ReactNode } from 'react'

export function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        // La scelta di un file annullata manda lo stesso evento: non deve chiudere la finestra.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        onClose()
      }}
      className={`m-auto max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] rounded-3xl bg-white text-ink shadow-2xl backdrop:bg-ink/50 ${wide ? 'max-w-[980px] p-3.5' : 'max-w-[500px] p-6'}`}
    >
      {!wide && <h2 className="mb-4 text-2xl">{title}</h2>}
      {children}
    </dialog>
  )
}

export const Required = () => <b className="text-red-600" aria-hidden="true">* </b>
