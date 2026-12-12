# Gestionale economato — istruzioni per chi contribuisce (persone e assistenti di programmazione)

Questo file è letto in automatico da Claude Code e da strumenti simili, ma vale per chiunque scriva codice nel progetto.
Leggetelo per intero prima di cominciare. Documenti collegati:

- `README.md` — cosa fa il programma e come avviarlo; `CONTRIBUTING.md` — come proporre modifiche;
- `docs/DECISIONI.md` — il registro di tutte le scelte di business, con data;
- `docs/ROADMAP.md` — fasi fatte e da fare; `docs/prompt-originale.md` — requisiti iniziali; `docs/piano-fase-*.md` — piani approvati.

## Come lavorare

- **Lingua del progetto: italiano** (interfaccia, codice, commenti, messaggi di commit). Le discussioni possono essere anche in inglese.
- Il programma è pensato per **chi lavora in economato, non per programmatori**: testi semplici, ogni sigla spiegata la prima volta.
- **Non inventare regole di business**: se una regola non è scritta qui o in `docs/DECISIONI.md`, va chiesta in una
  discussione o in una segnalazione prima di scrivere codice.
- Modifiche piccole e verificabili; ogni proposta dice cosa cambia, come provarla (passi concreti) e cosa resta aperto.
- Git: commit piccoli, messaggi in italiano.
- **Mai cancellare dati**: niente DELETE fisici su movimenti, documenti, articoli, utenti. Si annulla, si storna o si
  disattiva (`attivo = false`), lo storico resta.
- Decisione nuova → riga in `docs/DECISIONI.md` e, se è una regola vincolante, anche qui sotto.
- **Mai chiavi o dati reali nel repository**: chiavi solo in `.env.local` / `.env.prova` (ignorati da git), dati veri di
  aziende o fornitori solo nella cartella `dati-reali/` (ignorata). Nei test e negli esempi solo nomi inventati.
- Migrazioni del database: un file nuovo in `supabase/migrations/`, mai modificare quelli già pubblicati. Ogni migrazione va
  in una transazione; prima di sostituire una funzione SQL confrontarla con quella sul database. `scripts/cloud.mjs`
  applica migrazioni e regole PowerSync a un proprio ambiente di prova.
- Su Windows PowerShell 5.1 **non usare Get-Content/Set-Content per modificare sorgenti**: leggono in ANSI e rovinano le
  lettere accentate.
- Prima di proporre una modifica: `npm run build`, `npm test` e, se si tocca l'interfaccia, `npm run test:offline`.

## Architettura

| Parte | Scelta |
|---|---|
| App | React 19 + TypeScript + Vite 8, PWA (`vite-plugin-pwa`), interfaccia Mantine 9, React Router 8 |
| Cloud | Supabase (Postgres + Auth + RLS + Edge Functions), regione UE |
| Offline | PowerSync (SQLite nel browser, coda di invio). Regole in `powersync/sync-streams.yaml` (Sync Streams edizione 3) |
| Importi | `numeric` in Postgres, testo in SQLite, calcoli con `big.js` (`src/lib/decimale.ts`). Mai `number` per gli importi |
| Date | Europe/Rome, GG/MM/AAAA (`src/lib/formato.ts`) |
| Test | Vitest (`tests/unit`, `tests/cloud`), Playwright (`tests/e2e`) |

### Regole tecniche

