# Servizio dei pagamenti

Riceve negozio, importo e data dal telefono e li tiene finché l'app non li ha salvati. Usa Cloudflare Workers e D1, che hanno un piano gratuito.

- Entra solo chi ha il codice personale. Nel database finisce la sua impronta, non il codice.
- Un pagamento viene cancellato appena l'app lo ha salvato, o comunque dopo 30 giorni.

## Pubblicarlo

Servono un account gratuito su [Cloudflare](https://dash.cloudflare.com/sign-up) e [Node.js](https://nodejs.org) 22.19 o successivo. In un terminale, da questa cartella:

```
npm install
npm run accedi
npm run pubblica
npm run codice
```

1. `accedi` apre il browser e chiede di autorizzare Wrangler, lo strumento di Cloudflare.
2. `pubblica` crea database e servizio. La prima volta può chiederti di scegliere un nome per l'indirizzo `workers.dev`. Alla fine mostra l'indirizzo del servizio.
3. `codice` chiede il codice personale: crealo nell'app con **Pagamenti automatici → Crea codice**. Mentre lo scrivi non si vede.

Aprendo l'indirizzo nel browser deve comparire "Il servizio è attivo, ma il codice manca o non è giusto".

Per più persone, scrivi più codici separati da virgola: ognuno vede solo i propri pagamenti.

## Come si usa

| Richiesta | Corpo o intestazione | Risultato |
| --- | --- | --- |
| `POST /` | JSON `codice` e `testo`, con testo `data;negozio;importo` | Salva un pagamento |
| `GET /` | `Authorization: Bearer <codice>` | Pagamenti in attesa |
| `DELETE /` | Stessa intestazione, JSON `ids` | Cancella quelli salvati |

## Provarlo sul PC

Scrivi `CODICI=un-codice-di-almeno-20-caratteri` in un file `.dev.vars`, poi `npm run dev`. I test si lanciano con `npm test`.

## Toglierlo

`npx wrangler delete` cancella il servizio. Il database si elimina dal pannello di Cloudflare.
