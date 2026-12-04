// Testi della Guida (per pagina, programma, interfaccia) e dei suggerimenti approfonditi
// che compaiono quando mouse o dito restano fermi 3 secondi su una funzione (attributo data-aiuto).
// Si correggono qui, senza toccare le pagine.

export interface SezioneGuida {
  titolo: string;
  punti: string[];
}
export interface Guida {
  titolo: string;
  intro: string;
  sezioni: SezioneGuida[];
}

export const GUIDA_PAGINE: Record<string, Guida> = {
  principale: {
    titolo: 'Pagina principale',
    intro: 'Si apre dopo ogni accesso: mostra cosa c\'è da fare oggi e porta con un tocco al lavoro di tutti i giorni. È diversa per ogni ruolo.',
    sezioni: [
      { titolo: 'Da fare', punti: [
        'Gli avvisi compaiono solo quando c\'è qualcosa da sistemare: presenze mancanti, fatture da caricare, DDT senza fattura, resi senza nota di credito, note di merce resa da abbinare, speso senza destinazione, valori provvisori, operazioni respinte.',
        'Ogni avviso ha il pulsante che porta dove si risolve.',
      ] },
      { titolo: 'Percorsi a passi', punti: [
        '«Caricare le fatture»: per ogni fattura da caricare i tre passi (importata, articoli abbinati, carico in magazzino) e «Continua» per riprendere da dove eri.',
        '«Avvio della stagione»: stagione e budget, reparti, giacenza iniziale, presenze, prime uscite. Ogni passo si spunta da solo quando i dati ci sono; «Vai» porta al passo da fare.',
      ] },
      { titolo: 'Maxi tasti', punti: [
        'Raggruppati per area: uscite dal magazzino, merce in entrata, presenze, controllo merce, report, gestione. I tasti blu pieni creano qualcosa di nuovo o hanno qualcosa in sospeso.',
        'Il magazziniere trova tutto quello che serve per lavorare anche senza l\'economo: spostamenti, scarichi, resi al fornitore, distruzioni, fatture, giacenza iniziale, presenze.',
      ] },
      { titolo: 'Economo', punti: [
        '«Le tue strutture»: se segui più strutture, un riquadro per ognuna con gli avvisi aperti e il costo pasto di ieri; «Lavora su questa» la sceglie.',
        '«Da rivedere»: quello che i magazzinieri hanno fatto in autonomia (giacenze iniziali, fatture caricate, presenze, resi, distruzioni, note di credito, articoli, categorie, unità e motivi nuovi) dall\'ultimo «Segna tutto come visto». Non blocca nulla: serve a controllare.',
        'Costo pasto di ieri e della stagione fino a ieri, con il collegamento al Report.',
      ] },
    ],
  },
  report: {
    titolo: 'Report budget',
    intro: 'Confronta quanto è stato speso con il budget, per ogni voce e per il costo pasto. Si apre sulla stagione intera fino a oggi.',
    sezioni: [
      { titolo: 'Scegliere il periodo', punti: [
        'Dal / Al: qualsiasi intervallo di giorni. I pulsanti Stagione, Oggi, Ieri, Ultimi 7 giorni e Mese impostano i periodi più usati.',
        'Con più strutture assegnate (amministratore, direzione, controllore) si può passare dalla struttura al Gruppo.',
      ] },
      { titolo: 'Leggere le tabelle', punti: [
        'Costo pasto = budget colazione + budget pranzo + budget cena. Le medie per presenza sono sempre ponderate: totale speso diviso totale presenze.',
        'Scostamento positivo = sopra budget (rosso), negativo = sotto budget (verde). L\'esito è scritto anche a parole, così si legge in stampa.',
        'Altri budget: AI bar, frigobar, animazione, materiale di consumo e quelli creati dall\'amministratore. Non entrano nel costo pasto.',
        'Forfait di pre-apertura (se la stagione ce l’ha): speso, residuo, disponibile al giorno e proiezione a fine periodo; arancione se si va oltre. Si vede dall’inizio della pre-apertura.',
        '«Speso non attribuito»: merce spostata senza destinazione. Conta nel reparto ma in nessun budget: va attribuita aprendo il documento.',
        'Valori «provvisori»: righe non ancora calcolate dal server o merce uscita oltre la giacenza. Si sistemano da sole alla sincronizzazione o al carico successivo.',
      ] },
      { titolo: 'Approfondire', punti: [
        'Progressivi: giorno, settimana, mese e stagione fino all\'ultimo giorno del periodo. Proiezione: dove si arriva a fine stagione al ritmo attuale.',
        'Dove va lo speso: per reparto, per categoria e per articolo. Tocca un titolo di colonna per ordinare.',
        'Giorni da controllare: presenze senza trasferimenti, trasferimenti senza presenze, giorni fuori stagione.',
      ] },
      { titolo: 'Dal dato ai documenti', punti: [
        'Accanto ai riquadri e su ogni riga delle tabelle c\'è «Vedi»: apre l\'elenco Magazzino con periodo e filtri già impostati, cioè solo i documenti che hanno prodotto quel dato.',
        'Esempio: «Vedi i documenti da attribuire» elenca gli spostamenti con righe senza destinazione. Apri un documento, scegli la destinazione, «Salva modifiche», poi «Indietro»: l\'elenco si aggiorna e quel documento sparisce.',
        'Nell\'elenco filtrato la colonna «Valore righe trovate» sommata in fondo è il dato del report.',
        'Nella vista di gruppo i pulsanti non compaiono: l\'elenco documenti è di una struttura alla volta.',
      ] },
    ],
  },
  magazzino: {
    titolo: 'Magazzino · documenti',
    intro: 'Tutti i movimenti del magazzino centrale: spostamenti ai reparti, scarichi di materiale di consumo, carichi manuali e giacenze iniziali.',
    sezioni: [
      { titolo: 'Creare un documento', punti: [
        'Nuovo spostamento: la merce esce dal magazzino centrale verso un reparto ed è consumata quel giorno, sul budget della destinazione.',
        'Scarico materiale di consumo: uscita diretta sul budget materiale di consumo, senza passare dai reparti.',
        'Carico manuale e Giacenza iniziale (solo economo e amministratore): fanno entrare merce con il suo costo.',
        'Carico da DDT (magazziniere ed economo): merce arrivata con il documento di trasporto prima della fattura. Fornitore (anche nuovo, con la partita IVA), numero e data del DDT; il prezzo è facoltativo: senza prezzo vale l\'ultimo costo noto, come valore provvisorio. Un prodotto mai visto: «＋ Articolo nuovo dal DDT».',
        'Quando arriva la fattura il DDT si abbina dalla pagina della fattura e prende quantità e prezzi della fattura; lo speso dei giorni passati si ricalcola. Se la fattura non arriva entro la fine del mese successivo, la pagina principale lo segnala.',
        'DDT di reso (magazziniere ed economo): merce restituita al fornitore. Indica il fornitore e, se la conosci, la fattura d\'acquisto: escono prima i lotti di quella fattura, al loro costo. Il valore del reso è proposto dal costo e si può cambiare; i dati di trasporto sono tutti facoltativi.',
        'Quando arriva la nota di credito per la merce resa, si abbina al reso dalla pagina della nota: il suo valore prende il posto di quello scritto e la differenza con il costo va sulle perdite. Se la nota non arriva entro la fine del mese successivo, la pagina principale lo segnala.',
        'Inventario di reparto (magazziniere ed economo): merce rimasta in un reparto, facoltativa e solo informativa; serve al consumo reale (pagina «Consumo dei reparti»).',
        'Inventario (magazziniere ed economo, lo chiude l\'economo): conteggio del magazzino centrale riferito a una data e un\'ora, completo o parziale. Si apre, si contano gli articoli scrivendo le quantità (anche 0) con la giacenza teorica a fianco, poi l\'economo lo chiude: le differenze vanno su «Perdite e distruzioni».',
        'Reso dal reparto (magazziniere ed economo): merce che un reparto riporta al magazzino. Scegli il reparto, chi la riporta e gli articoli: per ognuno è proposto lo spostamento d\'origine, la merce rientra a quel costo e lo speso del reparto cala nel giorno del reso.',
        'Distruzione (magazziniere ed economo): merce scaduta, avariata, rotta… con il motivo (anche nuovo) e le note. Esce al costo FIFO/FEFO sulle «Perdite e distruzioni», oppure riga per riga su un altro budget (es. cena).',
      ] },
      { titolo: 'Trovare i documenti', punti: [
        'Si apre sulla stagione intera. Stagione, Ultimi 7 giorni e Tutto lo storico cambiano il periodo; Tipo filtra per tipo di documento.',
        '«Contiene l\'articolo» mostra solo i documenti con quell\'articolo e aggiunge quantità e valore dell\'articolo in ogni documento.',
        '«Cerca nella tabella» cerca anche nel contenuto dei documenti (colonna Contenuto): non serve aprirli uno per uno.',
        'Colonna «Documento di origine»: la fattura (numero, data, fornitore) o il DDT da cui nasce ogni carico. Scrivi il numero della fattura in «Cerca nella tabella» per trovare il suo carico; se non compare, prova «Tutto lo storico» (il carico ha la data del DDT o della fattura).',
        'Tocca una riga per aprire il documento. Tornando indietro i filtri restano.',
      ] },
      { titolo: 'Numeri e stati', punti: [
        'Il numero (AAAA/NNNN) lo assegna il server alla sincronizzazione. Prima compare «provvisorio».',
        'Un documento non si cancella mai: si annulla, resta nello storico e smette di contare nei valori.',
      ] },
    ],
  },
  documento: {
    titolo: 'Documento di magazzino',
    intro: 'La stessa pagina serve per creare, consultare e correggere un documento. Se il tuo ruolo può crearlo, puoi modificarlo direttamente qui.',
    sezioni: [
      { titolo: 'Aggiungere e correggere', punti: [
        'Riquadro azzurro «Aggiungi articoli»: scrivi codice o descrizione (o usa il lettore di codici) e tocca l\'articolo.',
        'Quantità: fino a 3 decimali, con la virgola. Puoi indicarla in unità di uscita o di acquisto: il programma converte da solo.',
        'Destinazione (solo spostamenti): il budget su cui va lo speso. Facoltativa: senza destinazione la riga è «speso non attribuito».',
        'Reso dal reparto: «Reparto che restituisce» e «Chi riporta» in alto; su ogni riga «Spostamento d\'origine» (proposto, si può cambiare o togliere) e la destinazione, proposta quella dello spostamento. Se restituisci più di quanto era uscito compare un avviso.',
        'Distruzione: «Motivo» in alto (obbligatorio, puoi crearne uno nuovo) e su ogni riga «Dove va il costo», proposto «Perdite e distruzioni».',
        'DDT di reso: fornitore (obbligatorio), fattura d\'acquisto (facoltativa), dati di trasporto (facoltativi) e su ogni riga il valore del reso per unità, proposto dal costo. Dopo il salvataggio, sotto la riga: costo della merce uscita e differenza che va sulle perdite.',
        '✕ toglie una riga; in un documento salvato la riga resta annullata (↺ la ripristina).',
        'La barra in fondo indica se ci sono modifiche non salvate. «Salva modifiche» le registra, «Annulla modifiche» torna alla versione salvata.',
      ] },
      { titolo: 'Inserire senza mouse (Invio)', punti: [
        'Il cursore parte dal reparto (o dalla ricerca articolo). Ogni Invio passa al campo successivo: reparto → chi riceve → ricerca articolo.',
        'Negli elenchi (reparto, destinazione) scrivi le prime lettere: Invio sceglie la prima voce che corrisponde e va avanti.',
        'Reparto che non c\'è (economo e amministratore): scrivi il nome, freccia giù su «＋ Crea …» e Invio, scegli il tipo e conferma: il reparto è già nel documento.',
        'Ricerca articolo: scrivi codice o descrizione (o leggi il codice a barre), ↑ ↓ per scegliere tra i risultati, Invio aggiunge l\'articolo e porta alla quantità.',
        'Quantità → Invio → destinazione (già proposta uguale alla riga sopra) → Invio: la riga è fatta e il cursore torna alla ricerca, pronto per il prossimo articolo. Nei carichi: quantità → prezzo → scadenza → lotto.',
        'Nella quantità il tasto U cambia unità (es. KG ↔ CT).',
        'A ricerca vuota Invio porta su «Salva»; un altro Invio salva. Ctrl+Invio salva da qualsiasi campo. Esc svuota la ricerca.',
      ] },
      { titolo: 'Giacenza', punti: [
        'Ogni riga mostra la giacenza attuale e quella dopo il documento. Se va sotto zero diventa rossa: è consentito, il valore resta provvisorio fino al carico successivo.',
        'In un documento già salvato la prima casella è «giacenza senza questo documento», così la merce non viene contata due volte.',
        '«storia» accanto all\'articolo apre tutti i suoi movimenti.',
      ] },
      { titolo: 'Valori', punti: [
        'Uscite valorizzate dal server con FIFO (prima entrato, prima uscito) o FEFO (prima scade, prima esce) per gli articoli indicati. Sul dispositivo il valore è una stima «provvisoria».',
        'Annulla documento (rosso, in alto) chiede il motivo: il documento resta nello storico come annullato.',
      ] },
      { titolo: 'Stampa', punti: [
        '«Stampa documento (PDF)», in alto: il documento salvato completo, A4 verticale, con i dati societari della struttura in testa, tutte le righe, totale, riepilogo per destinazione, note e firme (consegna e riceve; nei carichi chi ha ricevuto la merce; nel reso economo e trasportatore; nella distruzione economo e testimone).',
        'DDT di reso stampato: mittente (la struttura), destinatario (il fornitore con l\'indirizzo), fattura d\'acquisto e i dati di trasporto che hai scritto; quelli vuoti non compaiono.',
        'Spostamenti e scarichi: «Con valori» per l\'ufficio, «Senza valori» per la copia del reparto. I valori provvisori sono segnati con *.',
        'Con modifiche non salvate la stampa non parte: salva prima. Un documento annullato si stampa con la scritta ANNULLATO.',
      ] },
    ],
  },
  giacenze: {
    titolo: 'Giacenze',
    intro: 'Quantità e valore della merce nel magazzino centrale, calcolati dal server con FIFO/FEFO.',
    sezioni: [
      { titolo: 'Uso', punti: [
        '«Mostra anche a zero» include gli articoli esauriti.',
        '«Scoperto» (quantità rossa) = è uscita più merce di quella caricata: manca un carico.',
        'Il totale in fondo somma solo le righe filtrate. Tocca un articolo per vederne la storia.',
      ] },
    ],
  },
  storia: {
    titolo: 'Storia articolo',
    intro: 'Tutto quello che è successo a un articolo nella struttura: quando è entrato, quanto, dove è andato e la giacenza dopo ogni movimento.',
    sezioni: [
      { titolo: 'Uso', punti: [
        'Scegli l\'articolo (cerca per codice o descrizione). Dal / Al restringono il periodo; senza date vedi tutto lo storico.',
        'I riquadri in alto riassumono giacenza di oggi, entrate, uscite e costo medio; la frase sotto lo racconta a parole.',
        'Movimenti: entrate (verdi) e uscite (azzurre) in ordine di data. «Giacenza dopo» conta tutti i movimenti dall\'inizio. Tocca una riga per aprire il documento.',
        'Dove è andato: per reparto e per destinazione di budget, con quantità, volte e valore.',
        'Se la giacenza ricostruita non coincide con quella del server compare un avviso: di solito ci sono documenti non ancora inviati.',
      ] },
    ],
  },
  presenze: {
    titolo: 'Presenze',
    intro: 'Le presenze del giorno sono la base del budget: colazione, pranzo, cena e All Inclusive. Presenze totali = colazione.',
    sezioni: [
      { titolo: 'Uso', punti: [
        'Importa da file: il file esportato dal gestionale alberghiero (.csv o .xlsx). Associa le colonne una volta: la scelta viene ricordata.',
        'Inserisci un giorno: a mano, con i conteggi per pasto oppure dagli arrangiamenti (BB, HB, FB, AI) che il programma converte.',
        'Tocca un giorno per correggerlo. Le correzioni restano nel registro modifiche.',
        'Tipi di presenza nuovi (es. Infant): li crea l\'amministratore nella pagina Budget; la loro colonna compare solo se un budget li usa. Non entrano nelle presenze totali e un giorno senza numero vale zero. Si inseriscono nella stessa finestra del giorno e si importano con una colonna in più (titolo uguale al nome).',
        'Avviso dei giorni mancanti per i tipi nuovi: lo sceglie l\'amministratore sul budget (ogni giorno, solo nei giorni con speso su quel budget, oppure mai).',
      ] },
    ],
  },
  budget: {
    titolo: 'Budget e stagione',
    intro: 'Date di stagione e importi unitari del budget, fissati a inizio stagione dall\'amministratore. Il budget del giorno è presenze della base × importo.',
    sezioni: [
      { titolo: 'Uso', punti: [
        'Una stagione l\'anno per struttura: apertura, chiusura ed eventuale pre-apertura con forfait.',
        'Importi unitari: euro per presenza di ogni voce. L\'economo li legge, l\'amministratore li inserisce.',
        'Tipi di budget: uguali per tutto il gruppo. L\'amministratore può crearne di nuovi scegliendo nome, base di calcolo e se fanno parte del costo pasto.',
        'Perdite e distruzioni (la regola la sceglie l\'amministratore nella scheda della stagione): con il loro budget, come frigobar e materiale di consumo (importo × presenze totali, fuori dal costo pasto), oppure senza budget, dentro il costo pasto in parti uguali tra colazione, pranzo e cena.',
        'Tipi di presenza nuovi (es. Infant per la Biberoneria): li crea, rinomina e disattiva l\'amministratore. Poi «＋ Nuovo budget» con base «presenze Infant»: il budget del giorno è presenze Infant × importo unitario, mai nel costo pasto, e l\'amministratore sceglie quando avvisare se mancano le presenze.',
      ] },
    ],
  },
  articoli: {
    titolo: 'Articoli',
    intro: 'Anagrafica unica per tutto il gruppo. Gli articoli nascono soprattutto dalle fatture; da questa pagina li scrive l\'amministratore.',
    sezioni: [
      { titolo: 'Uso', punti: [
        'Tocca un articolo e scegli: «Storia dei movimenti» oppure «Scheda articolo» (i suoi dati; li correggono economo e amministratore). Lo stesso vale toccando un articolo in Categorie, Giacenze e Listini. Un articolo non si cancella: si disattiva.',
        'Unità di acquisto e di uscita con fattore di conversione (es. 1 CT = 12 LT).',
        'Materiale di consumo: si scarica direttamente sul budget. FEFO: esce prima la merce che scade prima.',
        'Categoria o unità di misura che non c\'è: scrivila nel campo e scegli «＋ Crea …» in fondo all\'elenco. Vale subito per tutte le strutture.',
      ] },
    ],
  },
  fatture: {
    titolo: 'Fatture',
    intro: 'Le fatture elettroniche dei fornitori importate nella struttura: si importano, si leggono, si archiviano e poi, dalla pagina di ogni fattura, si caricano in magazzino.',
    sezioni: [
      { titolo: 'Importare', punti: [
        '«Importa fatture» e scegli i file: .xml, .p7m (firmati) o .zip, anche molti insieme. La lettura avviene sul dispositivo, anche senza rete.',
        'Prima di salvare vedi un\'anteprima: fornitore, numero, data, righe, imponibile e totale di ogni fattura.',
        'Fornitore nuovo: conferma o cambia la sigla proposta (le 3 lettere del codice articolo, es. 633028-MAR). Deve essere diversa per ogni fornitore e poi non cambia più.',
        'Le fatture doppie sono bloccate: stesso file, oppure stesso fornitore con stesso numero, data e totale, anche se importate in un\'altra struttura.',
      ] },
      { titolo: 'Controlli dei conti', punti: [
        'Alla lettura il programma rifà i conti come lo SdI: importo di ogni riga (quantità × prezzo con gli sconti), riepiloghi IVA, totale.',
        '«Da guardare» indica che qualcosa non torna: la fattura si importa lo stesso, i dettagli sono nella sua pagina.',
      ] },
      { titolo: 'Errori', punti: [
        'Fattura importata per errore (es. nella struttura sbagliata): aprila e «Annulla fattura» con il motivo. Resta nello storico e il file si può reimportare.',
        'Il file originale resta archiviato nel cloud: dalla pagina della fattura «Scarica il file originale» (serve la rete).',
      ] },
    ],
  },
  fattura: {
    titolo: 'Fattura',
    intro: 'Una fattura importata, come scritta nel file del fornitore: dati del documento, righe, riepilogo IVA e controlli dei conti.',
    sezioni: [
      { titolo: 'Cosa trovi', punti: [
        'In alto fornitore, partita IVA e sigla; i riquadri con imponibile (il costo senza IVA), IVA e totale.',
        'Righe: codice del fornitore, descrizione, quantità, unità, prezzo unitario (fino a 8 decimali), sconti, importo, IVA e DDT di arrivo.',
        'Le righe senza codice (trasporto, contributi, sconti in fondo) diventeranno «costo a parte» al carico: fuori da giacenze e budget.',
      ] },
      { titolo: 'Caricare in magazzino', punti: [
        'Nel riquadro «Carico in magazzino» ogni riga è proposta come «Merce» o «Non di magazzino» (righe senza codice, sconti, trasporto, contributi): correggi se serve.',
        'Le righe di merce già viste si abbinano da sole all\'articolo. Per le nuove: «Abbina o crea articolo» → articolo nuovo (codice del fornitore + «-» + sigla, categoria, unità e conversione) oppure un articolo esistente. Si ricorda per le prossime fatture.',
        'Manca una categoria o un\'unità di misura? Scrivila nel menu e scegli «＋ Crea …»: si crea senza lasciare la finestra e vale per tutte le strutture.',
        'Data di arrivo: proposta dal DDT delle righe; un documento di carico per ogni data. Conta per FIFO e speso.',
        'DDT già registrati: nel riquadro «DDT … ancora senza fattura» quelli citati dalla fattura sono già spuntati; spunta gli altri che la fattura paga (es. il pane consegnato ogni mattina e fatturato a fine mese). Le righe della fattura, una per DDT o riepilogative per articolo, si abbinano alle consegne: vale la fattura per quantità e prezzo; una quantità diversa è segnalata e l\'economo la ritrova in «da rivedere».',
        'Articolo creato dal DDT: sotto la riga il programma propone codice e descrizione della fattura; «Aggiorna con i dati della fattura» (resta lo stesso articolo) oppure «Lascia così».',
        'Nota di credito: il programma propone il tipo (di prezzo, oppure merce resa se parla di reso); conferma o cambia. Di prezzo: le fatture citate sono già spuntate (altrimenti scegli tu, es. premio di fine anno); una riga con l\'articolo va sui lotti di quell\'articolo, una riga generica su tutta la merce, in proporzione. «Applica la nota di credito»: il costo della merce scende e lo speso già calcolato si ricalcola. Se la fattura citata non è ancora caricata, prima caricala. Merce resa: scegli il DDT di reso dello stesso fornitore (quello citato dalla nota è già scelto) e «Abbina al reso»: il valore della nota diventa quello del reso, la differenza con il costo va sulle perdite.',
        'Prezzi: sotto ogni riga di merce il confronto con il listino (o con l\'ultimo prezzo pagato). Oltre la soglia della struttura la riga diventa arancione: controlla e spunta «Visto», con una nota se serve; senza «Visto» non si carica. Con un\'unità diversa da quella del listino il prezzo non si confronta.',
        '«Non a listino»: i codici che il listino del fornitore non ha. Non blocca: «Aggiungi al listino» li aggiunge con il prezzo della fattura.',
        'In fondo: merce + costo a parte = imponibile. Quando torna al centesimo e tutte le righe sono abbinate, «Carica in magazzino». La fattura diventa «Caricata» con i collegamenti ai documenti di carico.',
      ] },
      { titolo: 'Azioni', punti: [
        '«Stampa documento (PDF)»: copia di consultazione con fornitore, cliente (i dati societari della struttura), righe, totali e riepilogo IVA. L\'originale fiscale resta il file XML.',
        '«Scarica il file originale»: il file .xml o .p7m come importato (serve la rete).',
        '«Annulla fattura»: solo per le fatture importate per errore e non ancora caricate; resta nello storico.',
      ] },
    ],
  },
  listini: {
    titolo: 'Listini',
    intro: 'I prezzi concordati con i fornitori, senza IVA. Servono a controllare le fatture: al carico ogni riga si confronta con il prezzo di listino valido alla data della fattura.',
    sezioni: [
      { titolo: 'Come sono fatti', punti: [
        'Un listino è di un fornitore, per un anno, e vale per tutte le strutture (fornitori nazionali) oppure per una o alcune (fornitori locali o di una regione).',
        'Se per una struttura valgono due listini dello stesso fornitore, vale il più specifico (quello con meno strutture), articolo per articolo.',
        'Ogni prezzo ha la data «valido dal». Un aggiornamento cambia solo i prezzi presenti nel file; quelli di prima restano nello storico.',
        'Un listino mancante non blocca nulla: la fattura si confronta con l\'ultimo prezzo pagato a quel fornitore.',
      ] },
      { titolo: 'Caricare un listino', punti: [
        '«＋ Nuovo listino»: fornitore (anche nuovo, con partita IVA e sigla), anno, strutture. Poi «⤒ Importa da file».',
        'Il file: Excel .xlsx o .csv, una riga per articolo, prima riga con i titoli; servono codice del fornitore e prezzo senza IVA, consigliata l\'unità di misura. Nella finestra di import ci sono le istruzioni, un esempio e un modello da scaricare.',
        'File del fornitore in un formato diverso (PDF, foto, tabelle strane)? «Copia il prompt» e fallo trasformare dal tuo assistente IA, poi carica il .csv che ti restituisce.',
        'La prima volta associ le colonne del file; per quel fornitore il programma lo ricorda.',
        'Prima di importare vedi quanti articoli sono nuovi, quanti prezzi cambiano (con la variazione %) e le righe scartate con il motivo.',
      ] },
      { titolo: 'Chi fa cosa', punti: [
        'Listini di tutte le strutture: li carica e corregge l\'amministratore. Di una o alcune strutture: anche l\'economo di quelle strutture.',
        'Il magazziniere li vede e, dal carico di una fattura, aggiunge gli articoli che mancano («Non a listino») ai listini delle sue strutture; a quelli di tutte le strutture li aggiunge l\'economo.',
        'Tocca una riga per lo storico del prezzo: tutte le versioni e i prezzi pagati in fattura. Da lì «Cambia prezzo» o «Togli dal listino».',
      ] },
    ],
  },
  categorie: {
    titolo: 'Categorie merceologiche',
    intro: 'Raggruppano gli articoli (es. Dispensa, Bevande). Uguali per tutto il gruppo.',
    sezioni: [{ titolo: 'Uso', punti: [
      'Tocca una categoria per vedere tutti i suoi articoli, con giacenza e valore nel magazzino della struttura scelta in alto; da lì un tocco su un articolo apre la sua storia.',
      'Aggiungi una categoria con il campo in alto. Disattiva quelle non più usate: restano nello storico.',
    ] }],
  },
  reparti: {
    titolo: 'Reparti',
    intro: 'I reparti della struttura che ricevono merce dal magazzino centrale (cucina, sala, bar…).',
    sezioni: [{ titolo: 'Uso', punti: [
      'Destinazioni ammesse: facoltative. Se le indichi, negli spostamenti verso quel reparto si possono scegliere solo quelle.',
      'Tipo di reparto che non c\'è: scrivilo nel campo Tipo e scegli «＋ Crea …» (economo e amministratore).',
      'Un reparto si può creare anche al volo dal documento di spostamento, nel campo «Reparto che riceve».',
      'Un reparto non si cancella: si disattiva.',
    ] }],
  },
  strutture: {
    titolo: 'Strutture',
    intro: 'Le strutture del gruppo che puoi vedere, con le loro impostazioni.',
    sezioni: [{ titolo: 'Uso', punti: [
      'Materiale di consumo: al carico della fattura (senza giacenza) oppure all\'uscita dall\'economato.',
      'Soglia prezzo: oltre questa differenza (in più o in meno) dal prezzo di listino o dall\'ultimo prezzo pagato, al carico della fattura la riga è segnalata «fuori listino» e va spuntata «Visto». Di solito ±2%.',
      'Dati societari: ragione sociale, sede, P.IVA, codice fiscale, recapiti, PEC, codice SDI e indirizzo della struttura. Sono l\'intestazione dei documenti stampati; ogni struttura ha i suoi.',
    ] }],
  },
  utenti: {
    titolo: 'Utenti',
    intro: 'Le persone che usano il programma, con ruolo e strutture visibili. Serve la connessione internet.',
    sezioni: [{ titolo: 'Uso', punti: [
      'L\'amministratore crea tutti gli utenti; l\'economo solo i magazzinieri della propria struttura.',
      'Un utente non si cancella: si disattiva.',
    ] }],
  },
  registro: {
    titolo: 'Registro modifiche',
    intro: 'Ogni modifica ai dati, con prima e dopo, autore e ora. Serve la connessione internet.',
    sezioni: [{ titolo: 'Uso', punti: [
      '«Fatta il» è l\'ora del dispositivo, «Arrivata il» quella del server.',
      '«Conflitto»: due persone hanno modificato lo stesso dato senza vedersi. Vale l\'ultima arrivata; la versione superata resta qui.',
    ] }],
  },
  manuale: {
    titolo: 'Manuale',
    intro: 'La guida completa del programma: come funziona, la logica che c\'è dietro e come si usa, divisa in capitoli.',
    sezioni: [{ titolo: 'Uso', punti: [
      'Indice a sinistra (sul tablet «☰ Indice»): tocca un capitolo o una sezione per andarci.',
      '«Cerca nel manuale»: restano le sezioni che contengono le parole scritte, evidenziate.',
      '«Stampa / PDF»: stampa il manuale intero o salvalo in PDF.',
      'I capitoli si trovano anche dalla barra di ricerca in alto, nel gruppo «Manuale».',
    ] }],
  },
  'consumo-reparti': {
    titolo: 'Consumo dei reparti',
    intro: 'Consumo reale di ogni reparto nel periodo, accanto al trasferito che va nel budget. Solo informativo.',
    sezioni: [
      { titolo: 'Uso', punti: [
        'Scegli dal–al e, se vuoi, un reparto. Ogni riquadro dice quali inventari di reparto valgono come iniziale e finale.',
        'Consumo reale = inventario iniziale + trasferito − resi − inventario finale. Senza inventari tutto il trasferito è consumato.',
        '«Scorta nel reparto €» positivo: merce già spesa nel budget ma ancora nel reparto. Consumo negativo: conteggio o spostamento da controllare.',
      ] },
    ],
  },
  allergeni: {
    titolo: 'Allergeni dei prodotti',
    intro: 'I 14 allergeni di legge (Allegato II del Reg. UE 1169/2011) di ogni prodotto alimentare, presi dalla scheda tecnica del fornitore.',
    sezioni: [
      { titolo: 'Segnare gli allergeni', punti: [
        '«Da verificare»: prodotti che nessuno ha ancora controllato. Non vuol dire «senza allergeni».',
        'Tocca il prodotto, tocca gli allergeni presenti (comprese le tracce: «può contenere tracce» vale come «contiene») e premi «Salva e conferma». Se non ce n’è nessuno, salva senza toccare nulla.',
        'Li segnano l’economo e l’amministratore; lo chef li legge.',
      ] },
    ],
  },
  ingredienti: {
    titolo: 'Ingredienti',
    intro: 'Un ingrediente raccoglie i prodotti equivalenti di marche diverse (es. «Panna da cucina»). Le ricette useranno l’ingrediente.',
    sezioni: [
      { titolo: 'Uso', punti: [
        '«Nuovo ingrediente»: scrivi il nome e aggiungi i prodotti con «Aggiungi un prodotto». La ✕ toglie un prodotto.',
        'Allergeni dell’ingrediente = quelli di tutti i suoi prodotti; arancione se qualche prodotto è ancora da verificare.',
        'Li scrivono chef, economo e amministratore.',
      ] },
    ],
  },
  ricette: {
    titolo: 'Ricettario',
    intro: 'Le ricette della struttura per la stagione scelta, con gli allergeni di ogni piatto calcolati dagli ingredienti.',
    sezioni: [
      { titolo: 'Uso', punti: [
        'In alto scegli l’anno: ogni struttura ha un ricettario per stagione, che si può preparare anche prima dell’apertura («Apri il ricettario»).',
        '«Nuova ricetta» apre la scheda; tocca un piatto per vederlo o cambiarlo.',
        'Allergeni: valgono le marche presenti in magazzino; se non ce n’è nessuna, quella dell’ultimo carico. In viola quelli aggiunti a mano, arancione «da verificare».',
        'Ricettario chiuso = sola lettura: «Chiudi il ricettario» e «Riapri il ricettario» li hanno economo e amministratore.',
        '«Importa ricette»: prendi un ricettario intero di un’altra struttura o di un altro anno, oppure singole ricette dal ricettario comune.',
      ] },
    ],
  },
  'libro-allergeni': {
    titolo: 'Libro allergeni',
    intro: 'I piatti con i 14 allergeni: una riga per piatto, un pallino dove l’allergene c’è (anche in tracce). «Completo»: tutto il ricettario della stagione; «Del giorno»: i piatti di un giorno e un servizio.',
    sezioni: [
      { titolo: 'Del giorno', punti: [
        'Scegli giorno e servizio (colazione, pranzo, cena; un servizio nuovo si aggiunge scrivendolo nel menu).',
        '«Tutto il giorno» lavora sull’intera giornata: libro diviso per servizio, una scheda per servizio in «Scegli i piatti», copia dell’intera giornata.',
        '«Scegli i piatti»: spunta i piatti del ricettario e «Salva». Togliere la spunta toglie il piatto (non si cancella nulla).',
        '«Copia da…»: riprende i piatti di un altro giorno o servizio (di base lo stesso giorno della settimana scorsa) e li aggiunge; poi ritocca con «Scegli i piatti».',
        'Li scelgono economo, chef e ricevimento; il libro del giorno si stampa come quello completo.',
      ] },
      { titolo: 'Uso', punti: [
        'Nel libro completo scegli l’anno del ricettario. Il libro è sempre quello di adesso: gli allergeni si calcolano dalle ricette con le marche presenti in magazzino.',
        '«Lingue del libro»: l’italiano c’è sempre; aggiungi o togli l’inglese e le altre lingue (nome del piatto, se scritto nella ricetta, e nome degli allergeni). La scelta resta ricordata.',
        '«Stampa il libro (PDF)»: A4 orizzontale, piatti divisi per categoria, data dell’ultimo cambio in ogni pagina. «Libro in Excel» dà lo stesso libro in un foglio.',
        'I piatti in rosso sono «da verificare» (un prodotto con la scheda allergeni da confermare o un ingrediente senza prodotti): restano nel libro con gli allergeni noti finora; prima di stampare un avviso dice quanti sono.',
        'Le ricette segnate «Solo semilavorato» (es. una besciamella) non compaiono. Tocca un piatto per aprire la ricetta.',
        '«Per i cartellini elettronici»: file CSV o Excel con un piatto per riga, il codice fisso, i nomi in tutte le lingue e un Sì/No per ogni allergene, da caricare nel programma dei cartellini.',
      ] },
    ],
  },
  'ricettario-comune': {
    titolo: 'Ricettario comune',
    intro: 'Le ricette di tutte le strutture e di tutti gli anni, una riga per ogni ricetta diversa.',
    sezioni: [
      { titolo: 'Uso', punti: [
        'Una ricetta importata e non cambiata compare una volta sola: «Usata in» dice in quali ricettari.',
        'Se una copia è stata cambiata (ingredienti, quantità, procedimento o allergeni aggiunti) compare come «Nome · Struttura anno», con l’etichetta «versione cambiata». Nel suo ricettario il nome resta quello.',
        'Tocca un piatto per vederlo (le ricette delle altre strutture sono in sola lettura).',
        'Per prendere una ricetta: Ricettario della tua struttura → «Importa ricette» → «Ricettario comune».',
      ] },
    ],
  },
  ricetta: {
    titolo: 'Ricetta',
    intro: 'Nome del piatto, ingredienti e allergeni. Basta il nome con gli ingredienti: quantità, porzioni e procedimento si aggiungono quando c’è tempo.',
    sezioni: [
      { titolo: 'Uso', punti: [
        'Scrivi il nome in italiano (obbligatorio) e, se vuoi, nelle altre lingue.',
        '«Aggiungi un ingrediente» per ogni ingrediente; «Aggiungi un semilavorato» per usare un’altra ricetta (es. il ragù nelle lasagne).',
        'Sotto ogni ingrediente vedi quale marca conta e i suoi allergeni; in alto gli allergeni del piatto, aggiornati mentre scrivi.',
        '«Allergeni aggiunti a mano» per quello che non è negli ingredienti (es. sesamo nella guarnizione); il motivo è facoltativo.',
        '«Solo semilavorato»: spuntalo per le ricette che non si servono da sole (es. besciamella, fondo bruno): non entrano nel libro allergeni.',
        '«Salva» (verde) registra; «Togli dal ricettario» (rosso) la toglie senza cancellarla.',
      ] },
    ],
  },
  respinti: {
    titolo: 'Operazioni respinte',
    intro: 'Operazioni fatte su questo dispositivo che il server non ha accettato (es. permesso mancante, codice doppio). Non sono perse.',
    sezioni: [{ titolo: 'Uso', punti: ['Leggi l\'errore, rifai l\'operazione nel modo corretto, poi «Segna come visto».'] }],
  },
};

