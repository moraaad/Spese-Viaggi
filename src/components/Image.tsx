import type { Trip } from '../lib/types.ts'

// Le immagini salvate non cambiano mai: un indirizzo per chiave basta per tutta la sessione.
const urls = new Map<string, string>()
export function blobUrl(key: string, blob: Blob) {
  let url = urls.get(key)
  if (!url) urls.set(key, (url = URL.createObjectURL(blob)))
  return url
}

export const artUrl = (art: string) => `${import.meta.env.BASE_URL}img/${art}.jpg`
export const Cover = ({ trip }: { trip: Trip }) => (
  <img alt="" className="size-full object-cover" src={trip.cover && trip.coverKey ? blobUrl(trip.coverKey, trip.cover) : artUrl(trip.art)} />
)
