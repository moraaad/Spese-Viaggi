import { capitalize, euro, parseAmount } from './format.ts'
import { ALL_CATEGORIES, CATEGORIES, isDebt, isExpense, type Category, type Debt, type Item } from './types.ts'

/** Quello che l'utente vuole fare, ricavato dal messaggio con sole regole. */
export type Action =
  | { do: 'add'; category: Category; name: string; amount: number | null; paid: boolean }
  | { do: 'edit'; item: Item; amount?: number; category?: Category; paid?: boolean }
  | { do: 'remove'; item: Item }
  | { do: 'debt'; person: string; amount: number; direction: Debt['direction']; replace: boolean }
  | { do: 'rename'; name: string }
  | { do: 'undo' }
  | { do: 'total'; category?: Category }
  | { do: 'debts' }
  | { do: 'say'; text: string; pending?: string }

const NUM = String.raw`(?:€\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d°ª:])\s*(?:€|euro(?!\p{L})|eur(?!\p{L}))?`
const re = (source: string, flags = 'iu') => new RegExp(source, flags)
/** Parole intere, anche con lettere accentate (\b non le riconosce). */
const words = (list: string) => re(String.raw`(?<!\p{L})(?:${list})(?!\p{L})`)

const KEYWORDS: Partial<Record<Category, RegExp>> = {
  volo: words('vol[oi]|aere[oi]|ryanair|easyjet|wizz ?air|ita airways|bagagli[oa]?'),
  hotel: words("hotel|albergh?[oi]|ostell[oi]|airbnb|b&b|booking|alloggi[o]?|appartament[oi]|pernottament[oi]|campeggio|tassa di soggiorno"),
  trasporti: words(
    'trasport[oi]|shuttle|navett[ae]|metro|metropolitana|bus|autobus|pullman|flixbus|tram|taxi|uber|tren[oi]|benzina|gasolio|diesel|carburante|parcheggi[o]?|pedaggi[o]?|autostrada|casello|vignetta|traghett[oi]|noleggio|monopattin[oi]|funivia|abbonament[oi]',
  ),
  cibo: words(
    'cibo|kebab|pizz[ae]|pizzeria|pranz[oi]|cen[ae]|colazion[ei]|merend[ae]|spuntin[oi]|aperitiv[oi]|birr[ae]|vin[oi]|caffè|caffe|cappuccin[oi]|brioche|cornett[oi]|tè|the|cioccolat[ae]|gelat[oi]|panin[oi]|pane|ristorant[ei]|trattoria|osteria|supermercato|acqua|bevand[ae]|bibit[ae]|coca|spritz|cocktail|hamburger|burger|mcdonald\'?s?|sushi|ramen|insalat[ae]|dolc[ei]|tort[ae]|snack|patatine|frutta|bar',
  ),
  attrazioni: words(
    'attrazion[ei]|muse[oi]|visit[ae]|castell[oi]|mostr[ae]|tour|escursion[ei]|parc[oh]i?|zoo|acquario|teatr[oi]|concert[oi]|ingress[oi]|palazz[oi]|belvedere|terme|spa|cinema|giostr[ae]|crocier[ae]|cattedrale|torre',
  ),
  souvenir: words('souvenir|calamit[ae]|magnet[ei]|cartolin[ae]|regal[oi]|portachiavi'),
}
const MEAL = words('colazione|pranzo|cena|merenda|aperitivo|spuntino|spesa')
const PAID = String.raw`(?<!\p{L})(?:già\s+)?(?:pagat|prenotat|saldat)[oaie](?!\p{L})`
const NOT_PAID = String.raw`(?<!\p{L})(?:non\s+(?:ancora\s+)?(?:pagat|prenotat|saldat)[oaie]|da\s+(?:pagare|saldare|prenotare))(?!\p{L})`
const FOREIGN = words(String.raw`dollar[oi]|sterlin[ae]|franch?[oi]|yen|usd|gbp|chf`)
const CATEGORY = ALL_CATEGORIES.join('|')

export const EXAMPLE = 'Prova con nome e importo, per esempio "kebab 10 euro".'