export function chiavePagina(percorso: string): string {
  if (percorso === '/') return 'principale';
  if (percorso.startsWith('/magazzino/')) return 'documento';
  if (percorso.startsWith('/fatture/')) return 'fattura';
  if (percorso === '/ricette/comune') return 'ricettario-comune';
  if (percorso === '/libro-allergeni') return 'libro-allergeni';
  if (percorso.startsWith('/ricette/')) return 'ricetta';
  const k = percorso.split('/')[1] ?? '';
  return GUIDA_PAGINE[k] ? k : 'report';
}

export const GUIDA_PROGRAMMA: Guida = {
  titolo: 'Il programma',
  intro: 'Gestionale di economato per le strutture del gruppo: magazzino centrale, spostamenti ai reparti, presenze, budget e report.',
  sezioni: [
    { titolo: 'Il percorso della merce', punti: [
      'La merce entra nel magazzino centrale (giacenza iniziale, carico manuale e, dalla Fase 3, fatture). Ogni carico crea un lotto con il suo costo.',
      'Esce verso i reparti solo con il documento di spostamento: la merce trasferita è consumata quel giorno, al valore FIFO/FEFO, sul budget della destinazione.',
      'Il materiale di consumo va direttamente sul suo budget e non entra mai nel costo pasto.',
    ] },
    { titolo: 'Budget', punti: [
      'Ogni voce ha un importo per presenza fissato a inizio stagione. Budget del giorno = presenze della base × importo.',
      'Costo pasto del giorno = budget colazione + pranzo + cena. Le medie sono sempre ponderate.',
    ] },
    { titolo: 'Ruoli', punti: [
      'Amministratore: anagrafica, strutture, utenti, budget. Direzione: legge tutto. Controllore: legge le strutture assegnate.',
      'Economo: tutto sulla propria struttura (anche più strutture). Magazziniere: movimenti di magazzino, fatture, giacenza iniziale e presenze: deve potersela cavare anche senza l\'economo.',
    ] },
    { titolo: 'Anche senza rete', punti: [
      'Si lavora anche offline: i dati restano sul dispositivo e partono da soli quando torna la rete. In alto a destra lo stato (Sincronizzato, Senza rete, operazioni in attesa).',
      'Numeri dei documenti e valori FIFO definitivi arrivano dal server alla sincronizzazione; prima sono «provvisori».',
      'Niente si cancella: si annulla o si disattiva, e ogni modifica resta nel registro.',
    ] },
  ],
};

