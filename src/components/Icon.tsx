import type { Category } from '../lib/types.ts'

const PATHS = {
  trasporti: 'M7 4h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM4 11h16M8 20v-3M16 20v-3',
  cibo: 'M6 3v6a2.5 2.5 0 0 0 5 0V3M8.5 11.5V21M17 21V3c-2.5 1.5-3.5 5-3.5 9H17',
  attrazioni: 'M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16',
  souvenir: 'M5 8h14l1 12H4zM9 8a3 3 0 0 1 6 0',
  altro: 'M5 12h.01M12 12h.01M19 12h.01',
  volo: 'M3 13l18-9-7 17-3-7z',
  hotel: 'M4 20V6M4 16h16v4M20 16v-3a3 3 0 0 0-3-3h-7v6',
  foto: 'M4 8h4l2-3h4l2 3h4v11H4zM12 9.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7',
  modifica: 'M4 20l1-4L16 5l3 3L8 19z',
} satisfies Record<Category | 'foto' | 'modifica', string>

export const Icon = ({ name, className = 'size-5' }: { name: keyof typeof PATHS; className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 fill-none stroke-current stroke-[1.8] ${className}`} strokeLinecap="round" strokeLinejoin="round">
    <path d={PATHS[name]} />
  </svg>
)
