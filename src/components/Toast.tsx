import { useEffect, useState } from 'react'

let show: (text: string) => void = () => {}
export const toast = (text: string) => show(text)
export const toastError = (e: unknown, fallback: string) => {
  console.error(e)
  if (e instanceof Error && e.name === 'QuotaExceededError') toast('Lo spazio sul dispositivo è pieno: elimina qualche foto.')
  else toast(e instanceof Error && e.name === 'Error' ? e.message : fallback)
}

export function Toast() {
  const [message, setMessage] = useState<{ text: string } | null>(null)
  useEffect(() => {
    show = (text) => setMessage({ text })
  }, [])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), 5000)
    return () => clearTimeout(timer)
  }, [message])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 top-4 z-50 flex justify-center">
      {message && <p className="rounded-3xl bg-ink px-5 py-2.5 text-white">{message.text}</p>}
    </div>
  )
}
