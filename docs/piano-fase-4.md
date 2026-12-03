# Piano della Fase 4 — Resi dai reparti, inventari, forfait di pre-apertura

Stato: **approvato il 03/12/2026**. 4a (reso dal reparto, migrazione 17) fatta e provata il 03/12/2026; 4b (inventario del centrale, migrazioni 18-19) fatta e provata il 03/12/2026; 4c (inventario di reparto e consumo reale, migrazione 20) fatta e provata il 03/12/2026; 4d (forfait di pre-apertura, senza migrazioni) fatta il 03/12/2026, da provare.
Fonti: `docs/prompt-originale.md` (M4, T6), `docs/piano-fase-0.md` (modello dati), decisioni del 03/12/2026 in
`docs/DECISIONI.md` e `CLAUDE.md`.

## 1. Cosa si potrà fare alla fine della fase

1. **Riportare merce da un reparto al magazzino centrale** (es. la cucina riporta 3 kg di farina): la merce rientra allo
   stesso costo con cui era uscita e lo speso del reparto cala nel giorno del reso.
2. **Fare l'inventario del magazzino centrale**, completo o parziale (alcune categorie o articoli), riferito a una data e
   un'ora, senza fermare il lavoro; alla chiusura le giacenze si correggono e la **differenza inventariale valorizzata**
   va su «Perdite e distruzioni».
3. **Fare l'inventario di un reparto**, solo informativo: valore di quanto c'è e, fra due inventari, il **consumo reale**
   confrontato con il trasferito.
4. **Seguire il forfait di pre-apertura**: speso progressivo, residuo, disponibile al giorno, proiezione a fine periodo, nel
   Report budget e sulla pagina principale.

## 2. Regole decise (03/12/2026)

| Tema | Regola |
|---|---|
| Reso dal reparto: chi | Economo e magazziniere (l'economo lo ritrova in «da rivedere») |
| Reso dal reparto: valore | **Al costo con cui la merce era uscita**: si indica lo spostamento d'origine (il programma propone l'ultimo spostamento di quell'articolo verso quel reparto con quantità ancora restituibile). Senza origine (merce troppo vecchia o non trovata): ultimo costo d'acquisto, segnalato come tale |
| Reso dal reparto: giorno | **Nel giorno del reso**: i giorni passati non cambiano (speculare a «trasferito = consumato») |
| Reso dal reparto: destinazione | Proposta quella della riga d'origine, modificabile o lasciabile vuota (speso non attribuito) |
| Reso oltre l'uscito | Avviso se si restituisce più di quanto era uscito con quello spostamento (proposta dell'assistente, come D1: non si blocca) |
| Inventario centrale: chi | Contano economo e magazzinieri; **chiude l'economo** (la chiusura corregge le giacenze) |
| Inventario centrale: conteggio | **La giacenza teorica si vede** accanto a ogni articolo mentre si conta |
| Inventario: tipo | **Completo o parziale** (categorie o articoli scelti); le differenze riguardano solo gli articoli contati |
| Inventario: tempo | **Riferito a data e ora**: i movimenti registrati dopo quell'ora non lo toccano; nessun blocco del lavoro |
| Differenza inventariale | Ammanchi: escono in FIFO/FEFO e vanno su **«Perdite e distruzioni»** (regola della stagione: budget proprio o dentro il costo pasto). Eccedenze: entrano all'**ultimo costo d'acquisto** e riducono le perdite |
| Inventario di reparto | Solo informativo: conteggio valorizzato e **consumo reale** = inventario iniziale + trasferito − resi − inventario finale, accanto al trasferito. Nessun effetto su budget e giacenze del centrale |
| Forfait di pre-apertura | Sezione dedicata nel **Report budget** durante la pre-apertura e **scheda sulla pagina principale** (residuo, disponibile oggi); avviso arancione se la proiezione supera il forfait |

## 3. Come funziona