/** La categoria della prima parola riconosciuta: in "pranzo al museo" vince il pranzo. */
export function guessCategory(text: string): Category | undefined {
  let best: Category | undefined
  let at = Infinity
  for (const [category, pattern] of Object.entries(KEYWORDS)) {
    const index = text.search(pattern)
    if (index >= 0 && index < at) {
      at = index
      best = category as Category
    }
  }
  // "spesa" vale supermercato solo se non c'è altro: "spesa taxi 20" è un trasporto.
  return best ?? (words('spesa').test(text) ? 'cibo' : undefined)
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const FILLER = new Set('il lo la i gli le l un uno una di del dello della dei delle voce debito con euro'.split(' '))
const terms = (s: string) => plain(s).split(' ').filter((w) => w && !FILLER.has(w))

/** Le voci a cui l'utente può riferirsi, dalla corrispondenza più precisa. */
export function findItems(query: string, items: Item[]): Item[] {
  const q = terms(query)
  if (!q.length) return []
  const exact = items.filter((i) => terms(i.name).join(' ') === q.join(' '))
  if (exact.length) return exact
  const partial = items.filter((i) => {
    const name = terms(i.name)
    return q.every((w) => name.some((n) => n === w || (w.length > 3 && n.startsWith(w))))
  })
  if (partial.length) return partial
  // "togli kebab 10": il numero indica quale kebab
  const m = query.match(re(String.raw`^(.+?)\s+${NUM}$`))
  return m ? findItems(m[1], items).filter((i) => i.amount === parseAmount(m[2])) : []
}

function withItem(query: string, items: Item[], act: (item: Item) => Action): Action[] {
  const found = findItems(query, items)
  if (found.length === 1) return [act(found[0])]
  if (!found.length) return [{ do: 'say', text: `Non trovo "${query.trim()}" tra le voci di questo viaggio.` }]
  const list = found.map((i) => i.name + (i.amount == null ? '' : ', ' + euro(i.amount))).join('\n')
  return [{ do: 'say', text: `Ho trovato più voci:\n${list}\nTocca quella giusta nell'elenco per modificarla.` }]
}

/** Divide "taxi 20, pane e vino 8" in pezzi che hanno ciascuno un importo. */
function split(text: string) {
  const pieces: { text: string; joint: string }[] = []
  let joint = ''
  let held = ''
  for (const part of text.split(/(\n+|\s*;\s*|\s*,(?!\d)\s*|\s+e\s+(?!mezz)|\s*\+\s*)/iu)) {
    if (/^\s*(?:\n+|;|,|e|\+)\s*$/iu.test(part)) {
      if (held) held += part
      else joint = part
      continue
    }
    if (!part.trim()) continue
    const hasAmount = re(NUM).test(part)
    const previous = pieces.at(-1)
    if (!hasAmount && !held && previous && re(`^(?:è\\s+)?(?:${NOT_PAID}|${PAID})$`).test(part.trim())) previous.text += ' ' + part
    else if (!hasAmount) held += part
    else {
      pieces.push({ text: held + part, joint })
      held = ''
    }
  }
  if (held) {
    const previous = pieces.at(-1)
    if (previous) previous.text += joint + held
    else pieces.push({ text: held, joint: '' })
  }
  return pieces
}

type Added = Extract<Action, { do: 'add' }>

function parseExpense(source: string, items: Item[]): Added | { missing: string; category?: Category } | null {
  let text = source.trim().replace(/[.!]+$/, '')
  const notPaid = re(NOT_PAID).test(text)
  const paid = !notPaid && re(PAID).test(text)
  text = text
    .replace(re(NOT_PAID, 'giu'), ' ')
    .replace(re(String.raw`^(?:ho|abbiamo)\s+`), '')
    .replace(re(PAID, 'giu'), ' ')
    .replace(words('gratis|gratuit[oaie]'), ' 0 € ')
    .trim()
    .replace(re(String.raw`^(?:speso|spesi|preso|presi|comprato|aggiungi|aggiungere|metti|segna)(?!\p{L})\s*`), '')
    .trim()
  // "ho preso un gelato" diventa "gelato", ma "La Scala 25" resta intero.
  if (text !== source.trim()) text = text.replace(re(String.raw`^(?:un|uno|una|il|lo|la|i|gli|le)\s+`), '')

  let category: Category | undefined
  const explicit = text.match(re(String.raw`^(${CATEGORY})\s*:\s*`)) ?? text.match(re(String.raw`\s+in\s+(${CATEGORY})$`))
  if (explicit && explicit[1].toLowerCase() !== 'hotel') {
    category = explicit[1].toLowerCase() as Category
    text = text.replace(explicit[0], '')
  }

  let amount: number | undefined
  let name = text
  const each = String.raw`(?:\s*(?:l['’]un[oa]|ciascun[oa]|cadaun[oa]|cad\.?))`
  const times =
    text.match(re(String.raw`^(\d{1,2})\s+(\D+?)\s+(?:da|x)\s+${NUM}${each}?$`)) ??
    text.match(re(String.raw`^(\d{1,2})\s+(\D+?)\s+(?:a\s+)?${NUM}${each}$`))
  const shared = text.match(re(String.raw`^(.*?)${NUM}\s*(?:diviso|divisi|divisa|/)\s*(?:in|per|tra)?\s*(\d{1,2})$`))
  if (times) {
    amount = Number(times[1]) * parseAmount(times[3])!
    name = `${times[1]} ${times[2]}`
  } else if (shared && Number(shared[3]) > 0) {
    amount = Math.round(parseAmount(shared[2])! / Number(shared[3]))
    name = shared[1]
  } else {
    const all = [...text.matchAll(re(String.raw`(?<![\p{L}\d:.,])${NUM}`, 'giu'))]
    // Con più numeri vale quello con €, poi l'ultimo: "spesa 2 giorni 15" costa 15.
    const pick = all.filter((m) => /€|eur/i.test(m[0])).at(-1) ?? all.at(-1)
    if (pick) {
      amount = parseAmount(pick[1])
      name = text.slice(0, pick.index) + ' ' + text.slice(pick.index + pick[0].length)
    }
  }

  const loose = String.raw`(?:per|di|da|in|al|allo|alla|a|x)`
  name = name
    .replace(words('a testa|ciascuno'), ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;=+–-]+|[\s,.:;=+–-]+$/g, '')
    .replace(re(String.raw`^${loose}\s+(?:(?:il|lo|la|i|gli|le|un|uno|una)\s+|l['’])?`), '')
    .replace(re(String.raw`\s+${loose}$`), '')
    .replace(/[\s,.:;=+–-]+$/, '')
    .trim()
    .slice(0, 90)
  // Una voce già corretta a mano insegna la categoria alle prossime con lo stesso nome.
  const known = items.filter(isExpense).findLast((i) => terms(i.name).join(' ') === terms(name).join(' '))
  category ??= known?.category ?? guessCategory(name)

  if (amount === undefined) {
    if (!name || !category) return null
    return category === 'attrazioni' ? { do: 'add', category, name: capitalize(name), amount: null, paid } : { missing: name, category }
  }
  if (!name) return category ? { do: 'add', category, name: CATEGORIES[category], amount, paid } : null
  return { do: 'add', category: category ?? 'altro', name: capitalize(name), amount, paid }
}

