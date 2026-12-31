# Spese di viaggio

App open source per tenere le spese di viaggio. Scrivi "pizza 10 euro" in chat e la spesa va nella categoria giusta, con i totali aggiornati.

- Un riquadro per ogni viaggio, con foto e totale
- Categorie: trasporti, cibo, attrazioni, souvenir, volo, hotel, altro
- Voci già pagate o prenotate mostrate barrate
- Foto collegate alle spese
- Debiti con altre persone, fuori dai totali
- Pagamenti fatti con iPhone aggiunti da soli, da confermare o escludere (facoltativo)
- Funziona anche offline e si installa su PC e telefono

Nessun account, nessun server, nessuna AI: **i dati restano nel browser del tuo dispositivo**. Solo se attivi i pagamenti automatici, negozio, importo e data passano dal tuo servizio personale.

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

Facoltativo: paghi con Apple Pay e trovi la spesa nel viaggio in corso, da confermare, modificare o escludere. Serve un piccolo servizio online, gratuito, da pubblicare sul tuo account Cloudflare: i passi sono in [servizio/README.md](servizio/README.md). Poi, nella Home, tocca **Pagamenti automatici**.

- Entrano solo i pagamenti fatti tra l'inizio e la fine di un viaggio.
- Contano subito nel totale e restano **da confermare** finché non decidi.
- Carta fisica e contanti si scrivono in chat.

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