export const GUIDA_INTERFACCIA: Guida = {
  titolo: 'Come si usa',
  intro: 'Le stesse regole valgono in tutte le pagine.',
  sezioni: [
    { titolo: 'Muoversi', punti: [
      'Menu a sinistra (sul tablet in verticale si apre con ☰). «← Indietro» in alto torna alla pagina precedente.',
      'In alto si sceglie la struttura su cui lavorare. Il pulsante «? Guida» apre questa guida, con la spiegazione della pagina in cui sei.',
      'Barra di ricerca in alto (anche con Ctrl+K): scrivi cosa vuoi fare o cosa cerchi. Trova le funzioni (es. «ddt», «spostamento», «nota di credito»), le pagine, le spiegazioni della Guida e i dati della struttura: articoli, fatture, documenti e DDT (anche per numero), reparti, categorie, listini. Frecce per scegliere, Invio per aprire, Esc per chiudere.',
    ] },
    { titolo: 'Tabelle', punti: [
      'Tocca il titolo di una colonna per ordinare: ▲ crescente, ▼ decrescente, al terzo tocco torna com\'era.',
      '«Cerca nella tabella» cerca in tutte le colonne. «Filtri» apre un filtro per colonna (testo, elenco, da/a per importi e date). «Azzera filtri» li toglie.',
      'Excel e PDF esportano le righe filtrate nell\'ordine a video, con intestazione (struttura, periodo, filtri, data, utente).',
      'Ordinando per Data, a parità di giorno va sopra l\'ultimo documento creato. La colonna «Creato il» (giorno e ora) si mostra con «Colonne».',
    ] },
    { titolo: 'Tabelle su misura (solo per te)', punti: [
      '«⚙ Colonne»: spunta le colonne da vedere e spostale con ▲ ▼. Excel e PDF seguono la stessa disposizione.',
      'Larghezza: trascina la barretta grigia tra i titoli delle colonne (diventa blu quando la prendi); doppio clic sulla barretta rimette la larghezza automatica.',
      'La tabella si riapre con l\'ordinamento che hai scelto l\'ultima volta.',
      'Tutto resta salvato sul tuo account, su qualsiasi dispositivo; gli altri utenti non lo vedono. «Ripristina come in origine» torna alla disposizione standard.',
    ] },
    { titolo: 'Colori', punti: [
      'Verde pieno: salvare. Colore principale: creare qualcosa di nuovo. Rosso: annullare o disattivare, valori negativi, sopra budget. Arancione: avvisi e modifiche non salvate. Azzurro: dove si inserisce (es. Aggiungi articoli).',
      'Le informazioni importanti sono sempre scritte anche a parole: si leggono anche in stampa in bianco e nero.',
    ] },
    { titolo: 'Suggerimenti', punti: [
      'Accanto a molte funzioni c\'è una breve spiegazione in grigio.',
      'Tieni fermo il mouse, o il dito sul tablet, per 3 secondi su una funzione, una voce del menu o il titolo di una colonna: compare un suggerimento approfondito. Tocca altrove per chiuderlo.',
    ] },
    { titolo: 'Voci nuove negli elenchi', punti: [
      'Se in un menu a tendina non trovi la voce (categoria, unità di misura, reparto, tipo di reparto), scrivila e scegli «＋ Crea …» in fondo all\'elenco: si crea senza lasciare la maschera in cui lavori.',
      'Una voce uguale a una esistente (anche con maiuscole o spazi diversi) non si crea; se ce n\'è una simile compare «Forse cercavi…».',
      'Categorie e unità: amministratore, economo e magazziniere. Reparti e tipi di reparto: amministratore ed economo. La voce vale subito per tutte le strutture; la rinomina o disattiva solo l\'amministratore.',
    ] },
    { titolo: 'Aspetto', punti: [
      'Pulsante «Aspetto» in alto a destra, accanto alla Guida: Chiara, Scura o Automatica (segue l\'impostazione del dispositivo). La scelta resta su quel dispositivo.',
    ] },
  ],
};

