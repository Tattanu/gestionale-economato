# Gestionale economato

**Il gestionale libero per l'economato delle strutture alberghiere**: magazzino, fatture elettroniche, budget del costo
pasto e report giornalieri, per una o più strutture di un gruppo. Si usa dal browser su PC e tablet, **funziona anche
senza internet** e si sincronizza da solo quando la rete torna.

[![Licenza: AGPL v3](https://img.shields.io/badge/licenza-AGPL--3.0-blue.svg)](LICENSE)
[![English](https://img.shields.io/badge/lang-English-lightgrey.svg)](README.en.md)

> **Stato**: in sviluppo attivo, usabile in prova. Completate le fasi 1–3 (base, magazzino e budget, fatture). Prossime:
> inventari e resi dai reparti, allergeni e ricette, messa in produzione. Vedi [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Perché esiste

In un hotel o in un villaggio turistico l'**economato** è l'ufficio che compra, riceve, conserva e distribuisce la merce
ai reparti: cucina, pasticceria, sala, bar, mensa del personale, frigobar, animazione. Ogni giorno la direzione vuole
sapere una cosa sola: **quanto è costato il pasto di ieri, rispetto al budget?**

Rispondere bene è difficile. La merce arriva con fatture e DDT (i documenti di trasporto) a volte senza prezzo, i prezzi
cambiano, i lotti hanno costi e scadenze diverse, il magazzino si usa anche dove la rete non arriva, le strutture sono
stagionali e ognuna ha i suoi budget. I gestionali generici non conoscono queste regole; i fogli Excel si rompono.

Questo programma nasce **dal lavoro quotidiano di un economo**, che ne ha deciso ogni regola, e risponde a quella domanda
al centesimo, ogni giorno, per ogni struttura.

## Cosa fa

### Più strutture, un solo gruppo
- Un'**anagrafica articoli unica** per tutto il gruppo; ogni struttura ha il suo magazzino, i suoi reparti, budget,
  presenze e documenti.
- **Ruoli**: amministratore di gruppo, direzione (vede tutto), controllore (sola lettura sulle strutture assegnate),
  economo (anche di più strutture), magazziniere (autonomo nel lavoro quotidiano, senza poter fare danni irreparabili).
- La separazione tra strutture è garantita **dal database** (regole riga per riga), non solo dalle schermate.

### Funziona senza internet
- Ogni dispositivo tiene una copia locale dei dati della sua struttura: si lavora in magazzino anche senza rete.
- Quando la connessione torna, tutto si invia da solo; gli invii ripetuti non creano doppioni.
- I numeri dei documenti li assegna il server (`2026/0001`, senza buchi); offline compare un numero provvisorio.
- Un'operazione rifiutata dal server non si perde: finisce in «Operazioni respinte», spiegata a parole.

### Magazzino centrale e reparti
- **Lotti** per ogni carico, con costo, data e scadenza. Valorizzazione **FIFO** (primo entrato, primo uscito) oppure
  **FEFO** (prima scade, prima esce) scelta articolo per articolo, calcolata sul server **al centesimo**.
- **Documento di spostamento** verso i reparti: la merce trasferita è considerata **consumata** quel giorno, sul budget
  della destinazione (colazione, pranzo, cena, bar all inclusive, frigobar…).
- Giacenza iniziale, carico manuale, scarico oltre la giacenza con avviso (valore provvisorio, ricalcolato al carico).
- **Correzioni sempre possibili**, con registro di chi ha cambiato cosa e quando; i report si ricalcolano da soli.
- **Storia di ogni articolo**: movimenti, giacenza progressiva, riepiloghi per reparto e destinazione.
- Inserimento rapido **senza mouse** (Invio, frecce, scorciatoie), pensato per chi lavora in piedi davanti agli scaffali.

### Fatture elettroniche e documenti dei fornitori
- Import delle **fatture elettroniche italiane FatturaPA** (`.xml`, firmate `.p7m`, archivi `.zip`), con controllo dei
  conti e blocco delle fatture doppie.
- **Abbinamento** delle righe agli articoli; gli articoli nuovi si approvano uno per uno e nascono con un codice chiaro
  (codice del fornitore + sigla del fornitore, es. `633028-MAR`).
- Carico al **costo senza IVA**, che torna al centesimo con l'imponibile; trasporti, imballi e sconti di testata restano
  costi a parte.
- **DDT** (merce arrivata prima della fattura) con abbinamento automatico alla fattura, anche con più DDT per fattura.
- **Note di credito** di prezzo (l'abbuono riduce il costo dei lotti e ricalcola lo speso) e per merce resa.
- **DDT di reso al fornitore** e di **distruzione motivata** (scaduto, avariato, rotto…), con la regola delle perdite
  scelta per stagione.

### Listini e anomalie di prezzo
- Listini dei fornitori da Excel/CSV, validi per tutte o alcune strutture, con **storico dei prezzi** e aggiornamenti
  parziali (es. la frutta settimanale).
- Ogni fattura si confronta con il prezzo valido **alla sua data**: le righe **fuori listino** oltre la soglia
  (default ±2 %) si evidenziano e vanno viste prima del carico.

### Budget, presenze e costo pasto
- Importi unitari per stagione e struttura: colazione, pranzo, cena, all inclusive, frigobar, animazione, materiale di
  consumo, forfait di pre-apertura, e **budget nuovi** su **tipi di presenza nuovi** (es. «Infant» per la biberoneria).
- **Presenze** importate dal gestionale alberghiero (PMS) o inserite a mano.
- Il budget del giorno è sempre **importo × presenze di quel pasto**:

  | Pasto | Presenze | Importo unitario | Budget del giorno |
  |---|---:|---:|---:|
  | Colazione | 200 | 3,00 € | 600,00 € |
  | Pranzo | 120 | 6,00 € | 720,00 € |
  | Cena | 180 | 8,00 € | 1.440,00 € |
  | **Costo pasto** | | | **2.760,00 €** |

  e lo si confronta con lo **speso** reale del giorno (la merce trasferita ai reparti, al suo valore FIFO/FEFO).
  Le medie di periodo sono sempre **ponderate** (totale speso / totale presenze).
- Lo speso senza destinazione non si perde: compare come «speso non attribuito», con un avviso.

### Report, tabelle, stampe
- **Report giornaliero e di periodo** per struttura e vista di gruppo; da ogni numero si arriva ai documenti che lo
  compongono.
- Ogni tabella si **ordina, filtra ed esporta in Excel e PDF**; ognuno può disporre le colonne a suo gusto (la
  disposizione segue l'utente su ogni dispositivo).
- **Stampa in PDF** di ogni documento (spostamenti con o senza valori, carichi, DDT di reso con i dati di trasporto),
  con i dati societari di ogni struttura.

### Fatto per chi non è esperto
- **Pagina principale guidata**, diversa per ogni ruolo: tasti grandi per il lavoro quotidiano, avvisi solo quando c'è
  qualcosa da fare, percorsi a passi numerati.
- **Guida** in ogni pagina, suggerimenti che compaiono tenendo fermo il mouse o il dito, **manuale completo** con
  ricerca, **barra di ricerca** (Ctrl+K) che trova funzioni, articoli, fatture e documenti anche senza rete.
- Per i file che arrivano da fuori (listini, presenze) c'è un **prompt pronto** per il proprio assistente IA, che
  trasforma il file nel formato giusto.
- Tema chiaro o scuro; pensato per tablet.

### Niente si cancella
Movimenti, documenti, articoli e utenti **non si cancellano mai**: si annullano o si disattivano, e lo storico resta.
Ogni modifica finisce in un registro con il prima e il dopo.

## Per chi è

- **Hotel, villaggi, resort e gruppi alberghieri**, stagionali o aperti tutto l'anno, con una o molte strutture.
- **Economi e magazzinieri** che vogliono uno strumento costruito sul loro lavoro.
- **Sviluppatori** che vogliono un esempio reale di app *offline-first* (che funziona prima di tutto senza rete) con
  React, Supabase e PowerSync.

> **Fuori dall'Italia**: oggi interfaccia, formati di data e importi e import delle fatture (FatturaPA) sono italiani.
> Il resto (magazzino, budget, report) vale ovunque. Traduzioni e import di altri formati di fattura sono tra i
> contributi più utili: vedi [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Tecnologia

| Parte | Scelta |
|---|---|
| App | React 19, TypeScript, Vite, PWA (si installa come un'app), interfaccia Mantine |
| Cloud | Supabase: PostgreSQL, accessi, regole di sicurezza riga per riga (RLS), funzioni server |
| Offline | PowerSync: database SQLite nel browser con coda di invio |
| Importi | `numeric` nel database, calcoli con `big.js`: mai numeri a virgola mobile per i soldi |
| Test | Vitest (calcoli, regole, database) e Playwright (browser, anche senza rete) |

Architettura, regole tecniche e regole di business: [`CLAUDE.md`](CLAUDE.md). Tutte le scelte, con la data:
[`docs/DECISIONI.md`](docs/DECISIONI.md).

---

## Provarlo sul proprio PC

Servono **Node.js 24** e **Git**, più due account gratuiti: [Supabase](https://supabase.com) e
[PowerSync](https://powersync.com). Usate **solo dati inventati** finché il programma è in prova.

### 1. Scaricare il codice e le librerie

```powershell
git clone https://github.com/Tattanu/gestionale-economato.git
cd gestionale-economato
npm install
```

Su Windows, se PowerShell risponde «L'esecuzione di script è disabilitata nel sistema in uso», scrivete `npm.cmd`
al posto di `npm`.

### 2. Preparare il cloud di prova (una volta sola)

Le chiavi vanno solo nei file `.env.local` e `.env.prova`, che git ignora: **non vanno mai condivise né scritte nel codice**.

**Supabase (database e accessi)**
1. Create un progetto (regione UE consigliata).
2. Nello **SQL Editor** applicate, **uno alla volta e in ordine di nome**, tutti i file di `supabase/migrations/`.
3. Sempre nello SQL Editor impostate la password del collegamento per PowerSync:
   ```sql
   alter role powersync_role with password 'UNA-PASSWORD-LUNGA-E-CASUALE';
   ```
4. Da **Project Settings → API Keys** copiate l'URL del progetto, la chiave **publishable** e la chiave **secret**.

**PowerSync (sincronizzazione offline)**
1. Create un progetto con un'istanza e collegatela con **Database Connection → Connect Supabase** (oppure a mano con
   l'utente `powersync_role`).
2. In **Client Auth** attivate **Use Supabase Auth** e in **JWT Audience** aggiungete `authenticated` (senza, gli accessi
   falliscono con `PSYNC_S2105 Unexpected "aud" claim value`). Poi **Save and Deploy**.
3. In **Sync Streams** incollate `powersync/sync-streams.yaml`, **Validate** e **Deploy**.
4. Copiate l'URL dell'istanza.

> Il piano gratuito di PowerSync **si disattiva dopo 7 giorni senza uso**: l'app resta ferma su «Primo allineamento
> con il cloud in corso…». Si riattiva ripubblicando i Sync Streams dal pannello (o con `node scripts/cloud.mjs stream`),
> senza perdere dati.

**File con i collegamenti**: partendo da `.env.example` create `.env.local` (letto dall'app) e `.env.prova` (letto solo
da script e test, contiene la chiave secret).

**Funzione per creare gli utenti**
```powershell
npx supabase login
npx supabase functions deploy crea-utente --project-ref IL-VOSTRO-PROJECT-REF --use-api --no-verify-jwt
```

**Dati di prova**
```powershell
npm run prepara-prova
```
Crea due strutture inventate (ALFA, BETA) con reparti, categorie, circa 190 articoli, il vostro utente amministratore e
un utente per ogni ruolo (`economo.alfa@example.com`, `magazziniere.alfa@example.com`, …). Si può rilanciare senza
creare doppioni. `npm run prova-movimenti` aggiunge 30 giorni di presenze e movimenti.

### 3. Avviare l'app

```powershell
npm run dev
```
e aprite http://localhost:5173. Su Windows basta un doppio clic su `avvia-app.cmd`.

### Test automatici

| Comando | Cosa prova |
|---|---|
| `npm test` | Calcoli, formati, regole di business; con `.env.prova` anche il database (FIFO sul server, separazione tra strutture) |
| `npm run test:offline` | Il programma nel browser: lavoro senza rete, documenti, fatture, stampe, tabelle |
| `npm run build` | Controllo dei tipi e costruzione dell'app |

### Cartelle

| Cartella | Contenuto |
|---|---|
| `src/` | L'app (pagine in `src/pages`, logica in `src/lib`, testi della guida e del manuale in `src/lib/aiuto`) |
| `supabase/migrations/` | Struttura del database, regole di accesso, calcolo FIFO/FEFO, registro delle modifiche |
| `supabase/functions/` | Funzioni server (creazione degli utenti) |
| `powersync/` | Regole di sincronizzazione |
| `scripts/` | Dati di prova e strumenti per l'ambiente di prova |
| `tests/` | Test automatici |
| `docs/` | Requisiti, piani, decisioni, roadmap |

---

## Partecipare

Il progetto cerca **economi, magazzinieri, food & beverage manager e direttori** quanto programmatori: chi conosce il
lavoro sa quali regole mancano.

- 💬 **Domande e idee**: [Discussioni](https://github.com/Tattanu/gestionale-economato/discussions)
- 🐞 **Un errore o una proposta**: [segnalazione guidata](https://github.com/Tattanu/gestionale-economato/issues/new/choose),
  anche senza conoscere il codice
- 🛠️ **Codice, traduzioni, documentazione**: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- 🔒 **Un problema di sicurezza**: in privato, come spiegato in [`SECURITY.md`](SECURITY.md)

Chi partecipa si impegna a rispettare il [codice di condotta](CODE_OF_CONDUCT.md).

## Autore

Ideato e sviluppato da **Sebastiano Loi**, economo di strutture alberghiere, che ha deciso ogni regola del programma.
Il codice è stato scritto con l'aiuto di [Claude Code](https://claude.com/claude-code), l'assistente di programmazione
di Anthropic: per questo `CLAUDE.md` e il registro delle decisioni sono così dettagliati, e sono il punto di partenza
migliore anche per chi contribuisce.

## Licenza

Copyright © 2026 Sebastiano Loi e chi ha contribuito.

Software libero distribuito con licenza **GNU Affero General Public License, versione 3 o successiva** (AGPL-3.0-or-later):
potete usarlo, studiarlo, modificarlo e ridistribuirlo. Se lo modificate e lo mettete a disposizione di altri, anche solo
via rete, dovete rendere disponibile il codice delle vostre modifiche con la stessa licenza. Il programma è fornito
**senza alcuna garanzia**. Testo completo: [`LICENSE`](LICENSE).
