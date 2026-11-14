# Piano della Fase 3 — Fatture e carichi

Stato: **proposta del 14/10/2026, approvata il 15/10/2026**. Nessun codice si scrive prima dell'approvazione.
Fonti: `docs/prompt-originale.md` (M3, T8), `docs/piano-fase-0.md` (modello dati), decisioni del 13 e 14/10/2026 in `CLAUDE.md`.

## 1. Cosa si potrà fare alla fine della fase

1. **Importare le fatture elettroniche** (FatturaPA, il formato XML dello SdI): file `.xml`, firmati `.p7m`, archivi `.zip`, anche molti insieme.
2. Vedere la fattura **letta riga per riga**: codice e descrizione del fornitore, quantità, unità, prezzo, sconti, importo, IVA, DDT collegati.
3. **Abbinamento automatico** di ogni riga all'articolo interno; gli **articoli nuovi** si approvano uno per uno (economo o magazziniere) e solo dopo si carica la fattura.
4. **Anomalie** in evidenza: articolo nuovo, prezzo fuori listino oltre la soglia (T8), quantità diversa dal DDT, fattura doppia (bloccata), righe non di magazzino.
5. **Carico del magazzino centrale** al costo della fattura, **senza IVA**, che torna al centesimo.
6. **Carico da DDT** (merce arrivata senza fattura), poi abbinato alla fattura con le differenze in evidenza (regola D2).
7. **Note di credito** di solo prezzo come **abbuono sul costo**, con ricalcolo dello speso.
8. **Listini** da file Excel/CSV del fornitore e **storico prezzi** per articolo e fornitore.

## 2. Regole decise (riassunto, il testo completo è in `CLAUDE.md`)

| Tema | Regola |
|---|---|
| Chi lavora le fatture | Economo e magazziniere della struttura: importano, approvano gli articoli nuovi, caricano |
| Codice articolo nuovo | Codice prodotto del fornitore + `-` + **sigla** del fornitore (es. `633028-MAR`) |
| Sigla del fornitore | Proposta dalle prime 3 lettere del nome saltando forme e punteggiatura (F.lli, S.r.l., Soc.…); confermata o cambiata la prima volta, poi fissa; **unica** tra i fornitori |
| Articoli a mano | Restano possibili per amministratore ed economo, con codice libero |
| IVA | Fuori dal magazzino e dai budget: si carica l'imponibile |
| Righe non di magazzino | Costo a parte della fattura, fuori da giacenze e budget |
| Quadratura | Righe di merce + righe non di magazzino = imponibile della fattura, al centesimo |
| Prezzo di riferimento | Listino; se l'articolo non è a listino, ultimo prezzo pagato a quel fornitore. Soglia per struttura (default ±2%) |
| Note di credito di prezzo | Abbuono sul costo dei lotti della fattura collegata; lo speso si ricalcola |

## 3. Come funziona (il percorso di una fattura)

```
file .xml / .p7m / .zip ──► lettura nel browser (anche senza rete) ──► controllo doppioni
        ──► abbinamento righe ──► [articoli nuovi: approvazione uno per uno]
        ──► anomalie da guardare ──► conferma ──► documento «carico da fattura» ──► FIFO sul server
```

