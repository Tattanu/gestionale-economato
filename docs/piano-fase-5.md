# Piano della Fase 5 — Allergeni, ricette, libro allergeni, cartellini del buffet

Stato: **approvato il 03/12/2026**, con le quantità facoltative nelle ricette; 5d decisa il 05/12/2026 (punto 4-quater); dettaglio della 5b (ricettari) al punto 4-bis, deciso il 03/12/2026 sera. 5a (allergeni dei prodotti, ingredienti, ruoli Chef e Ricevimento, migrazione 21) fatta il 03/12/2026, da provare.
Fonti: `docs/prompt-originale.md` (M6), `docs/piano-fase-0.md` (modello dati), decisioni del 03/12/2026 in
`docs/DECISIONI.md`. Elenco degli allergeni: Allegato II del Regolamento (UE) n. 1169/2011
([EUR-Lex](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32011R1169)).

## 1. Cosa si potrà fare alla fine della fase

1. **Segnare gli allergeni di ogni prodotto** (i 14 dell'Allegato II), presi dalla scheda tecnica del fornitore.
2. **Scrivere le ricette** dei piatti con ingredienti «generici» (es. «Panna da cucina») collegati alle marche usate: gli
   allergeni del piatto si calcolano da soli.
3. **Libro allergeni in tempo reale**: se cambia la marca di un prodotto in magazzino, i piatti che lo usano si aggiornano
   e il cambio viene segnalato a economo e chef.
4. **Stampare i cartellini del buffet** (solo nome del piatto e allergeni, senza lotti né scadenze) con modelli
   personalizzabili, logo e colori della struttura.
5. **Esportare piatti e allergeni** in Excel e CSV per caricarli nei cartellini elettronici di qualsiasi marca.

## 2. Regole decise (03/12/2026)

| Tema | Regola |
|---|---|
| Ingredienti delle ricette | **Gruppi di prodotti equivalenti** («ingredienti»): la ricetta usa l'ingrediente, l'ingrediente raccoglie le marche. Il piatto prende gli allergeni delle marche **presenti in magazzino**; se nessuna è in casa, quelle dell'**ultimo carico** |
| Tracce | «Può contenere tracce di…» vale come **«contiene»**: un solo livello |
| Ruoli | Nuovo ruolo **Chef**: ricette, libro allergeni e cartellini della sua struttura, senza costi né fatture. **L'economo** fa tutto, anche gli allergeni dei prodotti. Una **terza figura** (segretario di ricevimento, assistente alla direzione: nome da decidere, per ora «Ricevimento») prepara libro allergeni e cartellini |
| Cartellini elettronici | Ora **esportazione Excel/CSV** aggiornata in tempo reale; il **collegamento automatico** quando sarà scelta la marca (servono le sue istruzioni tecniche) |
| Cartellino stampato | Preimpostazione **10×5 cm, 10 per A4** (2 colonne × 5 righe) con **segni di taglio**, per i porta-cartellini in plexiglass; misura regolabile in mm |
| Modelli di cartellino | **Preimpostazioni + editor con impostazioni e anteprima dal vivo**: misura, logo (sopra / a sinistra / nessuno), colori, caratteri, lingue da mostrare, allergeni (simbolo + nome, solo simbolo, solo testo), uno o due lati. Alla stampa si sceglie il modello e si possono ritoccare le opzioni |
| Lingue | Nome del piatto in **italiano (obbligatorio) e inglese**; l'amministratore può aggiungere altre lingue. I nomi degli allergeni sono già tradotti |

## 3. Proposte dell'assistente (da confermare con l'approvazione del piano)

- **Prodotto «da verificare»**: un prodotto senza allergeni segnati non vuol dire «senza allergeni». Finché nessuno conferma
  la scheda tecnica il prodotto resta **da verificare**; i piatti che lo usano mostrano «allergeni da verificare» e il
  cartellino non si stampa senza conferma esplicita. Chi conferma e quando resta registrato.
- **Semilavorati**: una ricetta può usare un'altra ricetta (es. il ragù dentro le lasagne); gli allergeni salgono da soli.
- **Quantità nelle ricette facoltative e mai bloccanti** (decisione del 03/12/2026): la ricetta funziona per gli
  allergeni anche con i soli ingredienti; le quantità per porzione si scrivono subito o in un secondo momento, quando c'è
  tempo. Deve restare usabile anche nei momenti di caos. Niente costi in questa fase: il costo del piatto resta un'idea
  per dopo.
- **Simboli degli allergeni disegnati da noi** (14 icone semplici), per non usare immagini con diritti d'autore.
- **Logo e colori** caricati dall'amministratore nelle impostazioni della struttura: non entrano nel codice pubblico.
- **Avvisi di cambio**: quando gli allergeni di un piatto cambiano (nuova marca, scheda corretta), il piatto finisce in «da
  rivedere» per economo e chef con il prima e il dopo; i cartellini già stampati di quel piatto vanno ristampati.

## 4. Sotto-fasi (ognuna provata da Seba prima della successiva)

| Sotto-fase | Contenuto |
|---|---|
| **5a** | Allergeni dei prodotti (14, stato «da verificare»), gruppi di prodotti equivalenti («ingredienti»), ruoli Chef e Ricevimento |
| **5b** | Ricette con ingredienti, quantità facoltative e semilavorati, nomi in più lingue, allergeni calcolati in tempo reale, avvisi di cambio |
| **5c** | Libro allergeni (pagina, PDF ed Excel, data di aggiornamento), piatti del giorno per servizio, esportazione per i cartellini elettronici |
| **5d** | Modelli di cartellino (preimpostazioni, editor, anteprima), logo e colori, stampa PDF con segni di taglio |

Ogni sotto-fase: migrazione in un file nuovo (con copia del database prima), prove unitarie e nel browser, guida rapida,
Manuale (capitolo e Novità), ricerca, commit.

## 4-bis. Dettaglio della 5b (decisioni del 03/12/2026, sera)

| Blocco | Contenuto |
|---|---|
| **5b-1** | Ricettari per struttura e stagione; categorie dei piatti (elenco modificabile); ricette con nome in italiano (obbligatorio), inglese e altre lingue, categoria, ingredienti con quantità e unità **facoltative**, semilavorati (una ricetta dentro un'altra dello stesso ricettario), allergeni calcolati dal vivo + allergeni aggiunti a mano con nota; permesso «Può scrivere le ricette» per il ricevimento; dati «marche in casa» per struttura senza costi (quantità > 0 e data dell'ultimo carico), che arrivano anche a chef e ricevimento |
| **5b-2** | Ricettario comune (tutte le strutture e tutti gli anni, con struttura e anno di provenienza); importare singole ricette o un ricettario intero con l'elenco a spunte («già c'è» per i doppioni); la copia porta scritto da dove viene |
| **5b-3** | Calcolo degli allergeni anche sul server (fonte certa, aggiornato quando cambiano marche in casa, schede o ricette); **avvisi di cambio** con prima e dopo in «da rivedere» per economo, chef, controllore, ricevimento e direzione («ristampa il cartellino»); domanda di chiusura del ricettario alla data di fine stagione, riapertura da parte dell'economo |