/** Suggerimenti approfonditi (3 secondi fermi su una funzione). */
export const AIUTI: Record<string, { titolo: string; testo: string }> = {
  guida: { titolo: 'Guida', testo: 'Apre la guida: la spiegazione della pagina in cui sei, come funziona il programma e come si usa l\'interfaccia.' },
  indietro: { titolo: 'Indietro', testo: 'Torna alla pagina precedente, con i filtri come li avevi lasciati. Se hai aperto la pagina direttamente, porta alla pagina principale. Resta sempre in alto, accanto alla struttura.' },
  aspetto: { titolo: 'Aspetto', testo: 'Chiara o Scura per lavorare con più o meno luce; Auto segue l\'impostazione del dispositivo. Vale solo per questo dispositivo.' },
  struttura: { titolo: 'Struttura', testo: 'La struttura su cui stai lavorando: tutte le pagine (documenti, giacenze, presenze, report) mostrano i suoi dati. Vedi solo le strutture assegnate.' },
  'stato-sync': { titolo: 'Sincronizzazione', testo: '«Sincronizzato»: tutto è arrivato al server. «Senza rete»: lavori sul dispositivo, i dati partono da soli quando torna la connessione. Il numero indica le operazioni ancora da inviare.' },

  'tabella.cerca': { titolo: 'Cerca nella tabella', testo: 'Cerca le parole scritte in tutte le colonne (anche importi e date come li vedi). Più parole: restano le righe che le contengono tutte. Maiuscole e accenti non contano.' },
  'tabella.filtri': { titolo: 'Filtri per colonna', testo: 'Apre sotto i titoli un filtro per ogni colonna: «contiene…» per i testi, un elenco a scelta per colonne con pochi valori, «da / a» per importi, quantità e date (formato italiano: 1.200,50). Il numero sul pulsante dice quanti filtri sono attivi.' },
  'tabella.azzera': { titolo: 'Azzera filtri', testo: 'Toglie tutti i filtri e la ricerca: tornano visibili tutte le righe.' },
  'tabella.excel': { titolo: 'Esporta in Excel', testo: 'Scarica un file .xlsx con le righe filtrate nell\'ordine a video. Importi e quantità sono numeri veri (si possono sommare in Excel), le date sono date. In testa: struttura, periodo, filtri, data e utente. Funziona anche senza rete.' },
  'tabella.pdf': { titolo: 'Esporta in PDF', testo: 'Scarica un PDF A4 orizzontale, pronto da stampare o inviare, con le righe filtrate nell\'ordine a video, i totali e i numeri di pagina. Funziona anche senza rete.' },
  'tabella.ordina': { titolo: 'Ordina per questa colonna', testo: 'Primo tocco: crescente (▲). Secondo: decrescente (▼). Terzo: torna all\'ordine iniziale. Numeri e date si ordinano come numeri e date; le celle vuote vanno sempre in fondo.' },
  'tabella.mostra-tutte': { titolo: 'Mostra tutte', testo: 'Per velocità si vedono le prime righe; questo pulsante le mostra tutte. Le esportazioni comprendono sempre tutte le righe filtrate.' },

  'magazzino.nuovo-spostamento': { titolo: 'Nuovo spostamento', testo: 'Documento di uscita dal magazzino centrale verso un reparto. La merce trasferita è consumata il giorno dello spostamento, al valore FIFO/FEFO, sul budget della destinazione scelta su ogni riga.' },
  'magazzino.scarico-consumo': { titolo: 'Scarico materiale di consumo', testo: 'Uscita diretta dal magazzino centrale sul budget materiale di consumo, senza passare dai reparti. Si usa se la struttura scarica il consumo all\'uscita dall\'economato.' },
  'magazzino.carico-manuale': { titolo: 'Carico manuale', testo: 'Fa entrare merce con il suo costo senza fattura (solo economo e amministratore). Ogni riga crea un lotto per il calcolo FIFO/FEFO.' },
  'magazzino.carico-ddt': { titolo: 'Carico da DDT', testo: 'Merce arrivata con il documento di trasporto, prima della fattura. Il prezzo è facoltativo: senza prezzo vale l\'ultimo costo noto (provvisorio). Con la fattura il DDT si abbina e prende quantità e prezzi della fattura.' },
  'principale.inventario-reparto': { titolo: 'Inventario di reparto', testo: 'Scrivi la merce contata in un reparto (cucina, bar…). Facoltativo e solo informativo: serve al consumo reale.' },
  'principale.consumo-reparti': { titolo: 'Consumo dei reparti', testo: 'Consumo reale di ogni reparto nel periodo: inventario iniziale + trasferito − resi − inventario finale, accanto al trasferito del budget.' },
  'magazzino.inventario-reparto': { titolo: 'Inventario di reparto', testo: 'Merce rimasta in un reparto, contata di solito dal suo personale e scritta da economo o magazziniere. Non cambia giacenze né budget.' },
  'inventario-reparto.reparto': { titolo: 'Reparto', testo: 'Il reparto contato. L\'elenco degli articoli propone la merce arrivata lì dall\'inventario precedente.' },
  'inventario-reparto.ora': { titolo: 'Data e ora del conteggio', testo: 'Quando il reparto ha contato la merce. Gli spostamenti registrati dopo non sono compresi: valgono per il prossimo inventario.' },
  'inventario-reparto.apri': { titolo: 'Apri inventario di reparto', testo: 'Crea l\'inventario: poi si scrivono le quantità contate, anche senza rete.' },
  'inventario-reparto.riepilogo': { titolo: 'Riepilogo', testo: 'Articoli contati, valore della merce contata all\'ultimo costo, merce arrivata al reparto e consumo reale dall\'inventario precedente.' },
  'inventario-reparto.chiudi': { titolo: 'Chiudi inventario', testo: 'Economo o magazziniere. Da chiuso vale per il consumo reale; gli articoli non contati valgono zero. Si può riaprire per correggere.' },
  'consumo-reparti.periodo': { titolo: 'Periodo', testo: 'Dal–al. Vale come inventario iniziale l\'ultimo chiuso prima del «dal», come finale l\'ultimo chiuso fino all\'«al». Senza inventari tutto il trasferito è consumato.' },
  'consumo-reparti.riepilogo': { titolo: 'Per reparto', testo: 'Inventari usati, trasferito netto (lo speso del budget) e consumo reale di ogni reparto.' },
  'principale.inventario': { titolo: 'Inventario del magazzino', testo: 'Apre un inventario del magazzino centrale (tutto o alcune categorie o articoli). Se ce n\'è uno aperto, il tasto porta lì per continuare a contare.' },
  'magazzino.inventario': { titolo: 'Inventario', testo: 'Conteggio della merce del magazzino centrale, riferito a una data e un\'ora: il lavoro non si ferma. Lo contano economo e magazzinieri, lo chiude l\'economo.' },
  'inventario.ora': { titolo: 'Data e ora di riferimento', testo: 'Il momento a cui si riferisce il conteggio (di solito adesso). La giacenza teorica è quella di quel momento: i movimenti registrati dopo non toccano l\'inventario, quelli con data precedente sì.' },
  'inventario.ambito': { titolo: 'Cosa si conta', testo: 'Tutto il magazzino (gli articoli con una giacenza), alcune categorie o alcuni articoli. Le differenze riguardano solo gli articoli contati: gli altri restano come sono.' },
  'inventario.apri': { titolo: 'Apri inventario', testo: 'Crea l\'inventario: poi si scrivono le quantità contate, anche da più dispositivi e senza rete.' },
  'inventario.riepilogo': { titolo: 'Riepilogo', testo: 'Articoli contati, valore degli ammanchi e delle eccedenze e differenza che va sulle perdite. Finché l\'inventario è aperto i valori sono stimati all\'ultimo costo.' },
  'inventario.chiudi': { titolo: 'Chiudi inventario', testo: 'Solo l\'economo. Le giacenze si portano alle quantità contate: gli ammanchi escono al costo FIFO/FEFO e le eccedenze entrano all\'ultimo costo, su «Perdite e distruzioni».' },
  'inventario.riapri': { titolo: 'Riapri', testo: 'Solo l\'economo. Le differenze smettono di contare finché non si richiude (per esempio per ricontare un reparto del magazzino).' },
  'inventario.aggiungi': { titolo: 'Articolo fuori elenco', testo: 'Merce trovata in magazzino ma non nell\'elenco da contare: cercala e scrivi la quantità.' },
  'inventario.vista': { titolo: 'Cosa mostrare', testo: 'Tutti gli articoli, solo quelli ancora da contare, quelli contati o quelli con una differenza.' },
  'inventario.teorica': { titolo: 'Giacenza teorica', testo: 'Quanta merce dovrebbe esserci all\'ora di riferimento secondo i documenti. La differenza è contata meno teorica: in rosso gli ammanchi, in blu le eccedenze.' },
  'principale.reso-reparto': { titolo: 'Reso dal reparto', testo: 'Merce che un reparto riporta al magazzino centrale (es. avanzata dopo un evento): rientra in giacenza al costo con cui era uscita e lo speso del reparto cala nel giorno del reso.' },
  'magazzino.reso-reparto': { titolo: 'Reso dal reparto', testo: 'Merce che torna da un reparto al magazzino centrale. Per ogni articolo il programma propone lo spostamento d\'origine: la merce rientra a quel costo e lo speso cala oggi, sulla stessa destinazione.' },
  'reso-reparto.origine': { titolo: 'Spostamento d\'origine', testo: 'Lo spostamento con cui la merce era uscita verso questo reparto: è proposto l\'ultimo con merce ancora da restituire. La merce rientra allo stesso costo unitario. Senza origine (merce troppo vecchia o non trovata) rientra all\'ultimo costo d\'acquisto.' },
  'reso-reparto.chi-riporta': { titolo: 'Chi riporta', testo: 'Nome di chi riconsegna la merce al magazzino. Mentre scrivi compaiono i nomi già usati per questo reparto.' },
  'principale.reso': { titolo: 'DDT di reso al fornitore', testo: 'Merce che torna al fornitore (non conforme, sbagliata, in eccesso). Esce dal magazzino senza pesare sui reparti; il valore definitivo arriva con la nota di credito.' },
  'principale.distruzione': { titolo: 'Distruzione merce', testo: 'Merce da eliminare (scaduta, avariata, rotta) con il motivo: esce dal magazzino al suo costo e va sulle perdite, o sul budget che scegli.' },
  'magazzino.reso': { titolo: 'DDT di reso', testo: 'Merce restituita al fornitore. Escono prima i lotti della fattura indicata; il valore del reso è proposto dal costo e lo fissa poi la nota di credito. Si stampa come DDT con i dati di trasporto.' },
  'magazzino.distruzione': { titolo: 'Distruzione', testo: 'Merce eliminata con il motivo. Esce al costo FIFO/FEFO sulle «Perdite e distruzioni» o sulla destinazione scelta riga per riga.' },
  'reso.fattura': { titolo: 'Fattura d\'acquisto', testo: 'Facoltativa. Se la indichi escono prima i lotti arrivati con quella fattura, al loro costo, e il valore del reso è proposto da lì. Senza fattura la merce esce in FIFO/FEFO come uno spostamento.' },
  'reso.trasporto': { titolo: 'Dati di trasporto', testo: 'Destinatario, causale, trasportatore, ritiro, colli, peso, aspetto dei beni, porto: vanno sul DDT stampato. Nessuno è obbligatorio; quelli vuoti non si stampano.' },
  'reso.valore': { titolo: 'Valore del reso', testo: 'Euro per unità, senza IVA, che il fornitore dovrebbe riconoscere: proposto dal costo della merce. Vuoto = il costo. Quando arriva la nota di credito vale la nota; la differenza con il costo va sulle perdite.' },
  'distruzione.motivo': { titolo: 'Motivo della distruzione', testo: 'Scaduto, avariato, rotto, richiamo del produttore… Se il motivo non c\'è scrivilo e scegli «＋ Crea»: vale subito per tutte le strutture. I dettagli vanno nelle note.' },
  'distruzione.destinazione': { titolo: 'Dove va il costo', testo: 'Proposto «Perdite e distruzioni». Puoi scegliere un altro budget quando la merce si è rovinata durante il servizio (es. cena): allora conta come speso di quel pasto.' },
  'principale.carico-ddt': { titolo: 'Carico da DDT', testo: 'Registra subito la merce arrivata con il DDT, anche senza prezzo: così è in giacenza e si può spostare ai reparti. Quando arriva la fattura il DDT si abbina dalla pagina della fattura.' },
  'ddt.fornitore': { titolo: 'Fornitore del DDT', testo: 'Chi ha consegnato la merce. Se non c\'è, scrivi il nome e scegli «＋ Crea»: servono la partita IVA (sul DDT) e la sigla, così la sua fattura lo riconosce.' },
  'ddt.numero': { titolo: 'Numero del DDT', testo: 'Come è scritto sul documento di trasporto: serve ad abbinarlo da solo alla fattura che lo cita. Lo stesso DDT non si registra due volte.' },
  'ddt.articolo-nuovo': { titolo: 'Articolo nuovo dal DDT', testo: 'Per un prodotto che non c\'è ancora in anagrafica: codice del fornitore + sigla, categoria e unità. Con la fattura potrai aggiornare codice e descrizione con i suoi dati.' },
  manuale: { titolo: 'Manuale', testo: 'La guida completa del programma, con indice, ricerca e stampa. Si apre anche dal menu e dalla barra di ricerca.' },
  'manuale.cerca': { titolo: 'Cerca nel manuale', testo: 'Scrivi una o più parole: restano solo le sezioni che le contengono tutte, con le parole evidenziate. Maiuscole e accenti non contano.' },
  'manuale.stampa': { titolo: 'Stampa / PDF', testo: 'Stampa il manuale intero (senza menu e barra in alto). Per un PDF scegli la stampante «Salva come PDF».' },
  'menu.manuale': { titolo: 'Manuale', testo: 'La guida completa del programma, divisa in capitoli, con indice e ricerca.' },
  'ricerca': { titolo: 'Cerca nel programma', testo: 'Scrivi cosa vuoi fare (es. «ddt», «presenze», «nota di credito») o cosa cerchi (un articolo, un numero di fattura o di documento, un DDT, un reparto). Invio apre il primo risultato; con le frecce scegli gli altri. Funziona anche senza rete. Scorciatoia: Ctrl+K.' },
  'nota.tipo': { titolo: 'Tipo della nota di credito', testo: 'Di prezzo (sconto, abbuono, differenza di prezzo): abbassa il costo della merce già caricata. Merce resa: accredita merce restituita e si abbina al DDT di reso. Il programma propone; tu confermi o cambi.' },
  'nota.reso': { titolo: 'DDT di reso della nota', testo: 'I resi di questo fornitore che non hanno ancora la nota di credito. Quello citato dalla nota (nel file o nella causale) è già scelto; altrimenti scegli tu. Se non c\'è, prima registra il reso dal Magazzino.' },
  'nota.abbina-reso': { titolo: 'Abbina al reso', testo: 'Il valore della nota (imponibile, senza IVA) diventa il valore del reso, diviso sulle sue righe in proporzione. La differenza con il costo della merce uscita va sulle perdite (in meno se il fornitore riconosce di più). Annullando la nota il reso torna al valore scritto.' },
  'nota.fatture': { titolo: 'Fatture su cui va l\'abbuono', testo: 'Quelle citate dalla nota sono già spuntate. Se la nota non ne cita (premio di fine anno, sconto sul volume) scegli tu le fatture dello stesso fornitore: l\'abbuono si divide in proporzione sulla loro merce. Devono essere già caricate in magazzino.' },
  'nota.applica': { titolo: 'Applica la nota di credito', testo: 'Registra gli abbuoni sui lotti delle fatture scelte: il costo della merce scende, le uscite già fatte da quei lotti si ricalcolano e lo speso nel Report scende. Annullando la nota gli abbuoni si annullano.' },
  'carico.ddt': { titolo: 'DDT da abbinare', testo: 'Merce di questo fornitore già entrata con il carico da DDT e ancora senza fattura. Quelli citati dalla fattura sono già spuntati. Le righe dei DDT scelti prendono quantità e prezzi della fattura e lo speso dei giorni passati si ricalcola.' },
  'carico.articolo-ddt': { titolo: 'Completa l\'articolo dal DDT', testo: 'L\'articolo è nato dal DDT: la fattura ha codice e descrizione definitivi. Resta lo stesso articolo, con tutte le sue righe; la modifica va nel registro.' },
  'magazzino.giacenza-iniziale': { titolo: 'Giacenza iniziale', testo: 'Le rimanenze di inizio stagione, con il loro costo. Si fa una volta all\'apertura (solo economo e amministratore).' },
  'magazzino.contiene': { titolo: 'Contiene l\'articolo', testo: 'Mostra solo i documenti del periodo che contengono l\'articolo scelto e aggiunge due colonne: quantità e valore di quell\'articolo in ogni documento, con il totale. Da qui si apre anche la storia completa dell\'articolo.' },
  'magazzino.periodo': { titolo: 'Periodo', testo: 'Stagione: dall\'apertura a oggi (com\'è all\'apertura della pagina). Ultimi 7 giorni: il lavoro recente. Tutto lo storico: ogni documento della struttura.' },
  'magazzino.storia': { titolo: 'Storia completa', testo: 'Apre la storia dell\'articolo: ogni entrata e uscita in ordine di data, la giacenza dopo ogni movimento, e dove è andato per reparto e destinazione.' },

  'documento.aggiungi': { titolo: 'Aggiungi articoli', testo: 'Scrivi una parte del codice o della descrizione e tocca l\'articolo: si aggiunge in fondo con la quantità da compilare. Con il lettore di codici a barre basta leggere il codice: Invio aggiunge il primo risultato. ↑ ↓ scelgono un altro risultato. Accanto a ogni risultato vedi la giacenza attuale. Dopo l\'aggiunta il cursore va sulla quantità: con Invio passi da un campo all\'altro senza mouse.' },
  'documento.salva': { titolo: 'Salva', testo: 'Registra il documento sul dispositivo: è subito valido e parte verso il server appena c\'è rete. Il server assegna il numero definitivo e ricalcola i valori. Le correzioni restano nel registro modifiche.' },
  'documento.annulla-modifiche': { titolo: 'Annulla modifiche', testo: 'Scarta le modifiche non salvate e mostra di nuovo il documento com\'è registrato. Non annulla il documento.' },
  'documento.annulla-documento': { titolo: 'Annulla documento', testo: 'Il documento non si cancella: resta nello storico come «annullato», con il motivo, e smette di contare in giacenze, valori e report. Si usa per un documento fatto per errore.' },
  'documento.giacenza': { titolo: 'Giacenza', testo: 'Prima casella: giacenza di oggi del magazzino centrale senza questo documento. Seconda: quanto resta dopo le righe del documento (più righe dello stesso articolo si sommano). Se è negativa diventa rossa: si può salvare lo stesso (D1), il valore resta provvisorio fino al prossimo carico.' },
  'documento.destinazione': { titolo: 'Destinazione', testo: 'Il budget su cui va lo speso della riga (colazione, pranzo, cena, AI bar…). Facoltativa: senza destinazione la riga conta nel reparto ma in nessun budget e compare nel Report come «speso non attribuito», da sistemare dopo.' },
  'documento.quantita': { titolo: 'Quantità', testo: 'Fino a 3 decimali, con la virgola (es. 2,5). Se l\'articolo ha due unità (es. CT e LT) scegli quella che usi: il programma converte nell\'unità di uscita e lo mostra accanto. Il tasto U cambia unità senza mouse; Invio passa al campo successivo.' },
  'documento.togli': { titolo: 'Togli riga', testo: 'In un documento nuovo toglie la riga. In un documento salvato la riga resta visibile come annullata (non conta più): ↺ la ripristina.' },

  'report.periodo': { titolo: 'Periodo del report', testo: 'Il report si apre sulla stagione intera fino a oggi. Puoi restringere con Dal / Al o con i pulsanti rapidi. Medie e scostamenti si ricalcolano sul periodo scelto.' },
  'report.ambito': { titolo: 'Struttura o gruppo', testo: 'Struttura: solo quella scelta in alto. Gruppo: tutte le strutture che puoi vedere, con una tabella di confronto.' },

  'giacenze.zero': { titolo: 'Mostra anche a zero', testo: 'Include gli articoli con giacenza zero, utili per vedere cosa è esaurito.' },
  'storia.articolo': { titolo: 'Articolo', testo: 'Scegli l\'articolo di cui vedere la storia: cerca per codice o descrizione.' },
  'storia.annullati': { titolo: 'Mostra anche gli annullati', testo: 'Aggiunge all\'elenco i movimenti di documenti o righe annullati, in grigio. Non contano nella giacenza né nei totali.' },

  'presenze.importa': { titolo: 'Importa da file', testo: 'Carica il file esportato dal gestionale alberghiero (.csv o .xlsx) con le presenze per pasto. La prima volta associ le colonne; la scelta resta per i prossimi import. I giorni già presenti vengono sostituiti e la versione precedente resta nel registro.' },
  'presenze.inserisci': { titolo: 'Inserisci un giorno', testo: 'Presenze a mano: conteggi per pasto, oppure arrangiamenti BB/HB/FB/AI che il programma converte (colazione = tutti, pranzo = FB+AI, cena = HB+FB+AI).' },
  'budget.nuova-stagione': { titolo: 'Nuova stagione', testo: 'Crea la stagione dell\'anno per la struttura: apertura, chiusura ed eventuale pre-apertura con forfait. Una sola stagione per anno.' },
  'budget.importi': { titolo: 'Importi unitari', testo: 'Euro per presenza di ogni voce di budget, fissati a inizio stagione e invariati in stagione. Li inserisce l\'amministratore.' },

  // menu a sinistra
  'menu.principale': { titolo: 'Pagina principale', testo: 'Cosa c\'è da fare oggi, i percorsi a passi e i maxi tasti del lavoro di tutti i giorni. Si apre dopo ogni accesso.' },
  'principale.riepilogo': { titolo: 'Le tue strutture', testo: 'Un riquadro per ogni struttura che segui: avvisi aperti e costo pasto di ieri. «Lavora su questa» la sceglie per tutte le pagine.' },
  'principale.avvisi': { titolo: 'Da fare', testo: 'Compaiono solo quando c\'è qualcosa da sistemare nella struttura scelta. Il pulsante di ogni avviso porta dove si risolve.' },
  'allergeni.vista': { titolo: 'Quali prodotti', testo: 'Da verificare: prodotti senza controllo della scheda tecnica. Verificati: già controllati. Tutti: l’elenco completo dei prodotti alimentari (il materiale di consumo non ha allergeni).' },
  'allergeni.scelta': { titolo: 'Allergeni', testo: 'Tocca gli allergeni presenti secondo la scheda tecnica, comprese le tracce. Tenendo il dito su un allergene leggi cosa comprende.' },
  'allergeni.salva': { titolo: 'Salva e conferma', testo: 'Salva gli allergeni e segna il prodotto come verificato, con il tuo nome e l’ora.' },
  'ingredienti.nuovo': { titolo: 'Nuovo ingrediente', testo: 'Un gruppo di prodotti equivalenti (es. «Panna da cucina»): le ricette useranno l’ingrediente, così se cambia la marca gli allergeni dei piatti si aggiornano da soli.' },
  'ingredienti.prodotto': { titolo: 'Aggiungi un prodotto', testo: 'Cerca il prodotto per nome o codice: entra nell’ingrediente con i suoi allergeni.' },
  'ricette.anno': { titolo: 'Anno del ricettario', testo: 'Ogni struttura ha un ricettario per stagione. «(da aprire)» = non c’è ancora: si apre con «Apri il ricettario», anche prima dell’apertura della stagione.' },
  'ricette.apri': { titolo: 'Apri il ricettario', testo: 'Crea il ricettario della struttura per l’anno scelto. Poi si aggiungono le ricette.' },
  'ricette.comune': { titolo: 'Ricettario comune', testo: 'Le ricette di tutte le strutture e di tutti gli anni, senza doppioni: da qui si vede cosa si può importare.' },
  'ricette.importa': { titolo: 'Importa ricette', testo: 'Copia nel ricettario aperto un ricettario intero (di qualsiasi struttura e anno) oppure singole ricette del ricettario comune. Le copie sono indipendenti: cambiarle non tocca l’originale.' },
  'ricette.importa-origine': { titolo: 'Da dove', testo: 'Ricettario comune: scegli le singole ricette. Un ricettario: arriva tutto spuntato, tranne i piatti che ci sono già («già c’è»). I semilavorati arrivano da soli; se nel ricettario ce n’è già uno con lo stesso nome si usa quello.' },
  'ricette.importa-conferma': { titolo: 'Importa', testo: 'Copia le ricette spuntate (e i loro semilavorati) nel ricettario. Ogni copia ricorda da dove viene.' },
  'ricetta.origine': { titolo: 'Provenienza', testo: 'Il ricettario della ricetta e, se è stata importata, da quale struttura e anno viene. Le ricette di altre strutture si leggono soltanto.' },
  'ricette.chiudi': { titolo: 'Chiudi il ricettario', testo: 'A fine stagione: il ricettario resta consultabile ma in sola lettura. Si può riaprire. Lo fanno economo e amministratore.' },
  'ricette.riapri': { titolo: 'Riapri il ricettario', testo: 'Torna modificabile. Gli allergeni dei piatti si ricalcolano: se nel frattempo sono cambiati, arriva l’avviso.' },
  'principale.avvisi-allergeni': { titolo: 'Allergeni dei piatti cambiati', testo: 'Il programma ricalcola da solo gli allergeni dei piatti (marca nuova o finita in magazzino, nuovo carico, scheda di un prodotto corretta, ricetta cambiata). Se cambiano, compare qui cosa è cambiato (+ in arancione, − in grigio) e perché. «Visto» vale solo per te: ognuno segna i suoi.' },
  'principale.chiusura-ricettario': { titolo: 'Chiudere il ricettario?', testo: 'Dalla data di chiusura della stagione (Budget e stagione) il programma chiede all’economo se chiudere il ricettario. «Tienilo aperto»: la domanda torna dopo 30 giorni.' },
  'ricette.nuova': { titolo: 'Nuova ricetta', testo: 'Apre la scheda di un piatto nuovo: basta il nome e gli ingredienti, il resto si aggiunge quando c’è tempo.' },
  'ricetta.allergeni': { titolo: 'Allergeni del piatto', testo: 'Calcolati dagli ingredienti e dai semilavorati, più quelli aggiunti a mano (viola). «Da verificare» (arancione) con il motivo: una marca senza scheda verificata, un ingrediente senza prodotti, nessun ingrediente.' },
  'ricetta.nome': { titolo: 'Nome del piatto', testo: 'In italiano, obbligatorio. Nello stesso ricettario due piatti non possono avere lo stesso nome.' },
  'ricetta.lingue': { titolo: 'Nome nelle altre lingue', testo: 'Servirà al libro allergeni e ai cartellini del buffet. Le lingue le aggiunge l’amministratore.' },
  'ricetta.categoria': { titolo: 'Categoria', testo: 'Antipasti, primi, secondi… Se manca, scrivila e scegli «＋ Crea»: vale subito per tutti.' },
  'ricetta.solo-semilavorato': { titolo: 'Solo semilavorato', testo: 'Spunta se la ricetta non si serve da sola (es. besciamella): non entra nel libro allergeni né tra i piatti del giorno. I piatti che la usano prendono comunque i suoi allergeni.' },
  'libro.vista': { titolo: 'Completo o del giorno', testo: 'Completo: tutti i piatti del ricettario della stagione. Del giorno: solo i piatti scelti per un giorno e un servizio.' },
  'libro.giorno': { titolo: 'Giorno e servizio', testo: 'Il giorno e il servizio (colazione, pranzo, cena…) di cui fare il libro. Il ricettario è quello dell’anno del giorno.' },
  'libro.servizio': { titolo: 'Servizio', testo: '«Tutto il giorno» per l’intera giornata, oppure colazione, pranzo, cena… Se manca (es. «Snack in piscina») scrivilo e aggiungilo: vale per tutte le strutture.' },
  'libro.scegli': { titolo: 'Scegli i piatti', testo: 'Spunta i piatti del ricettario serviti in questo giorno e servizio, poi «Salva».' },
  'libro.copia': { titolo: 'Copia da…', testo: 'Aggiunge i piatti di un altro giorno o servizio (di base lo stesso giorno della settimana scorsa). Da un altro anno i piatti si cercano per nome.' },
  'libro.anno': { titolo: 'Anno', testo: 'Il ricettario della stagione da cui si fa il libro.' },
  'libro.lingue': { titolo: 'Lingue del libro', testo: 'L’italiano c’è sempre. Le altre lingue aggiungono il nome del piatto (se scritto nella ricetta) e il nome degli allergeni. La scelta resta ricordata per te.' },
  'libro.aggiornato': { titolo: 'Aggiornato al', testo: 'L’ultimo cambio tra ricette, ingredienti dei piatti e allergeni dei prodotti usati. Il libro si calcola sempre al momento.' },
  'libro.pdf': { titolo: 'Stampa il libro', testo: 'PDF A4 orizzontale: piatti per categoria, un pallino per ogni allergene, data di aggiornamento in ogni pagina. I piatti da verificare sono in rosso.' },
  'libro.excel': { titolo: 'Excel', testo: 'Lo stesso libro in un foglio Excel, con una colonna per allergene, i piatti da verificare in rosso e il perché.' },
  'libro.cartellini': { titolo: 'Per i cartellini elettronici', testo: 'File CSV o Excel da caricare nel programma dei cartellini elettronici (qualsiasi marca): un piatto per riga con il codice fisso (uguale negli anni, anche nelle copie importate), nomi in tutte le lingue, allergeni a parole e Sì/No per ognuno dei 14.' },
  'principale.libro': { titolo: 'Libro allergeni', testo: 'Tutti i piatti della stagione con i 14 allergeni, da stampare o esportare in Excel.' },
  'ricetta.porzioni': { titolo: 'Porzioni', testo: 'Facoltativo: per quante porzioni sono le quantità scritte sotto.' },
  'ricetta.ingrediente': { titolo: 'Aggiungi un ingrediente', testo: 'Cerca l’ingrediente (es. «Panna da cucina»). Se non c’è, crealo nella pagina «Ingredienti».' },
  'ricetta.semilavorato': { titolo: 'Aggiungi un semilavorato', testo: 'Un’altra ricetta dello stesso ricettario (es. il ragù dentro le lasagne): i suoi allergeni passano al piatto. Non compaiono le ricette che creerebbero un giro chiuso.' },
  'ricetta.quantita': { titolo: 'Quantità', testo: 'Facoltativa, mai obbligatoria: si può scrivere anche dopo. Numeri all’italiana (0,25).' },
  'ricetta.aggiunti': { titolo: 'Allergeni aggiunti a mano', testo: 'Solo per aggiungere (es. guarnizione, contaminazione in cucina); il motivo si può scrivere ma non è obbligatorio. Quelli calcolati dagli ingredienti non si tolgono mai.' },
  'ricetta.procedimento': { titolo: 'Procedimento', testo: 'Facoltativo: come si prepara il piatto.' },
  'ricetta.togli': { titolo: 'Togli dal ricettario', testo: 'La ricetta non si cancella: esce dal ricettario. Se è un semilavorato di un altro piatto, prima va tolta da lì.' },
  'principale.ricettario': { titolo: 'Ricettario', testo: 'Le ricette della tua struttura per la stagione, con gli allergeni dei piatti.' },
  'utenti.scrive-ricette': { titolo: 'Può scrivere le ricette', testo: 'Per un account del ricevimento (segreteria, assistente alla direzione) che costruisce il ricettario con le ricette passate dallo chef. Lo danno economo e amministratore.' },
  'principale.ingredienti': { titolo: 'Ingredienti', testo: 'Gruppi di prodotti equivalenti con i loro allergeni.' },
  'principale.allergeni': { titolo: 'Allergeni dei prodotti', testo: 'Allergeni di ogni prodotto dalla scheda tecnica; quelli da verificare li controlla l’economo.' },
  aggiornamento: { titolo: 'Versione nuova del programma', testo: 'Il programma controlla da solo se c\'è una versione nuova: all\'apertura, ogni 30 minuti e quando torni sull\'app. Se la trova compare questo avviso: salva il lavoro in corso e tocca «Aggiorna ora» (l\'app si ricarica in pochi secondi, i dati salvati restano). «Più tardi» lo nasconde per mezz\'ora; la versione nuova si installa comunque alla prossima apertura dell\'app.' },
  'principale.rivedere': { titolo: 'Da rivedere', testo: 'Per il controllore (anche l\'F&B manager): solo gli ingredienti creati o cambiati dallo chef, da controllare con i prodotti collegati. Per l\'economo: quello che i magazzinieri hanno fatto in autonomia dall\'ultima volta che hai segnato «visto»: giacenze iniziali, fatture caricate, presenze, articoli, categorie e unità nuove; dal 03/12/2026 anche gli ingredienti creati o cambiati dallo chef. Il lavoro vale già: qui lo controlli. Ogni riga dice cosa è cambiato (per le presenze giorno e numeri); toccandola si apre la pagina con quell\'elemento evidenziato per qualche secondo.' },
  'principale.rivedere-voce': { titolo: 'Visto', testo: 'Toglie dall\'elenco solo questa voce. Se il magazziniere modifica di nuovo lo stesso dato, la voce ricompare.' },
  'principale.report': { titolo: 'Costo pasto', testo: 'Speso contro budget del costo pasto (colazione + pranzo + cena) di ieri e della stagione fino a ieri. Il dettaglio è nel Report.' },
  'principale.percorso-fatture': { titolo: 'Caricare le fatture', testo: 'Per ogni fattura da caricare: 1 importata, 2 articoli abbinati (quante righe mancano), 3 carico in magazzino. «Continua» apre la fattura al punto giusto.' },
  'principale.percorso-avvio': { titolo: 'Avvio della stagione', testo: 'I passi per partire con la stagione. Si spuntano da soli quando i dati ci sono; i passi che spettano ad altri ruoli lo dicono tra parentesi.' },
  'principale.area-uscite': { titolo: 'Uscite dal magazzino', testo: 'Lo spostamento è l\'unico modo per far uscire merce verso i reparti; lo scarico porta il materiale di consumo direttamente sul suo budget.' },
  'principale.area-entrata': { titolo: 'Merce in entrata', testo: 'Fatture da importare e caricare, giacenza iniziale di inizio stagione e (per l\'economo) carico manuale.' },
  'principale.spostamento': { titolo: 'Nuovo spostamento', testo: 'Merce dal magazzino centrale a un reparto: è consumata nel giorno dello spostamento, sul budget della destinazione.' },
  'principale.scarico': { titolo: 'Scarico materiale di consumo', testo: 'Materiale di consumo dal magazzino centrale direttamente sul suo budget, senza passare dai reparti.' },
  'principale.fatture': { titolo: 'Fatture', testo: 'Importa le fatture elettroniche e caricale in magazzino. Il numero arancione dice quante sono ancora da caricare.' },
  'principale.giacenza': { titolo: 'Giacenza iniziale', testo: 'Rimanenze di inizio stagione con il loro costo. La può fare anche il magazziniere; l\'economo la ritrova in «Da rivedere».' },
  'principale.carico-manuale': { titolo: 'Carico manuale', testo: 'Merce entrata senza fattura da importare (solo economo).' },
  'principale.presenze': { titolo: 'Presenze del giorno', testo: 'Inserisci o importa le presenze: sono la base del budget. Il numero arancione dice quanti giorni mancano.' },
  'menu.report': { titolo: 'Report budget', testo: 'Speso contro budget per ogni voce e per il costo pasto, con medie ponderate, progressivi, proiezione a fine stagione, dove va lo speso e giorni da controllare. Si apre sulla stagione intera.' },
  'menu.magazzino': { titolo: 'Magazzino', testo: 'Elenco dei documenti di magazzino (spostamenti, scarichi, carichi, giacenze iniziali) e creazione di nuovi documenti. Qui si cerca anche dentro il contenuto dei documenti.' },
  'documento.stampa': { titolo: 'Stampa documento (PDF)', testo: 'Crea il PDF completo del documento salvato: in testa i dati societari della struttura, poi tutte le righe, i totali, i riepiloghi (IVA o per destinazione), le note e gli spazi per le firme. Per spostamenti e scarichi scegli se stampare i valori in euro (copia per l\'ufficio) o no (copia per il reparto). Funziona anche senza rete.' },
  'strutture.societa': { titolo: 'Dati societari', testo: 'La società a cui appartiene la struttura: compare in testa a ogni documento stampato (spostamenti, carichi, fatture, DDT di reso). Se le strutture sono di società diverse, ognuna ha i suoi dati.' },
  'articolo.storia': { titolo: 'Storia dei movimenti', testo: 'Entrate, uscite e giacenza progressiva dell\'articolo nella struttura scelta, con i riepiloghi per reparto e destinazione.' },
  'articolo.scheda': { titolo: 'Scheda articolo', testo: 'I dati che definiscono l\'articolo: codice, descrizione, categoria, unità e conversione, materiale di consumo, FEFO, codici dei fornitori abbinati. Li correggono economo e amministratore, da qualsiasi postazione; gli altri li vedono.' },
  'menu.listini': { titolo: 'Listini', testo: 'I prezzi dei fornitori senza IVA, con lo storico. Servono a controllare i prezzi delle fatture al carico.' },
  'listini.info-file': { titolo: 'Come preparare il file', testo: 'Formati accettati, colonne e titoli che il programma riconosce da solo, un esempio e un modello da scaricare: per preparare il file del listino senza intoppi.' },
  'listini.nuovo': { titolo: 'Nuovo listino', testo: 'Scegli il fornitore (o creane uno nuovo con partita IVA e sigla), l\'anno e le strutture a cui vale. Poi importi il file dei prezzi.' },
  'listini.fornitore': { titolo: 'Fornitore', testo: 'I fornitori arrivano dalle fatture importate. Se non c\'è ancora, scegli «Fornitore nuovo».' },
  'listini.vale': { titolo: 'Vale per', testo: 'Tutte le strutture (fornitori nazionali) o solo alcune (fornitori locali o di una regione). Con due listini validi per una struttura vale il più specifico.' },
  'listini.importa': { titolo: 'Importa da file', testo: 'Carica il listino completo o un aggiornamento con poche righe (Excel o CSV). Cambiano solo i prezzi presenti nel file, dalla data scelta; i precedenti restano nello storico.' },
  'listini.a-mano': { titolo: 'Prezzo a mano', testo: 'Un articolo nuovo o un prezzo cambiato, senza file: codice del fornitore, prezzo senza IVA e data «valido dal».' },
  'listini.file': { titolo: 'File del fornitore', testo: 'Excel .xlsx o .csv, una riga per articolo, prima riga con i titoli. Servono il codice del fornitore e il prezzo senza IVA. Le istruzioni complete sono qui sopra.' },
  'listini.valido-dal': { titolo: 'Prezzi validi dal', testo: 'Le fatture con data da questo giorno in poi si confrontano con questi prezzi. Primo caricamento: 1° gennaio dell\'anno del listino; aggiornamenti: di solito oggi o il giorno indicato dal fornitore.' },
  'listini.modello': { titolo: 'Modello', testo: 'Un file .csv d\'esempio con i titoli giusti: aprilo con Excel, sostituisci le righe con quelle del fornitore e salvalo.' },
  'prompt-ia': { titolo: 'Assistente IA', testo: 'Se hai un assistente di intelligenza artificiale (ChatGPT, Claude, Gemini, Copilot…), copia il prompt, incollalo e allega il file: ti restituisce il file nel formato che il programma legge. Controlla l\'anteprima prima di importare.' },
  'carico.visto': { titolo: 'Visto', testo: 'Il prezzo pagato è oltre la soglia rispetto al listino (o all\'ultimo prezzo pagato). Spunta dopo averlo controllato; la nota resta sulla riga della fattura e l\'economo la ritrova in «da rivedere».' },
  'carico.non-a-listino': { titolo: 'Non a listino', testo: 'Aggiunge al listino del fornitore i codici che mancano, con il prezzo di questa fattura, valido dalla data della fattura.' },
  'menu.fatture': { titolo: 'Fatture', testo: 'Fatture elettroniche dei fornitori: si importano i file (.xml, .p7m, .zip), si leggono riga per riga con i controlli dei conti e si archiviano. Le doppie sono bloccate.' },
  'fatture.importa': { titolo: 'Importa fatture', testo: 'Apre la finestra di import: scegli uno o più file .xml, .p7m o .zip. Prima di salvare vedi l\'anteprima, le fatture bloccate perché doppie e i fornitori nuovi di cui confermare la sigla.' },
  'fatture.file': { titolo: 'File delle fatture', testo: 'I file come arrivano dal cassetto fiscale o dal fornitore: XML, XML firmato (.p7m) o archivi .zip, anche molti insieme. Vengono letti su questo dispositivo, anche senza rete.' },
  'fatture.sigla': { titolo: 'Sigla del fornitore', testo: 'Le lettere che finiranno nel codice degli articoli di questo fornitore (codice del fornitore + «-» + sigla, es. 633028-MAR). Proposta dalle prime 3 lettere del nome senza S.r.l., F.lli e simili; diversa per ogni fornitore. Dopo il primo import non cambia più.' },
  'fatture.conferma': { titolo: 'Importa', testo: 'Salva le fatture non bloccate con le loro righe e il file originale. Le fatture restano «da caricare»: la merce entra in magazzino con il carico, dalla pagina di ogni fattura.' },
  'carico.tipo': { titolo: 'Merce o non di magazzino', testo: '«Merce» entra in magazzino e va abbinata a un articolo. «Non di magazzino» (trasporto, contributi, imballi, sconti in fondo): costo a parte della fattura, fuori da giacenze e budget. Il programma propone; tu correggi riga per riga.' },
  'carico.abbina': { titolo: 'Abbina o crea articolo', testo: 'Per una riga nuova: crea l\'articolo (codice del fornitore + «-» + sigla, categoria, unità e conversione) oppure abbinala a un articolo che esiste già. L\'abbinamento si ricorda: le prossime fatture di questo fornitore si abbinano da sole.' },
  'carico.data': { titolo: 'Data di arrivo', testo: 'Il giorno in cui la merce entra in magazzino: proposto dal DDT delle righe (senza DDT, la data della fattura). Conta per il FIFO e per lo speso dei giorni. Un documento di carico per ogni data.' },
  'carico.carica': { titolo: 'Carica in magazzino', testo: 'Crea i documenti «carico da fattura» (uno per data di arrivo) con le righe di merce al loro costo senza IVA. Si attiva quando tutte le righe di merce sono abbinate, i prezzi fuori listino sono stati visti e merce + costo a parte tornano al centesimo con l\'imponibile. Finché è grigio, il riquadro arancione sotto dice cosa manca.' },
  'fattura.sigla': { titolo: 'Sigla del fornitore', testo: 'La sigla usata nei codici degli articoli di questo fornitore. La cambia solo l\'amministratore.' },
  'fattura.originale': { titolo: 'Scarica il file originale', testo: 'Scarica il file della fattura così come è stato importato (.xml o .p7m firmato), conservato nel cloud. Serve la connessione internet.' },
  'fattura.annulla': { titolo: 'Annulla fattura', testo: 'Per una fattura importata per errore (es. nella struttura sbagliata): non si cancella, resta «annullata» nello storico e il file si può reimportare.' },
  'menu.giacenze': { titolo: 'Giacenze', testo: 'Quanto c\'è oggi nel magazzino centrale, articolo per articolo, con valore, costo medio e ultimo costo. Gli articoli in rosso sono «scoperti».' },
  'menu.storia': { titolo: 'Storia articolo', testo: 'Tutti i movimenti di un articolo: quando è entrato, quanto, dove e quando è uscito, con la giacenza dopo ogni movimento e i riepiloghi per reparto e destinazione.' },
  'menu.presenze': { titolo: 'Presenze', testo: 'Presenze giornaliere per pasto (colazione, pranzo, cena, AI): si importano dal file del gestionale alberghiero o si inseriscono a mano. Sono la base del budget.' },
  'menu.budget': { titolo: 'Budget e stagione', testo: 'Date di stagione, importi unitari di ogni voce di budget e tipi di budget del gruppo.' },
  'menu.articoli': { titolo: 'Articoli', testo: 'Anagrafica degli articoli, uguale per tutto il gruppo: codice, descrizione, categoria, unità di misura, materiale di consumo, FEFO.' },
  'menu.categorie': { titolo: 'Categorie', testo: 'Categorie merceologiche che raggruppano gli articoli, usate anche nel report «per categoria».' },
  'menu.reparti': { titolo: 'Reparti', testo: 'I reparti della struttura che ricevono merce (cucina, sala, bar…), con le eventuali destinazioni ammesse.' },
  'menu.strutture': { titolo: 'Strutture', testo: 'Le strutture del gruppo che puoi vedere e le loro impostazioni (materiale di consumo, soglia prezzo).' },
  'menu.utenti': { titolo: 'Utenti', testo: 'Le persone che usano il programma, con ruolo e strutture. Serve la connessione internet.' },
  'menu.registro': { titolo: 'Registro modifiche', testo: 'Chi ha cambiato cosa e quando, con il valore prima e dopo. Evidenzia i conflitti tra modifiche fatte senza rete.' },
  'menu.respinti': { titolo: 'Operazioni respinte', testo: 'Operazioni fatte su questo dispositivo che il server non ha accettato: non sono perse, sono qui da ricontrollare.' },
  respinte: { titolo: 'Operazioni respinte', testo: 'Il server non ha accettato alcune operazioni fatte su questo dispositivo (es. permesso mancante, codice doppio). Non sono perse: tocca per vedere quali sono, perché sono state respinte e aprire il documento da correggere.' },
  ricollega: { titolo: 'Ricollega', testo: 'C\'è la rete ma il collegamento con il server si è interrotto: ricarica la pagina e lo riapre. I dati salvati sul dispositivo non si perdono e partono appena il collegamento torna.' },
  utente: { titolo: 'Utente collegato', testo: 'Il tuo nome e il tuo ruolo: il ruolo decide cosa puoi vedere e cosa puoi modificare.' },
  esci: { titolo: 'Esci', testo: 'Chiude la sessione su questo dispositivo. Se ci sono operazioni ancora da inviare, conviene prima aspettare «Sincronizzato».' },

  // Report
  'report.costo-pasto': { titolo: 'Costo pasto', testo: 'Colazione, pranzo e cena del periodo. Il totale somma i tre budget e i tre speso (mai presenze × somma degli importi); € per presenza = speso totale diviso presenze totali.' },
  'report.altri-budget': { titolo: 'Altri budget', testo: 'Voci fuori dal costo pasto: AI bar, frigobar, animazione, materiale di consumo e quelle create dall\'amministratore.' },
  'report.non-attribuito': { titolo: 'Speso non attribuito', testo: 'Merce spostata ai reparti senza destinazione: pesa sul reparto ma su nessun budget. Per sistemarla apri i documenti (Magazzino, filtro Destinazione vuota) e scegli la destinazione su ogni riga.' },
  'report.perdite': { titolo: 'Perdite e distruzioni', testo: 'Merce distrutta e differenze dei resi al fornitore (costo della merce resa meno quanto riconosce il fornitore). Secondo la regola della stagione hanno il loro budget oppure sono già dentro il costo pasto, divise in parti uguali tra i tre pasti.' },
  'report.vendita': { titolo: 'Vendita diretta bar', testo: 'Merce uscita per la vendita diretta al bar: non entra in nessun budget e non pesa sul costo pasto.' },
  'report.progressivi': { titolo: 'Progressivi', testo: 'Costo pasto dall\'inizio della settimana, del mese e della stagione fino all\'ultimo giorno del periodo scelto, per vedere l\'andamento oltre il singolo giorno.' },
  'forfait.scheda': { titolo: 'Forfait di pre-apertura', testo: 'Merce spostata con destinazione «Pre-apertura» nel periodo di pre-apertura: speso, residuo del forfait, quanto si può spendere al giorno nei giorni che restano e proiezione a fine periodo al ritmo attuale. Arancione se la proiezione supera il forfait. All’apertura si chiude.' },
  'report.proiezione': { titolo: 'Proiezione a fine stagione', testo: 'Se si continua a spendere al ritmo medio dei giorni trascorsi, quanto si spenderà e quanto budget si avrà a fine stagione. È una stima.' },
  'report.ultimi7': { titolo: 'Ultimi 7 giorni', testo: 'Il costo pasto giorno per giorno nell\'ultima settimana del periodo, con l\'esito di ogni giornata.' },
  'report.dove': { titolo: 'Dove va lo speso', testo: 'Lo speso del periodo (esclusa la vendita diretta) diviso per reparto, per categoria e per articolo. Utile per capire cosa pesa di più.' },
  'report.anomalie': { titolo: 'Giorni da controllare', testo: 'Giorni con presenze ma senza trasferimenti, con trasferimenti ma senza presenze, o fuori dalle date di stagione: spesso è un dato mancante o una data sbagliata.' },

  'report.vedi-documenti': { titolo: 'Vedi i documenti', testo: 'Apre l\'elenco Magazzino con periodo e filtri già impostati: solo i documenti che hanno prodotto questo dato. La colonna «Valore righe trovate» sommata in fondo corrisponde al dato del report. Apri un documento per correggerlo; con «Indietro» torni all\'elenco filtrato.' },

  // Magazzino e documenti
  'magazzino.filtri-report': { titolo: 'Filtri sul contenuto', testo: 'Restano solo i documenti con almeno una riga che corrisponde (es. destinazione vuota = speso non attribuito). ✕ toglie un filtro. I documenti annullati sono esclusi. Dopo una correzione il documento sparisce dall\'elenco se non corrisponde più.' },
  'magazzino.dal-al': { titolo: 'Dal / Al', testo: 'Il periodo dei documenti in elenco, per data del documento.' },
  'magazzino.tipo': { titolo: 'Tipo di documento', testo: 'Mostra solo un tipo: spostamenti, scarichi di materiale di consumo, carichi manuali o giacenze iniziali. Vuoto = tutti.' },
  'documento.data': { titolo: 'Data', testo: 'Il giorno del movimento. Per gli spostamenti è anche il giorno del consumo: lo speso va sul budget di quel giorno. Se cambi la data di un documento passato i valori si ricalcolano.' },
  'documento.reparto': { titolo: 'Reparto che riceve', testo: 'Il reparto a cui va la merce. Se il reparto ha destinazioni ammesse, sulle righe si possono scegliere solo quelle. Se non c\'è, economo e amministratore lo creano qui: scrivi il nome e scegli «＋ Crea …».' },
  'tabella.colonne': { titolo: 'Colonne', testo: 'Scegli quali colonne vedere e in che ordine (▲ ▼). Vale solo per te e resta sul tuo account, su ogni dispositivo. Excel e PDF seguono la stessa disposizione.' },
  'tabella.larghezza': { titolo: 'Larghezza della colonna', testo: 'Trascina questa barretta per allargare o stringere la colonna; doppio clic per tornare alla larghezza automatica. Resta salvata sul tuo account.' },
  'tabella.ripristina': { titolo: 'Ripristina', testo: 'Rimette questa tabella come in origine: tutte le colonne standard, nell\'ordine e nella larghezza iniziali, con l\'ordinamento predefinito.' },
  'voce.nuova': { titolo: 'Voce nuova', testo: 'Crea la voce senza lasciare la maschera in cui lavori. Una voce uguale a una esistente non si crea; per quelle simili compare «Forse cercavi…». La voce vale subito per tutte le strutture: solo l\'amministratore può rinominarla o disattivarla.' },
  'voce.categoria': { titolo: 'Categoria merceologica', testo: 'Raggruppa gli articoli nei report. Se non c\'è, scrivila e scegli «＋ Crea …» in fondo all\'elenco (amministratore, economo, magazziniere).' },
  'voce.unita': { titolo: 'Unità di misura', testo: 'Sigla dell\'unità (es. KG, CT, PZ). Se non c\'è, scrivila e scegli «＋ Crea …» in fondo all\'elenco: si salva in maiuscolo e vale per tutte le strutture.' },
  'voce.tipo-reparto': { titolo: 'Tipo di reparto', testo: 'Che genere di reparto è (cucina, bar…). Serve a riconoscerlo, non cambia i calcoli. Se non c\'è, economo e amministratore lo creano con «＋ Crea …».' },
  'documento.chi-riceve': { titolo: 'Chi riceve', testo: 'Nome di chi prende in carico la merce nel reparto. Mentre scrivi compaiono i nomi usati nei documenti precedenti dello stesso reparto. Chi consegna è l\'utente collegato.' },
  'documento.note': { titolo: 'Note', testo: 'Annotazioni libere sul documento (es. motivo di un movimento particolare). Si leggono in consultazione e nel registro.' },
  'documento.unita': { titolo: 'Unità', testo: 'Scegli se la quantità è in unità di uscita (es. LT) o di acquisto (es. CT). Il programma converte con il fattore dell\'articolo e salva sempre anche la quantità in unità di uscita.' },
  'documento.valore': { titolo: 'Valore della riga', testo: 'Uscite: valore FIFO/FEFO calcolato dal server; finché non è arrivato è una stima all\'ultimo costo, segnata «provvisorio». Carichi: quantità × prezzo.' },
  'documento.storia': { titolo: 'Storia', testo: 'Apre la storia di questo articolo: tutti i suoi movimenti nella struttura, con la giacenza dopo ognuno.' },
  'documento.prezzo': { titolo: 'Prezzo', testo: 'Prezzo per l\'unità scelta, con la virgola. Diventa il costo del lotto usato dal FIFO/FEFO.' },
  'documento.scadenza': { titolo: 'Scadenza', testo: 'Data di scadenza del lotto, se nota. Serve agli articoli FEFO: esce prima la merce che scade prima.' },

  // altre pagine
  'storia.periodo': { titolo: 'Periodo', testo: 'Restringe movimenti e riepiloghi alle date scelte. Senza date si vede tutto lo storico. La giacenza dopo ogni movimento conta comunque tutto quello che è successo prima.' },
  'storia.giacenza': { titolo: 'Giacenza oggi', testo: 'La giacenza attuale calcolata dal server, con il suo valore FIFO/FEFO.' },
  'storia.entrato': { titolo: 'Entrato', testo: 'Quantità e valore entrati nel periodo con carichi e giacenze iniziali (dalla Fase 3 anche con le fatture).' },
  'storia.uscito': { titolo: 'Uscito', testo: 'Quantità e valore usciti nel periodo con spostamenti e scarichi diretti.' },
  'storia.costo-medio': { titolo: 'Costo medio in uscita', testo: 'Valore delle uscite diviso quantità uscita: quanto è costato in media ogni unità consumata nel periodo.' },
  'presenze.mese': { titolo: 'Mese', testo: 'Il mese delle presenze in tabella. I giorni senza dati compaiono come «mancante».' },
  'budget.stagione': { titolo: 'Stagione', testo: 'La stagione di cui vedere date e importi. Una stagione per anno e per struttura.' },
  'budget.regola-perdite': { titolo: 'Regola delle perdite', testo: 'La sceglie l\'amministratore per la stagione: perdite con il loro budget (importo × presenze totali, fuori dal costo pasto) oppure senza budget, dentro il costo pasto in parti uguali tra colazione, pranzo e cena. Le perdite restano sempre visibili nel Report.' },
  'budget.modifica-date': { titolo: 'Modifica date', testo: 'Cambia apertura, chiusura e pre-apertura della stagione (amministratore). Report e budget si ricalcolano sulle nuove date.' },
  'budget.tipi': { titolo: 'Tipi di budget', testo: 'Le voci di budget, uguali per tutto il gruppo, con la base di calcolo (presenze a colazione, pranzo, cena, AI, totali, forfait o un tipo di presenza nuovo). Ogni voce è anche una destinazione degli spostamenti.' },
  'budget.tipi-presenza': { titolo: 'Tipi di presenza nuovi', testo: 'Divisori dei budget oltre a colazione, pranzo, cena e AI (es. Infant). Uguali per tutto il gruppo; li crea, rinomina e disattiva solo l\'amministratore. Non entrano nelle presenze totali; nelle Presenze la colonna compare solo se un budget li usa.' },
  'budget.nuovo-tipo-presenza': { titolo: 'Nuovo tipo di presenza', testo: 'Crea un tipo di presenza nuovo (es. Infant). Poi crea il budget che lo usa come base con «＋ Nuovo budget».' },
  'budget.avviso-presenze': { titolo: 'Avviso se mancano le presenze', testo: 'Ogni giorno di stagione: avvisa per ogni giorno fino a ieri senza numero. Solo nei giorni con speso: avvisa se quel giorno è uscita merce su questo budget ma il numero manca o è zero. Nessun avviso: mai.' },
  'budget.nuovo-tipo': { titolo: 'Nuovo budget', testo: 'Crea una nuova voce di budget scegliendo nome, base di calcolo e se fa parte del costo pasto. Diventa subito una destinazione negli spostamenti.' },
  'articoli.nuovo': { titolo: 'Nuovo articolo', testo: 'Crea un articolo con codice, descrizione, categoria, unità di acquisto e di uscita con il fattore di conversione. Dalla Fase 3 gli articoli nasceranno dalle fatture.' },
  'articoli.disattivati': { titolo: 'Mostra disattivati', testo: 'Include gli articoli disattivati: non si usano più nei nuovi documenti ma restano nello storico.' },
  'categorie.nuova': { titolo: 'Nuova categoria', testo: 'Scrivi il nome e premi Aggiungi (o Invio). Non si possono avere due categorie con lo stesso nome.' },
  'reparti.nuovo': { titolo: 'Nuovo reparto', testo: 'Aggiunge un reparto alla struttura, con tipo ed eventuali destinazioni ammesse.' },
  'strutture.nuova': { titolo: 'Nuova struttura', testo: 'Aggiunge una struttura al gruppo (amministratore). Amministratore e direzione la vedono subito; gli altri se assegnati.' },
  'utenti.nuovo': { titolo: 'Nuovo utente', testo: 'Crea un\'utenza con email, password iniziale, ruolo e strutture visibili. L\'economo può creare solo magazzinieri della propria struttura.' },
};