- Ogni record nasce sul dispositivo con UUID: l'upsert per id rende gli invii ripetuti innocui (niente duplicati).
- Le scritture passano dal database locale (`src/lib/scrittura.ts`: `inserisci`, `aggiorna`; nessuna funzione di cancellazione).
- Il connettore (`src/lib/powersync/connector.ts`) invia in coda; gli errori definitivi (classi 22, 23, 42501) **non si perdono**: finiscono nella tabella locale `invii_respinti` e si vedono in "Operazioni respinte" (descritte a parole, con il motivo e «Apri documento»). **Un'operazione respinta non blocca le altre della stessa transazione**: si registra e si continua (ogni invio è idempotente per id).
- Annullare una riga salvata invia **solo** `annullata = 1` (quantità e importi restano quelli salvati).
- Database: trigger `prima_di_scrivere` (autore e ora dal server, `creato_*` immutabili), `registra_modifica` (registro con prima/dopo e flag `conflitto`), `vieta_cancellazione` su tutte le tabelle. RLS senza policy DELETE. `revoke delete` agli utenti.
- **Conflitti**: vince l'ultima modifica arrivata al server; la versione superata resta nel registro; `conflitto = true` se l'autore è diverso e la modifica è stata fatta (ora del dispositivo) prima dell'arrivo della precedente.
- **Valori dal database** con `daDatabase()` (punto decimale sempre); **input dell'utente** con `leggiInput()` (formato italiano). Mai scambiarli: "2.500" dal database è 2,5.
- Numerazione documenti: assegnata dal server alla sincronizzazione (`AAAA/NNNN` per struttura, anno e tipo); offline numero provvisorio.
- FIFO/FEFO calcolato **sul server**; sul dispositivo il valore è provvisorio. Ricalcolo dell'articolo dalla data del documento in avanti se arriva o si corregge un documento con data passata.
- **Nuove funzioni** (obbligatorio, a ogni funzione nuova o cambiata): aggiungere `data-aiuto` con il testo in `src/lib/aiuto/testi.ts`, aggiornare la guida rapida della pagina, **aggiornare scrupolosamente il Manuale** (`src/lib/aiuto/manuale.ts`: il capitolo giusto, il capitolo «Novità» e `AGGIORNATO_IL`) e aggiungere la funzione al catalogo della barra di ricerca (`src/lib/ricerca/catalogo.ts`). Colori: verde pieno = salvare, colore principale = creare, rosso = annullare/negativo, arancione = avvisi, azzurro = inserimento, viola = filtri.
- **Tabelle a video**: sempre con `TabellaDati` (ordinamento, filtri, Excel, PDF, colonne su misura per utente), mai `<Table>` diretto; uniche eccezioni le anteprime dentro le finestre di import e le tabelle di testo del Manuale. La disposizione dell'utente si salva in `preferenze_utente` con nome = `id` o `titolo`: se il titolo cambia (es. contiene una data o un articolo) passare un `id` fisso. Nelle colonne «Data» dei documenti mettere `spareggio` = `creato_il` e una colonna «Creato il» con `nascosta: true`.
- **Import da file**: istruzioni sul formato nella finestra di import e, se il file viene da fuori, `PromptIA` con il prompt per l'assistente IA dell'utente.
- **Menu a tendina con voci che l'operatore può aggiungere** (categorie, unità di misura, reparti, tipi di reparto e i futuri elenchi simili): usare `SelectConNuovo` (`src/components/SelectConNuovo.tsx`) con le funzioni di `src/lib/dati/elenchi.ts`; doppioni con `src/lib/vociElenco.ts`. Gli elenchi che sono regole di business (destinazioni, basi di budget, ruoli, tipi di documento) restano chiusi.
- Nuove tabelle: aggiungere trigger comuni, RLS, `grant select` a `powersync_role`, `alter publication powersync add table`, schema in `src/lib/powersync/schema.ts`, colonne booleane in `conversioni.ts`, stream in `sync-streams.yaml`.

## Ruoli