- **Reso dal reparto**: nuovo tipo di documento `reso_reparto` (reparto, chi consegna, righe con articolo, quantità,
  destinazione e **riga d'origine**). Sul server, nel ricalcolo FIFO/FEFO, la riga diventa un **lotto** che rientra al costo
  unitario dello scarico d'origine; nelle valorizzazioni compare come **speso negativo** del reparto e della destinazione,
  nel giorno del reso.
- **Inventario centrale**: documento `inventario` con data e ora di riferimento, stato (aperto → chiuso), elenco degli
  articoli da contare. Mentre è aperto si scrivono le quantità contate (anche da più dispositivi, anche senza rete). Alla
  chiusura il server calcola la giacenza teorica all'ora di riferimento e crea le **rettifiche**: ammanchi come scarichi
  su «Perdite e distruzioni», eccedenze come carichi all'ultimo costo. La stampa PDF riporta contato, teorico, differenza
  e valore.
- **Inventario di reparto**: documento `inventario_reparto` (reparto, data, quantità contate), valorizzato all'ultimo costo;
  report «Consumo reale del reparto» tra due inventari.
- **Forfait**: calcolo già presente (`src/lib/calcoli/budget.ts`, T6); si aggiungono la sezione del Report e la scheda.

## 4. Modello dati (una migrazione per sotto-fase: 17 = reso dal reparto, 18 = inventario)

Scelta della 4b (03/12/2026): niente documento di rettifica né colonne `quantita_teorica` e `inventario_id`. L'inventario chiuso è un evento nel ricalcolo FIFO/FEFO (all'ora di riferimento la giacenza diventa la contata) e la rettifica è la sua valorizzazione con effetto `rettifica`: un movimento retrodatato registrato dopo la chiusura ricalcola la differenza da solo.

| Modifica | Dettaglio |
|---|---|
| `documenti.tipo` | nuovi valori `reso_reparto`, `inventario`, `rettifica_inventario`, `inventario_reparto` |
| `documenti` | `ora_riferimento` (inventario), `stato` aperto/chiuso per l'inventario, `inventario_id` sulle rettifiche |
| `righe_documento` | `riga_origine_id` (reso dal reparto), `quantita_contata` e `quantita_teorica` (inventari), segno della rettifica |
| `valorizzazioni.effetto` | nuovi valori `reso_reparto` (speso negativo) e `rettifica` (perdita o eccedenza) |
| Funzioni | `ricalcola_articolo` (lotto dal reso, rettifiche), `chiudi_inventario` (teorica all'ora e rettifiche, solo economo) |
| Sincronizzazione | stream aggiornati; nessuna tabella nuova |

## 5. Sotto-fasi (ognuna si prova e si approva prima della successiva)

| | Contenuto | Come la provi tu |
|---|---|---|
| **4a** | Reso dal reparto al centrale: documento, proposta dell'origine, valore, speso negativo, stampa PDF, «da rivedere» | Sposti 5 kg di farina in cucina, ne riporti 2: la giacenza risale di 2 kg allo stesso costo e lo speso della cucina scende del valore giusto nel giorno del reso |
| **4b** | Inventario del centrale: apertura (completo o parziale), conteggio con teorica a fianco, chiusura dell'economo, rettifiche, differenza su «Perdite e distruzioni», stampa | Apri un inventario delle bevande, conti con una differenza in meno e una in più, chiudi: giacenze corrette e differenza valorizzata nel report |
| **4c** | Inventario di reparto e report del consumo reale | Conti la cucina due volte con spostamenti in mezzo: il report mostra il consumo reale accanto al trasferito |
| **4d** | Forfait di pre-apertura nel Report e sulla pagina principale | Su una stagione in pre-apertura vedi speso, residuo, disponibile al giorno e proiezione (T6) |

Ogni sotto-fase: guida rapida, Manuale (capitolo e «Novità»), catalogo della barra di ricerca, tasti sulla pagina principale,
versione per smartphone (schede), prove automatiche.

## 6. Test automatici

- **T6** (già scritto): forfait 4.000,00 € per 30 giorni, speso 1.800,00 € dopo 12 giorni.
- Reso dal reparto: rientro allo stesso costo FIFO/FEFO dello scarico d'origine; speso negativo nel giorno del reso;
  reso senza origine all'ultimo costo; reso oltre l'uscito con avviso; invio ripetuto senza doppioni.
- Inventario: teorica all'ora di riferimento con movimenti prima e dopo; ammanco e eccedenza valorizzati; inventario
  parziale che non tocca gli altri articoli; chiusura vietata al magazziniere (server); due dispositivi che contano insieme.
- Separazione tra strutture (T12 esteso) e funzionamento senza rete (T11 esteso).

## 7. Fuori da questa fase

- Inventari di reparto con effetto sul budget (deciso: solo informativi).
- Allergeni, ricette, cartellini (Fase 5); messa in produzione e server proprio (Fase 6).