- **Lettura**: avviene sul dispositivo, quindi funziona anche offline. Dal `.p7m` si estrae l'XML contenuto; la **firma digitale non viene verificata** (la verifica legale la fa già lo SdI).
- **Fattura doppia**: bloccata se esiste già lo stesso file (impronta digitale del contenuto) oppure stesso fornitore + numero + data + totale.
- **Abbinamento**: si cerca la coppia (fornitore, codice prodotto) nella tabella delle corrispondenze. Trovata la prima volta, si ricorda per sempre.
- **Unità**: per un articolo nuovo l'unità di acquisto è quella della fattura (es. `CT`); unità di uscita e fattore di conversione li indica l'operatore all'approvazione. Il server converte sempre in unità di uscita, come già oggi.
- **Carico**: a conferma nasce un documento di tipo «carico da fattura», numerato dal server; ogni riga di merce crea un lotto al costo netto. Da lì FIFO/FEFO, giacenze e report funzionano come nella Fase 2.
- **DDT**: il magazziniere registra il «carico da DDT» con quantità e senza prezzo (valore provvisorio all'ultimo costo noto). Quando arriva la fattura che cita quel DDT, le righe si abbinano, il prezzo vero sostituisce quello provvisorio, lo speso dei giorni passati si ricalcola e le differenze (prezzo e quantità) si mostrano.
- **Nota di credito di prezzo**: si abbina alla fattura citata e alle sue righe; il costo del lotto scende dell'importo dell'abbuono, il server ricalcola le uscite già fatte da quel lotto e segnala le differenze.

## 4. Modello dati (nuove tabelle e modifiche)

| Tabella | Contenuto |
|---|---|
| `fornitori` | ragione sociale, partita IVA, codice fiscale, **sigla** (unica), attivo — gruppo |
| `codici_fornitore` | fornitore, codice prodotto, articolo interno, fattore di conversione proprio del fornitore — gruppo |
| `fatture` | struttura, fornitore, tipo (fattura, nota di credito, differita), numero, data, imponibile, IVA, totale, impronta del file, stato (in lavorazione, caricata, annullata), fattura collegata (per le note di credito), documento di carico |
| `righe_fattura` | fattura, numero riga, codice e descrizione del fornitore, quantità, unità, prezzo unitario (fino a 8 decimali), sconti, importo, aliquota IVA, DDT di riferimento, tipo (merce / non di magazzino), articolo abbinato, anomalie |
| `fatture_file` | il file XML originale, conservato nel cloud; si invia dal dispositivo ma **non si riscarica** sugli altri (pesa e serve solo come archivio) |
| `listini`, `righe_listino` | fornitore, validità, codice prodotto, articolo, prezzo — gruppo |
| `mappature_listino` | per fornitore, l'associazione delle colonne del suo file |
| `documenti` (modifica) | nuovi tipi: «carico da fattura», «carico da DDT», «abbuono» (nota di credito di prezzo) |
| `strutture` (modifica) | soglia del prezzo fuori listino (default 2%) |

Ogni nuova tabella segue le regole già in uso: UUID creato sul dispositivo, trigger comuni (autore e ora dal server, registro modifiche), **nessuna cancellazione**, RLS (regole di accesso per riga nel database) per struttura, stream di sincronizzazione.

## 5. Sotto-fasi (ognuna si prova e si approva prima della successiva)

| | Contenuto | Come la provi tu |
|---|---|---|
| **3a** | Fornitori con sigla; import di `.xml`, `.p7m`, `.zip`; lettura e anteprima della fattura; blocco dei doppioni; archivio del file | Importi le fatture di prova, controlli che righe e totali coincidano con il PDF di cortesia; reimporti la stessa fattura e viene bloccata |
| **3b** | Abbinamento, approvazione degli articoli nuovi, righe non di magazzino, carico al centesimo, numerazione | Carichi una fattura con articoli nuovi: li approvi, la carichi, vedi giacenze e costi nel Magazzino; i totali tornano al centesimo |
| **3c** | Listini da Excel/CSV, prezzo di riferimento, anomalia fuori listino (T8), storico prezzi | Importi un listino; una fattura con prezzo +7,5% viene segnalata |
| **3d** | Carico da DDT e abbinamento alla fattura (D2), anomalia quantità diversa | Registri un DDT, scarichi merce, poi importi la fattura: lo speso cambia e le differenze sono elencate |
| **3e** | Note di credito di prezzo come abbuono sul costo | Importi una nota di credito: il costo e lo speso scendono dell'abbuono |
| **3f** | *(aggiunta il 15/10/2026)* DDT di **reso** al fornitore e di **distruzione** motivata: scaricano il magazzino; reso al costo della fattura (modificabile), poi abbinato alla nota di credito che ne corregge il valore; distruzione su «Perdite e distruzioni» o su un budget scelto | Fai un reso, importi la nota di credito: il reso si chiude con il valore della nota. Fai una distruzione e la ritrovi nel report |

**Subito dopo la 3b** *(aggiunta il 15/10/2026, richiesta dell'utente)*: **pagina principale guidata** — si apre sempre dopo l'accesso, maxi tasti per ruolo raggruppati in macroaree, percorsi assistiti per il lavoro quotidiano (es. magazziniere: spostamento verso i reparti, fatture da caricare). Prima versione con le funzioni esistenti; ogni fase successiva aggiunge i suoi tasti (inventario, resi…).

**Fuori sequenza, subito dopo l'approvazione della 3a** *(aggiunta il 15/10/2026)*: **stampa del documento in PDF** (testata, corpo, piede, totali, aliquote) per ogni documento, con i dati societari di ogni struttura.

## 6. Test automatici

- **T8**: listino 4,00 €, fattura 4,30 €, soglia ±2% → riga segnalata con **+7,5%**.
- **Fatture di prova inventate** (4 fornitori inventati, decine di righe, sconti a cascata, righe di trasporto, IVA miste 4/10/22%, DDT, nota di credito) **validate con lo schema XSD ufficiale FatturaPA 1.9** dell'Agenzia delle Entrate.
- Lettura di `.p7m` e `.zip`; blocco dei doppioni; quadratura al centesimo (anche con prezzi a 8 decimali e sconti).
- Server: carico da fattura → lotti e FIFO; DDT → fattura con ricalcolo dello speso passato; abbuono → costo e speso ridotti; nessuno vede le fatture di un'altra struttura (T12 esteso).
- Browser: import, approvazione articolo nuovo, carico; import senza rete che arriva una volta sola (T11 esteso).

## 7. Cosa serve da te

1. **Applicare la migrazione 3** nell'editor SQL di Supabase e **pubblicare i nuovi stream** su PowerSync (ti preparo i passi esatti, come per la Fase 2).
2. Se puoi, **2-3 fatture vere** di fornitori abituali (anche oscurando prezzi e nomi) e **un listino** in Excel come arriva dal fornitore: servono a verificare che la lettura regga i file reali. Restano sul tuo PC, **non vanno su GitHub**; se preferisci, lavoro solo con fatture inventate.

## 8. Fuori da questa fase

- ~~Resi a fornitore e note di credito per merce resa (Fase 4)~~: anticipati nella 3f (decisione del 15/10/2026). Restano nella Fase 4 i resi dai reparti al centrale.
- Acquisizione automatica dal cassetto fiscale o dallo SdI: solo valutazione, da presentarti a parte.
- Verifica legale della firma digitale dei `.p7m`.

## 9. Altri punti decisi il 14/10/2026

1. Righe di merce **senza codice prodotto** del fornitore: il codice prodotto lo **scrive l'operatore** all'approvazione; il programma aggiunge «-sigla» e ricorda l'abbinamento per descrizione per le fatture successive.
2. **Listini**: li caricano **economo e amministratore**; il magazziniere li vede ma non li cambia.
3. Righe di merce a **prezzo zero** (omaggi, sconto merce): **entrano in giacenza a costo zero**.
