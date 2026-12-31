# Spese di viaggio

App open source per tenere le spese di viaggio. Scrivi "pizza 10 euro" in chat e la spesa va nella categoria giusta, con i totali aggiornati.

- Un riquadro per ogni viaggio, con foto e totale
- Categorie: trasporti, cibo, attrazioni, souvenir, volo, hotel, altro
- Voci già pagate o prenotate mostrate barrate
- Foto collegate alle spese
- Debiti con altre persone, fuori dai totali
- Pagamenti fatti con iPhone aggiunti da soli, da confermare o escludere (facoltativo)
- Funziona anche offline e si installa su PC e telefono

Nessun account, nessun server, nessuna AI: **i dati restano nel browser del tuo dispositivo**. Solo se attivi i pagamenti automatici, negozio, importo e data passano da un servizio online gestito da chi pubblica l'app, che li cancella appena l'app li salva o dopo 30 giorni.

## Usarla sul PC

Serve [Node.js](https://nodejs.org) 22.12 o successivo. Scarica la repo (**Code → Download ZIP** oppure `git clone`), apri un terminale nella cartella e lancia:

```
npm install
npm run dev
```

L'app si apre su http://localhost:5199. Le volte successive basta `npm run dev`.

## Usarla sul telefono

Apri https://moraaad.github.io/Spese-Viaggi/ e aggiungi l'app alla schermata Home:

- **iPhone:** in Safari, **Condividi → Aggiungi alla schermata Home**. Poi apri l'app sempre da quell'icona, perché può avere dati separati da Safari.
- **Android:** in Chrome, **menu ⋮ → Aggiungi a schermata Home** o **Installa app**.

I viaggi non si sincronizzano tra PC e telefono. Per spostarli usa **Esporta backup** e **Importa backup** nella Home.

## Pagamenti automatici da iPhone

Paghi con Apple Pay, apri l'app e trovi la spesa già nel viaggio. Tu la confermi, la modifichi o la escludi. È facoltativo e gratuito.

### 1. Attiva nell'app

Apri l'app dall'icona nella Home e tocca **Pagamenti automatici → Attiva**. Si apre la guida, con i pulsanti **copia indirizzo** e **copia codice** che servono tra poco.

Il codice vale come una password: non condividerlo.

### 2. Prepara l'iPhone, una volta sola

1. In **Comandi Rapidi** crea un'automazione, cerca **Wallet** e aggiungi l'evento che scatta quando avvicini una carta. Scegli la tua carta.
2. Aggiungi il blocco **Testo** e inserisci `Data attuale;Esercente;Importo`, separati da punto e virgola. Sono variabili, non parole da scrivere: Esercente e Importo si scelgono toccando la variabile **Transazione**.
3. Cerca **URL**, aggiungi il blocco che si chiama solo **URL** e incolla l'indirizzo copiato dall'app: `https://spese-viaggi.viaggi-app.workers.dev/`.
4. Sotto, aggiungi **Ottieni contenuti dell'URL**. Accanto al nome deve comparire **URL**, non Testo.
5. Apri le opzioni del blocco: metodo **POST**, corpo della richiesta **JSON**. Lascia vuote le **Intestazioni**.
6. Sotto JSON aggiungi un campo di tipo Testo, chiamalo `codice` e come valore incolla il codice copiato dall'app. È personale: ognuno ha il suo.
7. Aggiungi un altro campo di tipo Testo, chiamalo `testo` e come valore scegli la variabile **Testo** con l'icona gialla. Non scriverla a mano e non rinominarla.
8. Premi **▶** e, se richiesto, scegli **Consenti sempre**. Poi torna nell'app e tocca **Controlla ora**. Deve arrivare una riga con la data e senza negozio: è giusto così, perché non hai pagato davvero.

### 3. Usalo in viaggio

Crea un viaggio con data di inizio e di fine. I pagamenti fatti in quei giorni entrano da soli quando apri l'app.

Carta fisica, contanti e pagamenti fatti senza connessione si scrivono in chat.

## Cosa scrivere in chat

| Per | Esempi |
| --- | --- |
| Aggiungere | `pizza 10 euro`, `taxi 20, museo 12`, `3 birre da 4 euro`, `cena 60 diviso 3` |
| Sommare un pasto | `colazione 6 e tè 5` |
| Segnare come pagato | `hotel 115 euro, prenotato`, `hotel pagato` |
| Scegliere la categoria | `poke 12 in cibo`, `sposta poke in cibo` |
| Correggere | `cambia pizza a 12`, `pizza 12 invece di 10`, `togli pizza`, `annulla` |
| Debiti | `devo 30 a Marco`, `Marta mi deve 20`, `ho saldato con Marco` |
| Totali | `quanto ho speso?`, `quanto ho speso per il cibo?` |

I messaggi sono letti con regole fisse, quindi le frasi molto libere possono non essere capite. Gli importi sono solo in euro. Una parola sconosciuta finisce in Altro: se la sposti, l'app se ne ricorda la volta dopo.

## Backup

I dati sono legati al browser e all'indirizzo da cui apri l'app: telefono e PC non si sincronizzano, e cancellare i dati del sito cancella anche i viaggi. Dalla Home usa **Esporta backup** e **Importa backup** per conservarli o spostarli.

## Sviluppo

React, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), vite-plugin-pwa, Vitest.

```
npm test        # test
npm run build   # controllo dei tipi e build in dist/
npm run preview # prova la build, su http://localhost:4199
```

- `src/lib/parse.ts`: dal messaggio alle azioni. Per far riconoscere una parola nuova aggiungila a `KEYWORDS`.
- `src/lib/plan.ts`: dalle azioni alle modifiche, con risposta e annullamento.
- `src/lib/cloud.ts`: ritira i pagamenti dal servizio.
- `src/lib/payments.ts`: dai pagamenti alle spese da confermare.
- `servizio/`: il servizio per Cloudflare Workers, con dipendenze e test a parte.
- `src/lib/db.ts`: database locale.
- `src/components/`: schermate.

## Licenza

Codice con licenza [MIT](LICENSE). Le foto in `public/img` vengono da Unsplash e seguono la [licenza Unsplash](https://unsplash.com/license). Il font Manrope ha licenza SIL OFL 1.1.
