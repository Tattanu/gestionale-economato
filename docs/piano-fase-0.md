# Gestionale economato — Piano della Fase 0

> Documento da approvare prima di scrivere codice. Data: 13/10/2026.
> Riferimento: `docs/prompt-originale.md`.

---

## 1. In sintesi

| Scelta | Proposta |
|---|---|
| App | Web app installabile (PWA = sito che si installa come un'app) in **React + TypeScript**, costruita con **Vite** |
| Database cloud | **Supabase** (PostgreSQL gestito + login + RLS, cioè regole di accesso riga per riga), regione UE (Francoforte) |
| Offline e sincronizzazione | **PowerSync**: copia SQLite nel browser, coda di invio automatica, integrazione ufficiale con Supabase |
| Valorizzazione FIFO/FEFO | Calcolata **sul server**, perché più tablet offline scaricano gli stessi lotti; sul tablet compare un valore provvisorio |
| Costo cloud in uso reale | circa **74 $/mese con 2 strutture**, circa **79 $/mese con 10** (dettaglio al § 6) |
| Costo della prova | **0 €** (piani gratuiti, solo dati inventati) |

---

## 2. Decisioni già prese (tue risposte del 13/10/2026)

| # | Tema | Decisione |
|---|---|---|
| 1 | Cartella del codice | Cartella locale fuori da servizi di sincronizzazione dei file (rovinano `.git` e `node_modules`) + copia su **GitHub** |
| 2 | Ambiente di prova | Progetti **gratuiti** Supabase e PowerSync, separati da quelli definitivi, solo dati inventati. Niente Docker (il PC ha 8 GB di RAM) |
| 3 | Strumenti | Installo io Node.js LTS (versione a supporto lungo) e Git con `winget` all'inizio della Fase 1 |
| 4 | Spesa cloud | Quella che serve per avere tutte le funzionalità |
| 5 | Prezzo di riferimento (T8) | **Listino caricato**; se l'articolo non è a listino, l'**ultimo prezzo pagato** a quel fornitore |
| 6 | FIFO / FEFO | **Per articolo**: FIFO di base, FEFO attivabile sui singoli articoli |
| 7 | Correzioni dei documenti di spostamento | **Sempre possibili**, con registro (autore, data, ora, valori prima e dopo); i report si ricalcolano |
| 8 | Prima messa in uso | **2 strutture, circa 5 utenti l'una** |
| 9 | Numerazione documenti | **Numero assegnato dal server** alla sincronizzazione (`2026/0001`, continuo, senza buchi); offline numero provvisorio (`P-7F3A`) |
| 10 | Stagione | **Una stagione l'anno** per struttura: periodo di pre-apertura con forfait, data di apertura, data di chiusura; importi unitari fissi per la stagione |

| 11 | Piano | **Approvato** il 13/10/2026, con D1 e D2 come proposti |
| 12 | Controllori e manager | Nuovo ruolo **Controllore** (controllori e manager): **sola lettura**, sulle strutture che l'amministratore gli assegna (tutte o solo alcune) |
| 13 | Destinazioni (D3) | **Facoltative**: si può spostare merce al reparto senza destinazione. La riga conta nello speso del reparto ma in nessun budget, compare nel report come **«speso non attribuito»** con avviso, e l'economo può attribuirla dopo (con registro). L'elenco delle destinazioni ammesse per reparto è anch'esso facoltativo |

Sul PC al 13/10/2026 mancano Node.js, Git, Docker e WSL.

---

## 3. Confronto dei motori di sincronizzazione

| Criterio | **PowerSync** (consigliato) | ElectricSQL | Coda di invio scritta da me |
|---|---|---|---|
| Copia locale nel browser | SQLite completo, interrogabile anche offline (ricerca istantanea, report provvisori) | Sincronizza "forme" di dati in lettura; la base locale va scelta e integrata a parte | IndexedDB (database del browser) da gestire a mano |
| Scritture offline | **Native**: coda locale persistente, invio automatico alla riconnessione | **Non incluse**: le scritture passano dal proprio backend, la parte offline va costruita a parte | Da scrivere tutta |
| Integrazione Supabase | Documentata ufficialmente; il login Supabase vale anche per PowerSync | Possibile, con più lavoro | Diretta |
| Filtro per struttura | Regole di sincronizzazione lato server: ogni tablet riceve solo la sua struttura + l'anagrafica di gruppo | Sì, per "forma" | Da scrivere |
| Licenza | Librerie client open source (Apache 2.0 / MIT). Servizio: Cloud a pagamento, oppure edizione libera installabile su un proprio server (licenza FSL, cioè utilizzabile liberamente purché non si faccia un servizio concorrente) | Open source (Apache 2.0) | Nessun vincolo |
| Costo | Free 0 $ (si disattiva dopo 1–2 settimane senza uso); **Pro da 49 $/mese** | A consumo: 1 $ per milione di scritture + 2 $ per milione per la sincronizzazione Postgres; Pro 249 $/mese | 0 $ in più |
| Rischio per un non programmatore | **Basso**: parti critiche già fatte e mantenute | Medio: va completato il lato scritture | **Alto**: è la parte più delicata (duplicati, ordine, riprese dopo errori) e resterebbe da mantenere |

**Raccomandazione: PowerSync Cloud.** È l'unico dei tre che copre lettura e scrittura offline già pronte con Supabase. Un'alternativa per risparmiare, da valutare più avanti, è l'edizione libera su un server proprio (circa 5–10 €/mese), ma va mantenuta da qualcuno.

---

## 4. Architettura

```
 TABLET / PC (browser, app installata)                 CLOUD (UE)
┌───────────────────────────────────┐       ┌───────────────────────────────┐
│ Interfaccia React (italiano)      │       │ Supabase                      │
│        │                          │       │  ├─ Login (utenti personali)  │
│ SQLite locale (PowerSync)         │ dati  │  ├─ PostgreSQL + RLS          │
│  ├─ anagrafica di gruppo          │◄──────┤  │   (separazione strutture)  │
│  ├─ dati della propria struttura  │       │  ├─ Funzioni SQL:             │
│  └─ coda di invio ("3 in attesa") ├──────►│  │   numerazione, FIFO/FEFO,  │
│                                   │ scrit-│  │   registro modifiche       │
│ Calcoli provvisori (budget, FIFO) │ ture  │  └─ Funzioni server: utenze,  │
└───────────────────────────────────┘       │      import fatture           │
                                            │ PowerSync Cloud (sincronizz.) │
                                            └───────────────────────────────┘
```

### Regole tecniche principali

| Tema | Regola |
|---|---|
| Identificativi | Ogni record nasce sul tablet con un codice univoco (UUID). Se l'invio si ripete dopo un'interruzione, il server riconosce il codice e **non crea duplicati** (T11) |
| Cancellazioni | Nessuna cancellazione fisica: RLS **vieta** il comando di cancellazione su tutte le tabelle. Si usano `annullato` / `attivo` e documenti di storno |
| Importi | In Postgres tipo `numeric` (decimale esatto); nel browser calcoli con una libreria decimale (`big.js`), **mai** numeri a virgola mobile. Importi arrotondati al centesimo sul valore di riga; prezzi unitari fino a 8 decimali, come nella FatturaPA |
| Quadratura dei lotti | Ogni lotto conserva anche il **valore residuo in centesimi**: l'ultimo scarico prende il residuo esatto, così carico e scarichi tornano al centesimo |
| Quantità | Fino a 3 decimali (grammi su kg). Ogni quantità è salvata con la sua unità (acquisto o uscita) e il fattore di conversione |
| FIFO/FEFO | Il tablet registra **solo le quantità**. Il server valorizza nell'ordine di data e ora del documento. Se arriva o si corregge un documento con data passata, ricalcola l'articolo da quella data in avanti. Offline il valore è **provvisorio**, segnalato come tale |
| Numerazione | Il server assegna `AAAA/NNNN` per struttura, anno e tipo documento, all'arrivo |
| Date | Salvate con fuso orario; mostrate in Europe/Rome, GG/MM/AAAA; importi `1.234,56 €` |
| Registro | Funzione automatica nel database: ogni inserimento o modifica salva autore, data, ora, valori prima e dopo |

### Conflitti (proposta)

| Dato | Regola |
|---|---|
| Movimenti (documenti e righe) | Si aggiungono, non si sovrascrivono: nessun conflitto all'inserimento |
| Correzione dello stesso documento da due dispositivi offline | **Vince l'ultima modifica arrivata al server**; la versione superata resta nel registro e l'economo riceve un avviso "documento modificato da due persone" |
| Anagrafiche e impostazioni | Come sopra: **vince l'ultima modifica**, con registro della versione superata |

### Ruoli e accessi (garantiti dalla RLS nel database, non solo dall'interfaccia)

| Ruolo | Legge | Scrive |
|---|---|---|
| Amministratore di gruppo | Tutto | Anagrafica articoli, fornitori, strutture, utenti, tipi di budget |
| Direzione | Tutte le strutture | Nulla |
| Controllore (controllori e manager) | Le strutture assegnate (tutte o alcune) | Nulla |
| Economo | Propria struttura + anagrafica di gruppo | Tutto sulla propria struttura (presenze, fatture, documenti, budget, impostazioni); crea le utenze del proprio personale |
| Magazziniere | Propria struttura + anagrafica | Documenti di spostamento, scarichi materiale di consumo, conteggi d'inventario |

---

## 5. Modello dati (tabelle principali)

**Gruppo (uguali per tutte le strutture)**

| Tabella | Campi chiave |
|---|---|
| `strutture` | codice, nome, impostazione materiale di consumo (a = al carico / b = all'uscita), soglia prezzo % |
| `utenti` | utente di login, nome, ruolo, attivo |
| `utenti_strutture` | utente, struttura: le strutture che ciascuno può vedere (una per economo e magazziniere; più d'una o tutte per controllore; direzione e amministratore vedono tutto) |
| `categorie` | categoria merceologica |
| `articoli` | codice interno, descrizione, categoria, unità di acquisto, unità di uscita, fattore di conversione, materiale di consumo sì/no, FEFO sì/no, attivo |
| `articoli_allergeni` | articolo, allergene (14 dell'Allegato II Reg. UE 1169/2011) |
| `fornitori` | ragione sociale, partita IVA, codice fiscale |
| `codici_fornitore` | fornitore, codice articolo del fornitore, articolo interno, fattore di conversione proprio del fornitore |
| `listini`, `righe_listino` | fornitore, validità, articolo, prezzo |
| `tipi_budget` | nome, base di calcolo (presenze colazione / pranzo / cena / totali / AI / forfait), conta nel costo pasto sì/no |

**Struttura (ognuna vede solo le proprie)**

| Tabella | Campi chiave |
|---|---|
| `stagioni` | struttura, anno, inizio e fine pre-apertura, importo forfait, apertura, chiusura |
| `importi_budget` | stagione, tipo di budget, importo unitario |
| `reparti` | struttura, nome, tipo (cucina, pasticceria, sala, mensa, bar, frigobar, animazione), destinazioni ammesse |
| `presenze` | struttura, data, BB, HB, FB, AI, origine (import / correzione); presenze per pasto **calcolate**, mai salvate a mano |
| `mappature_import` | struttura, associazione colonne del file del PMS (gestionale alberghiero) |
| `documenti` | struttura, tipo (carico fattura, carico DDT, spostamento, reso da reparto, reso a fornitore, scarico materiale di consumo, inventario, rettifica), numero, data e ora, reparto, chi consegna, chi riceve, stato, annullato |
| `righe_documento` | documento, articolo, quantità, unità, **destinazione facoltativa** (colazione, pranzo, cena, AI bar, frigobar, animazione, vendita diretta bar, pre-apertura, materiale di consumo; vuota = «non attribuito»), valore (dal server), provvisorio sì/no |
| `lotti` | struttura, articolo, riga di carico, quantità iniziale e residua, costo unitario, valore residuo, data di entrata, scadenza e lotto se noti (predisposizione M7) |
| `prelievi_lotto` | riga di scarico, lotto, quantità, valore |
| `fatture`, `righe_fattura` | fornitore, numero, data, totale, file XML originale, impronta del file (blocco dei doppioni), righe abbinate o "non di magazzino" |
| `registro_modifiche` | tabella, record, autore, data e ora, prima, dopo |

Fasi successive: `ricette`, `ingredienti_ricetta`, `modelli_cartellino` (Fase 5).

**Come si calcola lo speso**: somma del valore delle righe di spostamento (e degli scarichi di materiale di consumo) **per data del documento e destinazione**. Le righe "vendita diretta bar" sono escluse da ogni budget. Le giacenze di reparto sono solo informative.

---

## 6. Costi mensili stimati del cloud

Prezzi in dollari dei listini ufficiali al 13/10/2026, IVA esclusa. Il cambio in euro dipende dal giorno.

| Voce | Prova | 2 strutture (~10 utenti) | 10 strutture (~50 utenti) |
|---|---|---|---|
| Supabase | Free 0 $ (si mette in pausa dopo 1 settimana senza uso, niente backup) | **Pro 25 $** (calcolo Micro incluso, backup giornalieri per 7 giorni, mai in pausa) | Pro 25 $ + calcolo Small (+5 $ oltre il credito) = **30 $** |
| PowerSync | Free 0 $ | **Pro 49 $** (1.000 dispositivi, 30 GB/mese inclusi: siamo molto sotto) | **Pro 49 $** |
| Pubblicazione dell'app (Cloudflare Pages o Netlify) | 0 $ | 0 $ | 0 $ |
| GitHub privato | 0 $ | 0 $ | 0 $ |
| **Totale** | **0 $** | **≈ 74 $/mese** | **≈ 79 $/mese** |
| Facoltativo: ripristino a un minuto qualsiasi degli ultimi 7 giorni (PITR) | — | +100 $ | +100 $ |
| Facoltativo: dominio proprio (es. economato.esempio.it) | — | a scelta | |

Volumi stimati: circa 70.000 righe di movimento per struttura a stagione (meno di 50 MB), molto sotto i limiti inclusi. Il costo cresce poco con le strutture perché i dati sono piccoli. Si può risparmiare in inverno passando ai piani gratuiti, ma i backup automatici andrebbero persi: lo valuteremo in Fase 6.

---

## 7. Fasi e test

| Fase | Contenuto | Test automatici | Come verifichi tu |
|---|---|---|---|
| 1 | Installazione strumenti, progetto, GitHub, Supabase + PowerSync di prova, login, ruoli, strutture, anagrafica articoli, offline e sincronizzazione, `CLAUDE.md` e `README.md` | **T11** (browser automatico con rete spenta e due dispositivi), **T12** (due utenti di prova interrogano direttamente il database) | Crei un articolo offline, riconnetti, lo vedi su un secondo browser |
| 2 | Stagioni e budget, import presenze, spostamenti, FIFO/FEFO, report giornaliero, dati di prova (2 strutture, ~200 articoli, 30 giorni) | T1–T7, T9, T10 | Report su dati di prova |
| 3 | Import FatturaPA (XML, .p7m, .zip), abbinamento, anomalie, carico da DDT, note di credito, listini | T8 + quadratura al centesimo con schema XSD ufficiale 1.9 | Carichi fatture di prova |
| 4 | Resi, inventari, forfait di pre-apertura, PDF ed Excel | flussi di reso e inventario | Reso e inventario completi |
| 5 | Allergeni, ricette, libro allergeni, cartellini del buffet | cambio marca → piatti aggiornati | Cambi un ingrediente e controlli i cartellini |
| 6 | Messa in cloud definitiva, backup, esportazione completa, guida d'uso | — | Uso da tablet in magazzino |

**Strumenti di prova**: Vitest per le regole di calcolo (T1–T10), Playwright (browser comandato in automatico) per offline e interfaccia, script SQL con utenti di prova per la separazione tra strutture (T12).

**Altre librerie**: Mantine (componenti grandi e leggibili su tablet, calendario in italiano), ExcelJS per i file `.xlsx`, pdfmake per PDF e cartellini.

---

## 8. Domande D1–D3 (decise il 13/10/2026: D1 e D2 come proposto, D3 modificata, vedi § 2 n. 13)

| # | Domanda | Proposta di partenza |
|---|---|---|
| D1 | Scarico **oltre la giacenza** (merce arrivata ma fattura o DDT non ancora caricati) | Consentito con avviso; riga valorizzata all'ultimo costo noto come provvisoria, poi ricalcolata al carico |
| D2 | **Carico da DDT** senza prezzo, poi arriva la fattura con il prezzo vero | Il server ricalcola lo speso dei giorni già passati e segnala le differenze |
| D3 | **Destinazioni ammesse per reparto** | Ogni reparto ha un elenco (es. mensa: solo colazione, pranzo, cena); fuori elenco non si può scegliere |

---

## Fonti

- Supabase, prezzi: https://supabase.com/pricing
- PowerSync, prezzi: https://www.powersync.com/pricing
- PowerSync, licenze: https://www.powersync.com/open-source — https://powersync.com/legal/licensing-terms
- PowerSync + Supabase: https://docs.powersync.com/integrations/supabase
- ElectricSQL, prezzi Electric Cloud (aprile 2026): https://electric-sql.com/blog/2026/04/02/electric-cloud-pricing