/** items: voci del viaggio aperto. history: voci di tutti i viaggi, per ricordare le categorie. */
export function parseMessage(message: string, items: Item[], history: Item[] = items): Action[] {
  const text = message.trim().replace(/[ \t]+/g, ' ')
  const line = text.replace(/[.!]+$/, '')
  let m: RegExpMatchArray | null

  if (/^(?:annulla|annulla l['’]ultima(?: modifica)?)$/i.test(line)) return [{ do: 'undo' }]

  if (/[$£¥]/.test(text) || (FOREIGN.test(text) && /\d/.test(text)))
    return [{ do: 'say', text: "Per ora uso solo gli euro: scrivimi l'importo in euro." }]

  if (/\?$|^(?:quanto|quanti|totale|tot)(?!\p{L})/iu.test(line) && !/\d/.test(line)) {
    if (words('devo|deve|devono|debit[oi]').test(line)) return [{ do: 'debts' }]
    return [{ do: 'total', category: guessCategory(line.replace(words('spes[ae]|speso'), '')) }]
  }

  if ((m = line.match(/^rinomina(?: il)?(?: viaggio)? in (.+)$/i))) return [{ do: 'rename', name: capitalize(m[1].trim().slice(0, 60)) }]

  if ((m = line.match(/^(?:togli|elimina|cancella|rimuovi)\s+(.+)$/is)))
    return withItem(m[1], items, (item) => ({ do: 'remove', item }))

  // Debiti: "73 ad Ali", "devo 73 ad Ali", "devo ad Ali 73", "Ali mi deve 20"
  const debts = items.filter(isDebt)
  if ((m = line.match(/^(?:ho\s+)?(?:saldato|ridato|restituito)\s+(?:i soldi\s+)?(?:il debito\s+)?(?:con|ad?)\s+(\D+)$/i)))
    return withItem(m[1], debts, (item) => ({ do: 'remove', item }))
  const total = String.raw`(in tutto\s+)?`
  const person = String.raw`(\p{Lu}?[\p{L}'’]+(?:\s\p{Lu}[\p{L}'’]+)?)`
  if ((m = line.match(re(String.raw`^${total}(.+?)\s+mi\s+deve\s+(in tutto\s+)?${NUM}$`))))
    return [{ do: 'debt', person: capitalize(m[2]), amount: parseAmount(m[4])!, direction: 'mi_deve', replace: !!(m[1] || m[3]) }]
  const owe =
    line.match(re(String.raw`^${total}(devo\s+)(?:dare\s+)?${NUM}\s+ad?\s+${person}$`)) ??
    line.match(re(String.raw`^${total}(devo\s+)?${NUM}\s+ad?\s+${person}$`))
  if (owe && (owe[2] || !(guessCategory(owe[4]) || plain(owe[4]) === 'testa')))
    return [{ do: 'debt', person: capitalize(owe[4]), amount: parseAmount(owe[3])!, direction: 'devo', replace: !!owe[1] }]
  if ((m = line.match(re(String.raw`^devo\s+(?:dare\s+)?ad?\s+(\D+?)\s+${NUM}$`))))
    return [{ do: 'debt', person: capitalize(m[1]), amount: parseAmount(m[2])!, direction: 'devo', replace: false }]

  // Correzioni
  if ((m = line.match(re(String.raw`^(?:sposta|metti|cambia)\s+(.+?)\s+(?:in|tra|su)\s+(${CATEGORY})$`))) && !re(NUM).test(m[1])) {
    const category = m[2].toLowerCase() as Category
    return withItem(m[1], items.filter(isExpense), (item) => ({ do: 'edit', item, category }))
  }
  if ((m = line.match(re(String.raw`^(?:cambia|correggi|modifica|aggiorna|metti)\s+(\D+?)\s+(?:da\s+${NUM}\s+)?(?:a|in|con)\s+${NUM}$`)))) {
    const amount = parseAmount(m[3])!
    return withItem(m[1], items, (item) => ({ do: 'edit', item, amount }))
  }
  if ((m = line.match(re(String.raw`^(\D+?)\s+(?:(?:era|erano|costava|costa)\s+)?${NUM},?\s+(?:invece\s+di|e\s+non|non)\s+${NUM}$`)))) {
    const amount = parseAmount(m[2])!
    const before = parseAmount(m[3])
    return withItem(m[1], items.filter((i) => i.amount === before), (item) => ({ do: 'edit', item, amount }))
  }
  if ((m = line.match(re(String.raw`^(\D+?)\s+(?:era|erano|costava|costa)\s+${NUM}$`))) && findItems(m[1], items).length) {
    const amount = parseAmount(m[2])!
    return withItem(m[1], items, (item) => ({ do: 'edit', item, amount }))
  }

  // "hotel prenotato" senza importo segna la voce che c'è già
  const notPaid = re(NOT_PAID).test(line)
  if ((notPaid || re(PAID).test(line)) && !/\d/.test(line)) {
    const name = line
      .replace(re(NOT_PAID, 'giu'), ' ')
      .replace(re(PAID, 'giu'), ' ')
      .replace(new RegExp(words('ho|è|e|come|segna|metti|adesso|ora'), 'giu'), ' ')
      .trim()
    if (findItems(name, items.filter(isExpense)).length)
      return withItem(name, items.filter(isExpense), (item) => ({ do: 'edit', item, paid: !notPaid }))
  }

  // Nuove spese
  const actions: Action[] = []
  const pieces = split(text)
  const parsed = pieces.map((p) => parseExpense(p.text, history))
  const failed = parsed.findIndex((p) => !p || 'missing' in p)
  if (failed >= 0) {
    const p = parsed[failed]
    if (p && 'missing' in p) return [{ do: 'say', text: `Quanto hai speso per "${p.missing}"?`, pending: p.missing }]
    if (re(`^${NUM}$`).test(line)) return [{ do: 'say', text: `Per cosa hai speso ${euro(parseAmount(line.match(re(NUM))![1]) ?? 0)}? ${EXAMPLE}` }]
    return [{ do: 'say', text: `Non ho trovato una spesa in questo messaggio. ${EXAMPLE}` }]
  }
  const adds = parsed as Added[]
  // "colazione 6 e tè 5" è un solo pasto, "pranzo 12 e cena 20" sono due.
  adds.forEach((add, n) => {
    const meal = actions.at(-1)
    if (
      n > 0 && meal?.do === 'add' && MEAL.test(meal.name) && meal.category === 'cibo' &&
      add.category === 'cibo' && !MEAL.test(add.name) && !/[,;\n]/.test(pieces[n].joint) &&
      meal.amount != null && add.amount != null
    ) {
      const first = meal.name.includes('€') ? meal.name : `${meal.name} ${euro(meal.amount)}`
      meal.name = `${first} + ${add.name.charAt(0).toLowerCase() + add.name.slice(1)} ${euro(add.amount)}`.slice(0, 90)
      meal.amount += add.amount
      meal.paid &&= add.paid
    } else actions.push({ ...add })
  })
  return actions
}
