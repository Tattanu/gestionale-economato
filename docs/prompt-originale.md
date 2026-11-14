# Requisiti iniziali — Gestionale economato multi-struttura

> Questo è il testo con cui l'autore, economo di professione, ha chiesto a Claude Code (assistente di programmazione)
> di progettare e scrivere il programma. È conservato come documento dei requisiti: regole, glossario e test di
> accettazione valgono ancora. Le scelte prese dopo sono in `docs/DECISIONI.md`.

> Copia tutto il testo sotto la riga in una nuova sessione di Claude Code, aperta in una cartella vuota dedicata al progetto (es. `C:\Progetti\app-economato`).

---

## 1. Chi sono e cosa ti chiedo

Sono l'economo di strutture turistiche stagionali che fanno parte di un gruppo alberghiero con più strutture. Non sono un programmatore: conosco a fondo il lavoro di economato (acquisti, magazzino, budget del costo pasto), ma non il codice.

Voglio che tu progetti e sviluppi **un gestionale di economato** che:

- si usa **dal browser**, anche da tablet;
- funziona **anche senza connessione internet** (in locale) e, quando la connessione torna, **sincronizza da solo il database nel cloud**;
- serve **tutte le strutture del gruppo**, ognuna con i suoi dati, con un'anagrafica articoli unica per tutte;
- controlla ogni giorno il **budget** con le regole descritte sotto.

### Come devi lavorare con me

1. **Rispondi sempre in italiano**, in modo conciso: prima il punto principale, poi i dettagli. Spiega ogni sigla o termine tecnico la prima volta che lo usi.
2. **Prima di scrivere codice** produci un piano: architettura, modello dati, elenco delle fasi. Aspetta la mia approvazione.
3. Quando hai un dubbio o una scelta che spetta a me, **fammi domande a scelta multipla con la possibilità di una risposta libera**. Non inventare regole di business: se una regola non è scritta qui, chiedi.
4. Lavora **per fasi piccole e verificabili** (sezione 9). Alla fine di ogni fase: cosa hai fatto, come lo provo io (passi concreti), cosa resta aperto.
5. Crea e tieni aggiornato nel progetto un file `CLAUDE.md` con le regole di business di questo prompt e le decisioni prese, e un `README.md` in italiano con le istruzioni per avviare il programma su **Windows**.
6. Usa git con commit piccoli e messaggi chiari in italiano.
7. **Mai cancellare dati**: nessuna cancellazione fisica di movimenti, documenti o articoli. Si annulla, si storna o si disattiva, e resta lo storico.

---

## 2. Architettura richiesta

Requisiti vincolanti:

| Requisito | Dettaglio |
|---|---|
| Interfaccia | Applicazione web nel browser, utilizzabile da PC e tablet Android; installabile come PWA (Progressive Web App, cioè un sito che si installa come un'app) |
| Lavoro senza connessione (offline) | Ogni operazione di magazzino si salva prima in un database locale nel browser; l'interfaccia non deve mai bloccarsi per mancanza di rete |
| Sincronizzazione | Alla riconnessione le modifiche locali salgono nel cloud e quelle degli altri utenti scendono, senza intervento dell'utente; stato della sincronizzazione sempre visibile (es. "3 operazioni in attesa di invio") |
| Conflitti | Strategia esplicita e documentata. I movimenti di magazzino sono documenti che si aggiungono e non si sovrascrivono, quindi i conflitti riguardano soprattutto anagrafiche e impostazioni: proponimi una regola (es. vince l'ultima modifica, con registro) |
| Multi-struttura | Ogni struttura vede e modifica solo i propri dati; la direzione vede tutte le strutture. Separazione garantita lato database, non solo nell'interfaccia |
| Utenti e ruoli | Economo (tutto sulla propria struttura, crea le utenze del proprio personale), Magazziniere (movimenti di magazzino), Direzione (consultazione di tutte le strutture), Amministratore di gruppo (anagrafica unica, strutture, utenti) |
| Importi | Tutti gli importi gestiti senza errori di arrotondamento (centesimi interi o tipo decimale, **mai** numeri a virgola mobile); visualizzazione all'italiana: 1.234,56 € |
| Date | Fuso orario Europe/Rome, formato GG/MM/AAAA |
| Registro modifiche | Ogni creazione o modifica di un documento registra autore, data e ora |

**Stack suggerito** (puoi proporre un'alternativa, ma motivala e chiedimi conferma prima di procedere):

- Frontend: TypeScript + React (o SvelteKit) con Vite, come PWA.
- Database cloud: PostgreSQL gestito, ad esempio Supabase (include autenticazione e regole di accesso per riga, RLS = Row Level Security).
- Sincronizzazione offline: un motore di sincronizzazione che tenga una copia SQLite locale nel browser e la allinei con Postgres, ad esempio PowerSync, che ha un'integrazione documentata con Supabase ([PowerSync + Supabase](https://docs.powersync.com/integrations/supabase)). Valuta tu costi, licenza e alternative (es. ElectricSQL, o una coda di invio scritta da te) e presentami il confronto.
- Generazione PDF per report e cartellini; esportazione Excel (.xlsx).

Voglio poterlo provare prima in locale sul mio PC Windows, con un ambiente di prova, e poi collegarlo al cloud.

---

## 3. Glossario del dominio

| Termine | Significato |
|---|---|
| Struttura | Un villaggio/hotel del gruppo. Ognuna ha i suoi magazzini, budget e presenze |
| Economato | L'ufficio che acquista, riceve e distribuisce la merce della struttura |
| Magazzino centrale | Il magazzino dell'economato: uno per struttura, **non suddiviso in locazioni**. Riceve tutte le fatture e tutta la merce |
| Magazzino di reparto | Magazzino del reparto che riceve merce dal centrale: cucina, pasticceria, sala, mensa del personale, ogni punto bar, frigobar, animazione |
| Documento di spostamento interno | Il documento con cui la merce passa dal centrale a un reparto; è l'unico modo in cui la merce esce dal centrale verso i reparti |
| Arrangiamento (trattamento) | La formula di soggiorno dell'ospite: BB (pernottamento e colazione), HB (mezza pensione: colazione e cena), FB (pensione completa: colazione, pranzo, cena), AI (All Inclusive: pensione completa più consumazioni al bar) |
| Presenze | Numero di ospiti presenti in un giorno, per arrangiamento |
| Gestionale alberghiero (PMS) | Il programma di prenotazioni e ricevimento della struttura, da cui si ricavano le presenze |
| FatturaPA | Il formato XML della fattura elettronica italiana, che transita dallo SdI (Sistema di Interscambio dell'Agenzia delle Entrate) |
| DDT | Documento di trasporto che accompagna la merce alla consegna |
| FIFO / FEFO | First In First Out / First Expired First Out: esce e si valorizza prima la merce entrata prima / quella che scade prima |

---

## 4. Regole di business (vincolanti)

### 4.1 I budget

Ogni budget ha un **importo unitario fissato a inizio stagione per ogni struttura, che non cambia durante la stagione**. Cambia la base su cui si moltiplica:

| Budget | Base di calcolo | Formula del budget del giorno |
|---|---|---|
| Colazione | Presenze a colazione | presenze colazione × € per colazione |
| Pranzo | Presenze a pranzo | presenze pranzo × € per pranzo |
| Cena | Presenze a cena | presenze cena × € per cena |
| AI bar | Presenze All Inclusive | presenze AI × € per presenza AI |
| Frigobar | Presenze totali | presenze totali × € per presenza |
| Animazione | Presenze totali | presenze totali × € per presenza |
| Materiale di consumo | Presenze totali | presenze totali × € per presenza |
| Pre-apertura (forfait) | Nessuna: importo fisso | Importo e periodo comunicati dall'azienda |

- **Budget costo pasto del giorno** = budget colazione + budget pranzo + budget cena. **Mai** presenze del giorno × somma dei tre importi.
- **Presenze per pasto** ricavate dagli arrangiamenti: colazione = BB + HB + FB + AI (cioè tutti); pranzo = FB + AI; cena = HB + FB + AI.
- **Presenze totali** = presenze a colazione (la colazione spetta a tutti).
- L'amministratore deve poter **creare nuovi budget** scegliendo nome, importo unitario e base di calcolo (presenze di un pasto, presenze totali, presenze AI, oppure forfait).
- **Mensa del personale**: i suoi consumi rientrano nel budget del costo pasto, **senza aggiungere presenze**. Nel trasferimento alla mensa si indica il pasto a cui si riferisce.
- **Forfait di pre-apertura**: prima dell'apertura non ci sono ospiti; l'azienda assegna un importo fisso per un periodo (es. 4.000 € per un mese per 20 persone). Il programma mostra speso progressivo, residuo, disponibilità giornaliera residua e proiezione a fine periodo. All'apertura il forfait si chiude e partono i budget a presenza.

### 4.2 Lo "speso"

- **Trasferito = consumato.** La merce trasferita dal magazzino centrale a un reparto si considera consumata nel giorno del trasferimento, al suo valore FIFO o FEFO, e va nello speso del budget indicato come destinazione. Vale per cucina, pasticceria, sala, mensa, frigobar, animazione e merce All Inclusive dei bar.
- **Non vale** per la merce destinata alla vendita diretta dei bar: non entra in nessun budget. Per ora gestiscila solo come trasferimento al bar, con destinazione "vendita diretta", fuori dai budget.
- **Destinazione obbligatoria** su ogni riga di trasferimento: colazione, pranzo, cena, AI bar, frigobar, animazione, vendita diretta bar, pre-apertura. Un documento può avere righe con destinazioni diverse.
- **Materiale di consumo** (buste dell'umido, buste per pranzi al sacco, tovaglioli, prodotti per le pulizie): **non passa dai magazzini di reparto**. Dal magazzino centrale si scarica direttamente sul budget materiale di consumo, anche se fisicamente finisce in cucina o in sala. Il momento dello scarico è un'impostazione per struttura: (a) al carico della fattura, senza giacenza; oppure (b) all'uscita dall'economato.
- I magazzini di reparto hanno **giacenza e inventario solo informativi**: il budget conta sempre il trasferito.

### 4.3 Valorizzazione FIFO / FEFO

- Ogni carico crea un **lotto di prezzo** (quantità, costo unitario da fattura, data di entrata, scadenza se nota).
- Ogni scarico consuma i lotti in ordine FIFO (o FEFO, impostabile) e si valorizza al costo dei lotti effettivamente usciti.
- Gestire unità di acquisto e unità di uscita: ogni articolo ha un fattore di conversione (es. 1 confezione = 24 pezzi). Il programma deve sapere sempre in quale unità è espressa una quantità.

### 4.4 Report giornaliero

Generato automaticamente ogni giorno per struttura, consultabile anche per periodo:

- per ogni budget: presenze di riferimento, budget €, speso €, € effettivo per presenza, budget € per presenza, scostamento € e %;
- totale costo pasto (somma colazione + pranzo + cena);
- progressivi di settimana, mese e stagione; andamento degli ultimi 7 giorni; proiezione a fine stagione al ritmo attuale;
- dettaglio dello speso per reparto, categoria merceologica e articoli che pesano di più;
- **medie di periodo sempre ponderate**: totale speso diviso totale presenze, mai media semplice dei valori giornalieri;
- segnalazione dei giorni anomali: presenze senza trasferimenti, o trasferimenti senza presenze;
- vista per singola struttura e vista di gruppo; esportazione PDF ed Excel.

---

## 5. Moduli funzionali

### M1 — Anagrafiche
- Strutture, utenti e ruoli.
- **Anagrafica articoli unica per tutto il gruppo**: codice interno, descrizione standard, categoria merceologica, unità di misura di acquisto e di uscita con fattore di conversione, flag "materiale di consumo", allergeni (sezione M6), stato attivo/disattivo.
- Fornitori; tabella di corrispondenza **codice articolo del fornitore → articolo interno**, creata una volta e poi riusata.
- Reparti per struttura; budget per struttura (sezione 4.1).

### M2 — Presenze
- **Prima versione**: import di un file esportato dal gestionale alberghiero (CSV o Excel), con una schermata per associare le colonne (data, arrangiamento, numero ospiti) la prima volta e ricordare l'associazione.
- Il programma ricava presenze per pasto, totali e AI (sezione 4.1).
- **Versione successiva**: collegamento automatico al gestionale alberghiero, se espone un'interfaccia; prepara il codice in modo che l'import sia sostituibile.
- Correzione manuale possibile solo all'economo, con registro.

### M3 — Fatture e carichi
- **Prima versione**: caricamento di file XML FatturaPA, anche firmati (.p7m) o in archivio .zip, singoli o multipli.
- Lettura delle righe della fattura (codice articolo, descrizione, quantità, unità di misura, prezzo unitario, sconti, importo, aliquota IVA, riferimenti DDT), di note di credito e fatture differite. Verifica sulle specifiche tecniche FatturaPA ufficiali dell'Agenzia delle Entrate (versione 1.9 in vigore dal 1° aprile 2025, [Sovos – aggiornamento schema](https://sovos.com/regulatory-updates/vat/italy-e-invoicing-schema-update/)): scarica tu lo schema XSD ufficiale e usalo nei test.
- Flusso: import → abbinamento automatico di ogni riga all'articolo interno → proposta di carico con quantità convertite → l'economo controlla solo le righe segnalate → conferma → carico del magazzino centrale al costo di fattura. Il carico deve tornare al centesimo con la fattura.
- Anomalie da segnalare: codice fornitore mai visto (abbina o crea articolo); prezzo fuori listino oltre una soglia impostabile (es. ±2%); quantità diversa dal DDT; possibile fattura doppia (stesso fornitore, numero, importo), da bloccare; righe non di magazzino (trasporto, contributi, sconti, abbuoni) da imputare al costo della fattura senza creare articoli.
- **Carico provvisorio da DDT** prima dell'arrivo della fattura, poi abbinato in automatico alla fattura, con evidenza delle differenze.
- Note di credito abbinate alla fattura e alle righe di reso.
- Storico prezzi per articolo e fornitore.
- **Versione successiva**: acquisizione automatica dal cassetto fiscale o dallo SdI (tramite intermediario o canale accreditato). Valuta le possibilità e presentamele; non implementarla senza mia conferma.

### M4 — Magazzino
- **Documento di spostamento interno** (centrale → reparto), numerato per struttura e anno, compilato da magazzinieri ed economo con le quantità **realmente uscite**: data, reparto, righe con articolo, quantità e destinazione, chi consegna e chi riceve. Scarica il centrale (FIFO/FEFO) e carica il reparto.
- Le richieste dei reparti **non passano dal programma** (si fanno su moduli cartacei): non serve un modulo richieste.
- Correzioni del documento solo da economo e magazzinieri, con registro di autore, data e ora.
- **Resi** gestiti solo dall'economato: reparto → centrale con documento interno; centrale → fornitore con documento di reso. La nota di credito attesa resta in evidenza finché non arriva.
- Scarico diretto del materiale di consumo (sezione 4.2).
- Inventari: completo nel centrale, con giacenza teorica e differenza inventariale valorizzata; solo informativo nei reparti.
- Schermate pensate per il tablet: pulsanti grandi, ricerca articolo veloce per codice o descrizione; lettore di codici a barre opzionale.

### M5 — Report e cruscotto
Report giornaliero e di periodo (sezione 4.4), cruscotto di gruppo, esportazioni PDF ed Excel.

### M6 — Allergeni e cartellini del buffet
- Per ogni articolo, quali dei **14 allergeni** dell'Allegato II del Reg. (UE) 1169/2011 contiene ([testo dell'Allegato II](https://www.legislation.gov.uk/eur/2011/1169/annex/II)).
- Ricette collegate agli articoli: gli allergeni del piatto si calcolano dagli ingredienti.
- **Libro allergeni in tempo reale**, basato sugli articoli effettivamente in casa: se un prodotto viene sostituito con un altro di marca o fornitore diverso, i piatti che lo usano si aggiornano e il cambio viene segnalato a economo e chef.
- **Cartellini del buffet** generati dalla ricetta: solo nome del piatto e allergeni, **senza lotti né scadenze**; modello grafico personalizzabile da noi (logo, colori, caratteri, simboli degli allergeni, formato di stampa); stampa per giorno e servizio.

### M7 — Tracciabilità (solo predisposizione)
Registra lotto e scadenza al carico, dove disponibili, e collegali ai movimenti. Nessuna funzione avanzata per ora: il dettaglio verrà definito più avanti.

---

## 6. Casi di prova obbligatori

Trasformali in **test automatici**: devono passare tutti. Gli importi sono inventati.

**T1 — Budget costo pasto da arrangiamenti.** Ospiti: 60 BB, 140 HB, 80 FB, 120 AI (totale 400). Importi: colazione 2,00 €, pranzo 3,00 €, cena 4,00 €.
Atteso: presenze colazione 400, pranzo 200, cena 340; budget 800,00 + 600,00 + 1.360,00 = **2.760,00 €**. Il calcolo sbagliato (400 × 9,00 = 3.600,00 €) non deve mai comparire.

**T2 — Budget AI bar.** 120 presenze AI × 3,00 € = **360,00 €**.

**T3 — Budget dei servizi** su 400 presenze totali: frigobar 0,15 € → **60,00 €**; animazione 0,05 € → **20,00 €**; materiale di consumo 0,10 € → **40,00 €**. Con 1.000 presenze e 0,10 € → **100,00 €**.

**T4 — Report giornaliero.** Speso: colazione 760,00; pranzo 650,00; cena 1.428,00; AI bar 342,00; frigobar 64,00; animazione 16,00; materiale di consumo 36,00.
Atteso: € per presenza 1,90 / 3,25 / 4,20 / 2,85 / 0,16 / 0,04 / 0,09; scostamenti −40,00 / +50,00 / +68,00 / −18,00 / +4,00 / −4,00 / −4,00; totale costo pasto: budget 2.760,00, speso 2.838,00, scostamento **+78,00**.

**T5 — FIFO.** Lotto A: 10 kg a 5,00 €/kg (entrato per primo); lotto B: 10 kg a 5,50 €/kg. Trasferimento di 12 kg.
Atteso: scarico **61,00 €** (10 × 5,00 + 2 × 5,50); restano 8 kg del lotto B a 5,50 €/kg.

**T6 — Forfait di pre-apertura.** Budget 4.000,00 € per 30 giorni; speso 1.800,00 € dopo 12 giorni.
Atteso: media 150,00 €/giorno; residuo 2.200,00 €; disponibile 122,22 €/giorno per i 18 giorni restanti; proiezione 4.500,00 € (+500,00 €).

**T7 — Media ponderata.** Giorno 1: 100 presenze, speso 300,00 €; giorno 2: 300 presenze, speso 600,00 €.
Atteso: media di periodo **2,25 €** (900 / 400), non 2,50 € (media semplice di 3,00 e 2,00).

**T8 — Prezzo fuori listino.** Listino 4,00 €, fattura 4,30 €, soglia ±2%: riga segnalata con scostamento **+7,5%**.

**T9 — Materiale di consumo.** Carico di un cartone di buste dell'umido da 15,00 €. Con l'impostazione (a), i 15,00 € vanno sul budget materiale di consumo del giorno di carico e la giacenza resta 0. Con l'impostazione (b), restano in giacenza e vanno sul budget del giorno di uscita. In nessun caso entrano nel costo pasto.

**T10 — Mensa del personale.** Un trasferimento alla mensa con destinazione "pranzo" aumenta lo speso del pranzo e **non** cambia le presenze del pranzo.

**T11 — Offline.** Senza rete si crea un documento di spostamento; al ritorno della rete il documento arriva nel cloud una sola volta, senza duplicati, ed è visibile su un altro dispositivo della stessa struttura.

**T12 — Separazione tra strutture.** Un economo della struttura A non può leggere né modificare dati della struttura B, nemmeno chiamando direttamente il database.

---

## 7. Fuori ambito per ora

- Gestione della vendita diretta dei bar (venduto in cassa, margini).
- Tracciabilità avanzata e richiami di prodotto.
- Ordini ai fornitori.
- Acquisizione automatica delle fatture dal cassetto fiscale (solo valutazione, sezione M3).

---

## 8. Requisiti non funzionali

- **Interfaccia** in italiano, semplice, leggibile su tablet; nessun testo che va a capo una parola per riga sugli schermi stretti (verifica a larghezza telefono e tablet).
- **Stampa** in bianco e nero: nessuna informazione affidata solo al colore.
- **Prestazioni**: ricerca articolo istantanea anche con migliaia di articoli, offline.
- **Backup** del database cloud ed esportazione completa dei dati in formato aperto (CSV/Excel).
- **Sicurezza**: password e chiavi mai nel codice; accesso con utente personale.
- **Dati di prova**: crea un set di dati inventati (2 strutture, ~200 articoli, 30 giorni di presenze e movimenti) per provare tutto senza dati reali.

---

## 9. Fasi di sviluppo

Non passare alla fase successiva senza la mia approvazione.

| Fase | Contenuto | Come la verifico |
|---|---|---|
| 0 | Piano: confronto tra architetture e stack (con costi mensili stimati del cloud per 2 e per 10 strutture), modello dati, schema della sincronizzazione | Leggo e approvo il piano |
| 1 | Progetto base, login, ruoli, strutture, anagrafica articoli, funzionamento offline + sincronizzazione minima | Creo un articolo offline, riconnetto, lo vedo su un secondo browser (T11, T12) |
| 2 | Budget, presenze (import da file), trasferimenti, FIFO/FEFO, report giornaliero | Passano T1–T7, T9, T10; ho il report su dati di prova |
| 3 | Import fatture XML, abbinamento, anomalie, carico DDT, note di credito | Carico fatture di prova; passa T8; il carico torna al centesimo |
| 4 | Resi, inventari, forfait di pre-apertura, esportazioni PDF/Excel | Flusso completo di reso e inventario |
| 5 | Allergeni, ricette, libro allergeni, cartellini del buffet | Cambio la marca di un ingrediente e vedo aggiornarsi piatti e cartellini |
| 6 | Messa in cloud, backup, guida d'uso in italiano per economi e magazzinieri | Uso il programma da tablet in magazzino |

Inizia dalla **Fase 0**: prima di proporre il piano fammi le domande necessarie, a scelta multipla.
