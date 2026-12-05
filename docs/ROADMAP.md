# Tabella di marcia

Il programma cresce **per fasi piccole e verificabili**: ogni fase si prova sul campo e si approva prima di passare alla
successiva. Le date sono quelle in cui la fase è stata completata.

| Fase | Contenuto | Stato |
|---|---|---|
| 0 | Piano: architettura, modello dati, sincronizzazione ([`piano-fase-0.md`](piano-fase-0.md)) | ✅ 13/10/2026 |
| 1 | Base: accesso, ruoli, strutture, anagrafica articoli, funzionamento offline e sincronizzazione | ✅ 13/10/2026 |
| 2 | Stagioni e budget, presenze, spostamenti verso i reparti, FIFO/FEFO sul server, report giornaliero; tabelle con filtri ed esportazioni, guida, tema chiaro/scuro | ✅ 14/10/2026 |
| 3 | Fatture ([`piano-fase-3.md`](piano-fase-3.md)) | ✅ 27/10/2026 |
| 3a | Import FatturaPA (`.xml`, `.p7m`, `.zip`), controlli, sigle dei fornitori, doppioni bloccati; stampa PDF dei documenti | ✅ |
| 3b | Carico da fattura, articoli nuovi dalla fattura, righe non di magazzino; voci dei menu create al volo; tabelle su misura per utente; pagina principale guidata | ✅ |
| 3c | Listini con storico prezzi, anomalie fuori listino; tipi di presenza e budget dinamici | ✅ |
| 3d | Carico da DDT e abbinamento alla fattura | ✅ |
| 3e | Note di credito di prezzo; barra di ricerca; manuale completo | ✅ |
| 3f | DDT di reso al fornitore, distruzione motivata, regola delle perdite | ✅ |
| **4** | **Resi dai reparti al centrale, inventari (completo nel centrale con differenza valorizzata, informativo nei reparti), report del forfait di pre-apertura** | ✅ 03/12/2026 (piano: `docs/piano-fase-4.md`) |
| 5 | Allergeni, ricette, libro allergeni, cartellini del buffet ([`piano-fase-5.md`](piano-fase-5.md)) | fatta il 05/12/2026, manca la prova dell'utente sulla 5d |
| 5a | Allergeni dei prodotti, ingredienti, ruoli Chef e Ricevimento, menu per ruolo | ✅ 03/12/2026 |
| 5b | Ricettari per struttura e stagione, ricette con semilavorati, ricettario comune e import, allergeni calcolati anche sul server con avvisi di cambio, chiusura a fine stagione | ✅ 03/12/2026 |
| 5c | Libro allergeni completo e del giorno (griglia × 14, PDF ed Excel, più lingue), servizi e piatti del giorno con «Copia da…» e «Tutto il giorno», file per i cartellini elettronici con il codice fisso del piatto | ✅ 04/12/2026 |
| 5d | Cartellini del buffet stampati: modelli con anteprima dal vivo (un lato, a tenda, fronte e retro), logo e colori del gruppo, stampa dal libro allergeni con piatti e copie, PDF A4 con i segni di taglio | ✅ 05/12/2026 |
| 6 | Messa in produzione, backup, esportazione completa dei dati, guida d'uso | in programma |

## Idee per dopo (fuori dalle fasi)

- Traduzione dell'interfaccia in altre lingue.
- Import di fatture elettroniche di altri paesi e di altri formati di presenze dei PMS.
- Vendita diretta dei bar, ordini ai fornitori, tracciabilità e richiami di prodotto.
- Acquisizione automatica delle fatture dal cassetto fiscale.

Volete lavorare su una di queste? Apritene la discussione: vedi [`CONTRIBUTING.md`](../CONTRIBUTING.md).
