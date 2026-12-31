export const CATEGORIES = {
  trasporti: 'Trasporti',
  cibo: 'Cibo',
  attrazioni: 'Attrazioni',
  souvenir: 'Souvenir',
  altro: 'Altro',
  volo: 'Volo',
  hotel: 'Hotel',
} as const

export type Category = keyof typeof CATEGORIES
export const ALL_CATEGORIES = Object.keys(CATEGORIES) as Category[]
/** Categorie mostrate come blocchi. Volo e hotel compaiono solo nel riepilogo. */
export const MAIN_CATEGORIES: Category[] = ['trasporti', 'cibo', 'attrazioni', 'souvenir', 'altro']
export const APART_CATEGORIES: Category[] = ['volo', 'hotel']

export const ARTS = { monti: 'Monti', mare: 'Mare', citta: 'Città', colline: 'Colline' } as const
export type Art = keyof typeof ARTS

export interface Trip {
  id: string
  name: string
  /** AAAA-MM-GG oppure stringa vuota */
  from: string
  to: string
  art: Art
  /** Copertina personale. coverKey cambia a ogni nuova immagine. */
  cover?: Blob
  coverKey?: string
  createdAt: number
}

interface Entry {
  id: string
  tripId: string
  name: string
  /** Centesimi interi, null se l'importo non è ancora noto */
  amount: number | null
  createdAt: number
}
export interface Expense extends Entry {
  kind: 'spesa'
  category: Category
  /** Già pagata o prenotata: mostrata barrata */
  paid: boolean
  /** Presente se la spesa arriva dall'automazione di iPhone */
  wallet?: Wallet
}
export interface Wallet {
  /** Nome del negozio come arriva da Wallet: resta uguale anche se rinomini la voce */
  merchant: string
  /** Ora locale del pagamento, AAAA-MM-GGTHH:MM */
  at: string
  /** Da confermare: conta già nel totale */
  draft: boolean
  /** Importo originale se non era in euro */
  foreign?: string
  /** Nome della voce che potrebbe essere la stessa spesa */
  twin?: string
}
/** Pagamento già importato. Se la sua voce non c'è più, vuol dire che è stato escluso. */
export interface Payment {
  /** Identificativo dato dal servizio */
  key: string
  tripId: string
  itemId: string
  merchant: string
  at: string
  amount: number | null
  foreign?: string
  category: Category
}
/** Un debito non entra nei totali: è la quota da rendere a qualcuno. */
export interface Debt extends Entry {
  kind: 'debito'
  amount: number
  direction: 'devo' | 'mi_deve'
}
export type Item = Expense | Debt

export interface Photo {
  id: string
  tripId: string
  itemId: string | null
  blob: Blob
  createdAt: number
}

/** Scrittura su una voce o sul nome del viaggio. item null = elimina. */
export type Change = { type: 'item'; id: string; item: Item | null } | { type: 'rename'; name: string }

export interface Message {
  id: string
  tripId: string
  role: 'me' | 'app'
  text: string
  createdAt: number
  /** Modifiche che riportano allo stato precedente */
  undo?: Change[]
  /** Spese aggiunte dal messaggio, per proporre le foto */
  added?: string[]
  /** Spesa di cui l'app ha chiesto l'importo */
  pending?: string
}

export const isExpense = (i: Item): i is Expense => i.kind === 'spesa'
export const isDebt = (i: Item): i is Debt => i.kind === 'debito'