| Ruolo | Legge | Scrive |
|---|---|---|
| Amministratore di gruppo | tutto | anagrafica articoli e categorie, strutture, utenti, tipi di budget; anche i dati di struttura; unico che rinomina o disattiva categorie, unità di misura e tipi di reparto; **modelli, logo e colori dei cartellini** (uguali per tutto il gruppo) |
| Direzione | tutte le strutture; nel menu solo Report budget, Consumo dei reparti, Giacenze, Ricettario, Libro allergeni, Ingredienti, Allergeni dei prodotti | nulla |
| Controllore (controllori e manager, anche l'F&B manager) | strutture assegnate dall'amministratore (tutte o alcune); stesso menu della direzione | nulla sul database; rivede gli ingredienti dello chef («da rivedere» nella pagina principale, «visto» personale) |
| Economo | le proprie strutture (anche più di una) + anagrafica | tutto sulle proprie strutture; crea magazzinieri, chef e ricevimento delle proprie strutture; fatture, articoli nuovi dalle fatture e articoli a mano; carico manuale; reparti; **modifica la scheda degli articoli** (anagrafica di gruppo, con registro) e i listini delle proprie strutture |
| Chef (Fase 5) | la propria struttura: ricette, ingredienti, allergeni dei prodotti, libro allergeni, cartellini; il ricettario comune di tutte le strutture (senza costi); **mai costi, fatture, listini, budget, magazzino** (non arrivano sul dispositivo: `vede_costi`, `ambito_costi`) | ricette e ingredienti; piatti del giorno; cartellini |
| Ricevimento (Fase 5; nome definitivo da decidere: segretario di ricevimento, assistente alla direzione…) | come lo chef, in sola lettura per ricette, ingredienti e allergeni dei prodotti; il ricettario comune solo con il permesso | libro allergeni, piatti del giorno e cartellini; **ricette** solo con il permesso «Può scrivere le ricette» (lo danno economo e amministratore) |
| Magazziniere | la propria struttura + anagrafica; nel menu solo Documenti di magazzino, Fatture, Giacenze, Storia articolo, Presenze, Articoli, Consumo dei reparti | movimenti di magazzino; fatture e articoli nuovi dalle fatture; categorie e unità al volo; **giacenza iniziale e presenze**. Deve potersela cavare **da solo**, anche senza economo |

**Semplificare** (regola dell'utente, 03/12/2026): per ogni ruolo l'interfaccia più semplice possibile; ogni ruolo vede nel menu e nelle pagine **solo** ciò che può fare. Meno cose ci sono, meglio è. Chi vede quale pagina nel menu e nella barra di ricerca: un solo elenco, `src/lib/menu.ts`. **Menu in aree** (06/12/2026): ogni pagina e ogni azione sta in una sola area (`src/lib/aree.ts`); una pagina nuova va messa nella sua area, una funzione «crea» anche tra le azioni dell'area (chiave del catalogo della ricerca). **Segnalazioni** (06/12/2026): ogni avviso nuovo va in `src/lib/calcoli/segnalazioni.ts` con il suo livello (rosso solo se molto importante: soldi da recuperare, sicurezza dei clienti, dati non arrivati al server; arancio = da fare; giallo = da tenere d'occhio) e la pagina dove si risolve, dove le voci vanno messe in evidenza; il pallino su menu, barra e pagine viene da lì.

Visibilità = tabella `utenti_strutture`. `tutte_le_strutture = true` (sempre per amministratore e direzione, a scelta per il controllore) mantiene le righe in automatico anche per le strutture nuove. Le utenze si creano con la funzione `supabase/functions/crea-utente`.

## Regole di business (vincolanti)

### Budget
- Importo unitario fissato a inizio stagione per struttura, invariato in stagione. **Una stagione l'anno** per struttura: pre-apertura (forfait), apertura, chiusura.
- Basi: colazione × presenze colazione; pranzo × presenze pranzo; cena × presenze cena; AI bar × presenze AI; frigobar, animazione, materiale di consumo × presenze totali; pre-apertura = forfait.
- **Costo pasto del giorno = budget colazione + budget pranzo + budget cena. Mai presenze × somma degli importi.**
- Presenze: colazione = BB+HB+FB+AI; pranzo = FB+AI; cena = HB+FB+AI; totali = presenze colazione.
- L'amministratore crea nuovi budget scegliendo nome, importo unitario e base.
- Mensa del personale: consumi nel costo pasto del pasto indicato, **senza aggiungere presenze**.
- Forfait di pre-apertura: speso progressivo, residuo, disponibile al giorno, proiezione a fine periodo; all'apertura si chiude.

### Speso
- **Trasferito = consumato** nel giorno del trasferimento, al valore FIFO/FEFO, sul budget della destinazione.
- Destinazioni: colazione, pranzo, cena, AI bar, frigobar, animazione, vendita diretta bar, pre-apertura, materiale di consumo.
- **Destinazione facoltativa**: senza destinazione la riga conta nello speso del reparto ma in nessun budget, compare come **«speso non attribuito»** con avviso; l'economo può attribuirla dopo (con registro). Le destinazioni ammesse per reparto sono un elenco **facoltativo** (vuoto = nessun limite).
- Vendita diretta bar: fuori da ogni budget.
- Materiale di consumo: non passa dai reparti; scarico diretto dal centrale sul budget materiale di consumo. Impostazione per struttura: (a) al carico della fattura, senza giacenza; (b) all'uscita dall'economato. Mai nel costo pasto.
- Giacenze e inventari di reparto solo informativi.
- **Medie di periodo sempre ponderate** (totale speso / totale presenze).

### Magazzino e valorizzazione
- Magazzino centrale unico per struttura, senza locazioni. Il documento di spostamento interno è l'unico modo per far uscire merce verso i reparti; numerato per struttura e anno; quantità realmente uscite.
- Ogni carico crea un lotto (quantità, costo unitario da fattura, data, scadenza se nota). Ogni lotto conserva il **valore residuo in centesimi**: l'ultimo scarico prende il residuo esatto. Un'uscita non vale mai più del residuo (niente valori negativi).
- **FIFO di base, FEFO attivabile per articolo**.
- Unità di acquisto e di uscita con fattore di conversione; quantità fino a 3 decimali.
- Correzioni dei documenti di spostamento: **sempre possibili**, da economo e magazzinieri, con registro; i report si ricalcolano.
- **D1**: scarico oltre la giacenza consentito con avviso; valore provvisorio all'ultimo costo noto, ricalcolato al carico. Ultimo costo noto = ultimo acquisto a valore maggiore di zero: gli omaggi non contano.
- **Stagione nuova**: la merce rimasta prosegue con i suoi lotti; la giacenza iniziale si scrive solo al primo avvio (avviso se la merce c'è già), poi si fa un inventario di apertura.
- **D2**: carico da DDT senza prezzo poi fattura: si ricalcola lo speso dei giorni passati e si segnalano le differenze.
- Resi solo dall'economato (reparto → centrale; centrale → fornitore, con nota di credito attesa in evidenza).
- **Reso dal reparto** (economo e magazziniere): rientra **al costo con cui era uscito** (riga dello spostamento d'origine; senza origine: ultimo costo, segnalato); lo speso cala **nel giorno del reso**, sulla destinazione della riga d'origine (modificabile).
- **Inventario del centrale**: completo o parziale, **riferito a data e ora** (il lavoro non si ferma), teorica visibile mentre si conta; **lo chiude solo l'economo**. Ammanchi in FIFO/FEFO su «Perdite e distruzioni»; eccedenze all'ultimo costo, che riducono le perdite. **Prima della chiusura** (06/12/2026) economo e magazziniere possono sistemare le differenze sugli spostamenti verso i reparti: eccedenza = calo degli ultimi spostamenti dell'articolo (fino all'inventario precedente); ammanco = aggiunta a uno spostamento, a uno scarico nuovo verso un reparto all'ora dell'inventario (un attimo prima) o perdite; solo il non sistemato va sulle perdite. Quantità anche da modulo Excel (colonna «Quantità contata», vuota = non contato). **Inventario di reparto**: facoltativo e solo informativo, lo scrivono e lo chiudono economo e magazziniere; consumo reale = iniziale + trasferito − resi − finale; **senza inventario tutto il trasferito è consumato**, articolo non contato = zero; trasferito e resi al valore FIFO/FEFO, merce contata all'ultimo costo.

### Fatture
- **Prezzo di riferimento** per l'anomalia "fuori listino": listino caricato; se l'articolo non è a listino, ultimo prezzo pagato a quel fornitore. Soglia per struttura (default ±2%).
- Carico al centesimo con la fattura; fatture doppie bloccate; righe non di magazzino imputate al costo della fattura.