**Come si calcolano gli allergeni di un piatto**: per ogni ingrediente si prendono le marche collegate **presenti nel magazzino della struttura del ricettario**; se nessuna è in casa, quella dell'**ultimo carico**; se nessuna è mai stata caricata, **tutte** le marche collegate (scelta prudente). Si uniscono i loro allergeni, quelli dei semilavorati e quelli aggiunti a mano. Il piatto è **«allergeni da verificare»** se una delle marche usate è da verificare o se un ingrediente non ha marche collegate.

## 4-ter. Dettaglio della 5c (decisioni del 03/12/2026, notte)

| Blocco | Contenuto |
|---|---|
| **5c-1** | **Libro allergeni completo**: griglia piatti × 14 allergeni per categoria, ricettario dell'anno scelto, data dell'ultimo cambio, piatti «da verificare» segnalati in rosso; PDF (A4 orizzontale) ed Excel; lingue scelte alla stampa (italiano e inglese di base). Spunta «Solo semilavorato» nelle ricette |
| **5c-2** | **Servizi** (elenco modificabile: Colazione, Pranzo, Cena di base) e **piatti del giorno** per giorno e servizio, con «Copia da…»; **libro del giorno** |
| **5c-3** | **Esportazione per i cartellini elettronici** (Excel e CSV, colonne complete, codice fisso del piatto), dal libro completo o del giorno |

Chi fa cosa: economo, chef e ricevimento (anche senza il permesso delle ricette) compilano i piatti del giorno, stampano ed
esportano; controllore e direzione leggono e stampano.

## 4-quater. Dettaglio della 5d (decisioni del 05/12/2026)

| Tema | Regola |
|---|---|
| Chi fa cosa | **L'amministratore** crea e modifica i modelli e carica **logo e colori, unici per tutto il gruppo**. Tutti quelli che vedono il libro allergeni (economo, chef, ricevimento, controllore, direzione) **stampano** |
| Quali piatti | Dal **libro allergeni** (completo, del giorno o di tutto il giorno) «Stampa i cartellini»: tutti i piatti già spuntati, si tolgono quelli che non servono, copie per piatto |
| Piatti da verificare | Nella scelta partono **senza spunta**, in rosso; spuntarli chiede una conferma esplicita |
| Lati | Nell'editor si sceglie **un lato**, **a tenda** (alto il doppio, piegato a metà, il lato dietro capovolto: si legge dai due lati del buffet) o **fronte e retro** (seconda pagina con le colonne a specchio, per stampanti fronte-retro sul lato lungo) |
| Allergeni | **Numero dell'Allegato II in un cerchio + nome** nelle lingue scelte; nell'editor anche «solo numero» o «solo nome». Nessun allergene: «Nessuno dei 14 allergeni» |
| Editor | Misura in mm (preimpostazione 100×50, 10 per A4; a tenda 4 per A4), logo sopra / a sinistra / nessuno, carattere (tre caratteri standard dei PDF), colori di sfondo, testo e cerchi, bordo, lingue, riga in fondo «Per informazioni sugli allergeni rivolgersi al personale», segni di taglio. **Anteprima dal vivo** con lo stesso calcolo del PDF. Alla stampa si sceglie il modello e si possono ritoccare lingue e segni di taglio |
| Logo | Immagine PNG o JPG ridotta sul dispositivo (lato massimo 600 punti) e salvata nel database: funziona anche senza rete, non entra nel codice pubblico |

Database: migrazione 28, tabelle `modelli_cartellino` (impostazioni in testo JSON) e `impostazioni_gruppo` (logo e colori,
un id fisso per voce); lettura per tutti, scrittura solo dell'amministratore. Pagina nuova «Modelli dei cartellini»
(solo amministratore); stampa in `src/lib/stampa/cartellini.ts`, disegno comune a PDF e anteprima in
`src/lib/cartellini/`.

## 5. Fuori da questa fase

- Collegamento automatico con i cartellini elettronici (dopo la scelta della marca).
- Costo dei piatti dalle ricette.
- Messa in produzione e server proprio (Fase 6).
