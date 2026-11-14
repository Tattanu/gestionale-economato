# Come contribuire

Grazie di voler dare una mano! Questo progetto vive del contributo di **due tipi di persone**, entrambi indispensabili:

- chi **lavora in economato, in magazzino, nel food & beverage o in direzione** e sa come deve funzionare il lavoro;
- chi **scrive codice, traduce o cura la documentazione**.

> *English speakers*: discussions, issues and pull requests in English are welcome. The code, the user interface and
> commit messages are in Italian; see the short summary at the end of this file.

Partecipando accettate il [codice di condotta](CODE_OF_CONDUCT.md).

## Se non programmate

Il vostro contributo è prezioso quanto il codice.

- **Avete trovato un errore?** Aprite una [segnalazione guidata](https://github.com/Tattanu/gestionale-economato/issues/new/choose)
  («Qualcosa non funziona»): il modulo vi chiede passo per passo cosa scrivere.
- **Manca una funzione o una regola del vostro lavoro?** Usate il modulo «Proposta di una funzione». Raccontate il caso
  concreto («al buffet del sabato…», «il fornitore manda una sola fattura per…»): da lì nascono le regole giuste.
- **Domande, dubbi, esperienze**: nelle [Discussioni](https://github.com/Tattanu/gestionale-economato/discussions).
- **Mai dati reali**: niente fatture vere, listini, nomi di fornitori, clienti o colleghi nelle segnalazioni. Se serve un
  esempio, inventatelo o oscurate i dati.

## Se programmate

### Prima di cominciare
1. Leggete [`CLAUDE.md`](CLAUDE.md): architettura, regole tecniche e **regole di business vincolanti**.
2. Per modifiche non piccole aprite prima una segnalazione o una discussione: molte regole sono state decise da chi fa il
   lavoro (vedi [`docs/DECISIONI.md`](docs/DECISIONI.md)) e cambiarle senza parlarne porta a respingere il lavoro.
3. Preparate l'ambiente di prova come spiegato nel [README](README.md#provarlo-sul-proprio-pc).

### Regole del progetto
- **Lingua**: italiano per interfaccia, codice, commenti e commit. Testi chiari per chi non è esperto; ogni sigla spiegata.
- **Mai cancellare dati**: niente `DELETE` su movimenti, documenti, articoli, utenti; si annulla o si disattiva.
- **Importi**: mai `number`; `numeric` nel database, testo in SQLite, calcoli con `big.js` (`src/lib/decimale.ts`).
- **Offline**: ogni record nasce sul dispositivo con un UUID; le scritture passano da `src/lib/scrittura.ts`.
- **Database**: ogni modifica è una **migrazione nuova** in `supabase/migrations/` (mai cambiare quelle esistenti), con
  RLS, trigger comuni e, per le tabelle nuove, lo schema in `src/lib/powersync/schema.ts` e lo stream in
  `powersync/sync-streams.yaml`.
- **Interfaccia**: tabelle sempre con `TabellaDati`; per ogni funzione nuova aggiornate guida (`src/lib/aiuto/testi.ts`),
  **manuale** (`src/lib/aiuto/manuale.ts`, capitolo «Novità») e catalogo della ricerca (`src/lib/ricerca/catalogo.ts`).
- **Niente segreti e niente dati reali** nel codice, nei test e negli esempi.

### Proporre una modifica (pull request)
1. Fate un *fork* (la vostra copia del progetto su GitHub) e create un ramo con un nome chiaro, es. `inventario-reparti`.
2. Commit piccoli, con messaggi in italiano che dicono cosa cambia e perché.
3. Prima di inviare:
   ```bash
   npm run build          # controllo dei tipi
   npm test               # regole e calcoli (con .env.prova anche il database)
   npm run test:offline   # se toccate l'interfaccia
   ```
4. Aprite la *pull request* (la richiesta di unire le vostre modifiche): il modulo vi chiede cosa cambia, come provarlo e
   quali regole tocca. Aggiungete i test per le regole nuove.

### Contributi molto utili
- **Traduzioni** dell'interfaccia (oggi i testi sono in italiano nel codice: serve prima un sistema di traduzione).
- **Formati di fattura** di altri paesi (oggi solo la FatturaPA italiana) e altri formati di presenze dei PMS.
- **Fase 4 e successive** della [roadmap](docs/ROADMAP.md): inventari, resi dai reparti, allergeni e ricette.
- Test, accessibilità, documentazione, esempi di dati di prova.

### Usare un assistente di programmazione
Il progetto è stato scritto con Claude Code e `CLAUDE.md` contiene le istruzioni che questi strumenti leggono da soli.
Potete usare l'assistente che preferite: siete comunque responsabili di ciò che proponete, e il codice deve rispettare le
regole sopra ed essere provato.

## Licenza dei contributi

Inviando un contributo accettate che sia distribuito con la stessa licenza del progetto,
**AGPL-3.0-or-later** (vedi [`LICENSE`](LICENSE)), e dichiarate di averne il diritto.

---

## Short summary in English

- Read [`CLAUDE.md`](CLAUDE.md) (architecture, technical and business rules) before coding; open an issue or discussion
  before large changes, since many rules were decided by people doing the job ([`docs/DECISIONI.md`](docs/DECISIONI.md)).
- Code, UI text and commit messages are in Italian; issues and discussions may be in English.
- Never physically delete data; never use floating-point numbers for money; every DB change is a new migration with RLS.
- Run `npm run build`, `npm test` and, for UI changes, `npm run test:offline` before opening a pull request.
- No secrets or real company data anywhere. Contributions are licensed under AGPL-3.0-or-later.
