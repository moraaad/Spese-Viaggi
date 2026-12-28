# Spese di viaggio

App open source per tenere le spese di viaggio. Scrivi "pizza 10 euro" in chat e la spesa va nella categoria giusta, con i totali aggiornati.

- Un riquadro per ogni viaggio, con foto e totale
- Categorie: trasporti, cibo, attrazioni, souvenir, volo, hotel, altro
- Voci già pagate o prenotate mostrate barrate
- Foto collegate alle spese
- Debiti con altre persone, fuori dai totali
- Funziona anche offline e si installa su PC e telefono

Nessun account, nessun server, nessuna AI: **i dati restano nel browser del tuo dispositivo**.

## Usarla sul PC

Serve [Node.js](https://nodejs.org) 22.12 o successivo. Scarica la repo (**Code → Download ZIP** oppure `git clone`), apri un terminale nella cartella e lancia:

```
npm install
npm run dev
```

L'app si apre su http://localhost:5199. Le volte successive basta `npm run dev`.

## Usarla da telefono

Pubblica la tua copia gratis con GitHub Pages (la repo deve essere pubblica):

1. Fai un fork della repo, o carica il codice in una tua.
2. In **Settings → Pages**, alla voce **Source**, scegli **GitHub Actions**.
3. In **Actions**, apri **Pubblica su GitHub Pages** e premi **Run workflow**. Da lì in poi ogni push su `main` aggiorna l'app.

Apri il link dal telefono e scegli **Aggiungi a schermata Home**. Chi usa il tuo link vede solo i propri dati, mai i tuoi.

## Cosa scrivere in chat

| Per | Esempi |
| --- | --- |
| Aggiungere | `pizza 10 euro`, `taxi 20, museo 12`, `3 birre da 4 euro`, `cena 60 diviso 3` |
| Sommare un pasto | `colazione 6 e tè 5` |
| Segnare come pagato | `hotel 115 euro, prenotato`, `hotel pagato` |
| Scegliere la categoria | `poke 12 in cibo`, `sposta poke in cibo` |
| Correggere | `cambia pizza a 12`, `pizza 12 invece di 10`, `togli pizza`, `annulla` |
| Debiti | `devo 30 ad Marco`, `Marta mi deve 20`, `ho saldato con Marco` |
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
- `src/lib/db.ts`: database locale.
- `src/components/`: schermate.

## Licenza

Codice con licenza [MIT](LICENSE). Le foto in `public/img` vengono da Unsplash e seguono la [licenza Unsplash](https://unsplash.com/license). Il font Manrope ha licenza SIL OFL 1.1.
