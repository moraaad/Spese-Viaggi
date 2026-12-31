# Servizio dei pagamenti

**Per usare l'app non serve nulla di questa cartella:** i pagamenti automatici si attivano dall'app, come spiegato nel [README principale](../README.md#pagamenti-automatici-da-iphone).

Qui c'è il codice del servizio, per chi sviluppa. Riceve negozio, importo e data dal telefono e li tiene finché l'app non li ha salvati, al massimo 30 giorni. Usa Cloudflare Workers e D1.

- Ogni codice personale vede solo i propri pagamenti. Nel database finisce la sua impronta, non il codice.
- `MASSIMO_PERSONE` in `wrangler.jsonc` limita quante persone possono attivarlo. `0` chiude le nuove iscrizioni.

| Richiesta | Corpo | Risultato |
| --- | --- | --- |
| `POST /` | `{ "registra": true }` | Attiva un codice nuovo |
| `POST /` | `{ "codice": "…", "testo": "data;negozio;importo" }` | Salva un pagamento |
| `GET /` | | Pagamenti in attesa |
| `DELETE /` | `{ "ids": ["…"] }` | Cancella quelli già salvati |

Tranne per il salvataggio, il codice va nell'intestazione `Authorization: Bearer <codice>`.

Con Node.js 22.19 o successivo: `npm install`, `npm test` per i test, `npm run dev` per provarlo sul PC, `npm run pubblica` per pubblicarlo.
