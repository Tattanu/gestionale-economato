// Manuale completo del programma (richiesta del 20/10/2026): raggiungibile da ogni pagina
// (dalla Guida, dal menu e dalla barra di ricerca), diviso in capitoli con indice e ricerca.
// REGOLA: a ogni funzione nuova o cambiata si aggiorna il capitolo giusto e il capitolo «Novità».
// Nei testi **parola** = grassetto. I blocchi: p (paragrafo), elenco, passi (numerati), nota (consiglio),
// attenzione, esempio, tabella.

export type Blocco =
  | { tipo: 'p'; testo: string }
  | { tipo: 'elenco'; voci: string[] }
  | { tipo: 'passi'; voci: string[] }
  | { tipo: 'nota'; testo: string }
  | { tipo: 'attenzione'; testo: string }
  | { tipo: 'esempio'; titolo: string; testo: string }
  | { tipo: 'tabella'; intestazioni: string[]; righe: string[][] };

export interface Sezione {
  id: string;
  titolo: string;
  blocchi: Blocco[];
}

export interface Capitolo {
  id: string;
  titolo: string;
  /** a chi interessa, in breve */
  perChi?: string;
  intro: string;
  sezioni: Sezione[];
}

export const AGGIORNATO_IL = '12/12/2026';

export const CAPITOLI: Capitolo[] = [
  // ---------------------------------------------------------------------------------------------
  {
    id: 'introduzione',
    titolo: 'Introduzione',
    perChi: 'Tutti',
    intro: 'Cos\'è il programma, a cosa serve e come leggere questo manuale.',
    sezioni: [
      {
        id: 'cos-e',
        titolo: 'Cos\'è il gestionale di economato',
        blocchi: [
          { tipo: 'p', testo: 'Il gestionale segue la **merce** di ogni struttura del gruppo dal momento in cui arriva al magazzino centrale (economato) fino a quando viene consegnata ai reparti, e confronta quanto si **spende** con il **budget** stabilito per ogni presenza di ospiti.' },
          { tipo: 'p', testo: 'In pratica risponde ogni giorno a tre domande: **quanta merce c\'è e quanto vale** (giacenze), **quanto abbiamo speso e per cosa** (speso per budget, reparto, articolo), **siamo dentro il budget?** (costo pasto e altre voci di budget per presenza).' },
          { tipo: 'elenco', voci: [
            '**Magazzino**: carichi (fatture, DDT, giacenza iniziale, carichi manuali), spostamenti ai reparti, scarichi di materiale di consumo, resi dai reparti e ai fornitori, distruzioni, inventari del magazzino e dei reparti, giacenze e storia di ogni articolo.',
            '**Fatture**: import delle fatture elettroniche, controllo dei conti e dei prezzi rispetto ai listini, carico in magazzino al centesimo, note di credito.',
            '**Presenze e budget**: presenze giornaliere per pasto, importi del budget per presenza, report del costo pasto e delle altre voci.',
            '**Controllo**: report con scostamenti, consumo reale dei reparti, avvisi di cose da sistemare, elenco «da rivedere» per l\'economo, registro di ogni modifica.',
            '**Cucina e allergeni**: allergeni dei prodotti, ingredienti, ricettari per stagione, libro allergeni completo e del giorno, cartellini del buffet stampati ed elettronici.',
          ] },
        ],
      },
      {
        id: 'principi',
        titolo: 'I principi su cui si basa',
        blocchi: [
          { tipo: 'elenco', voci: [
            '**Trasferito = consumato**: la merce che esce dal magazzino centrale verso un reparto conta come spesa quel giorno, sul budget indicato (destinazione).',
            '**Il valore è quello vero**: ogni uscita vale quanto è costata la merce, con il metodo FIFO (prima entrata, prima uscita) o FEFO (prima scade, prima esce). Gli importi sono senza IVA e calcolati al centesimo.',
            '**Niente si cancella**: un documento sbagliato si annulla, un articolo o un reparto si disattiva; tutto resta nello storico e ogni modifica è nel registro con prima, dopo, autore e ora.',
            '**Si lavora anche senza rete**: i dati stanno anche sul dispositivo e partono da soli verso il cloud quando torna la connessione.',
            '**Ognuno vede la sua parte**: ogni ruolo vede e fa solo quello che gli compete, nelle strutture che gli sono assegnate.',
          ] },
        ],
      },
      {
        id: 'come-leggere',
        titolo: 'Come leggere questo manuale',
        blocchi: [
          { tipo: 'p', testo: 'Il manuale è diviso in **capitoli**: i primi spiegano come muoversi e la logica del programma, poi ogni capitolo racconta un\'area di lavoro (magazzino, fatture, presenze, report…), alla fine ci sono domande frequenti, glossario e novità.' },
          { tipo: 'elenco', voci: [
            '**Indice**: a sinistra (sul tablet in alto, «Indice»). Tocca un capitolo per andarci.',
            '**Cerca nel manuale**: scrivi una o più parole; restano solo le sezioni che le contengono, con le parole evidenziate.',
            '**Stampa / PDF**: il pulsante in alto stampa il manuale intero (o lo salva in PDF con la stampante «Salva come PDF»).',
            'Nei riquadri colorati: **Consiglio** (verde), **Attenzione** (arancione), **Esempio** (azzurro).',
            'I nomi dei pulsanti sono tra «virgolette basse», come li vedi a video.',
          ] },
          { tipo: 'nota', testo: 'Oltre al manuale c\'è la **Guida** rapida («? Guida» in alto): spiega la pagina in cui sei. E tenendo fermo il mouse o il dito **3 secondi** su un pulsante, un campo o un titolo di colonna compare un suggerimento.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'primi-passi',
    titolo: 'Primi passi',
    perChi: 'Tutti',
    intro: 'Accesso, scelta della struttura e come muoversi tra le pagine.',
    sezioni: [
      {
        id: 'accesso',
        titolo: 'Accesso e uscita',
        blocchi: [
          { tipo: 'passi', voci: [
            'Apri il programma dal browser (o dall\'icona installata sul tablet).',
            'Scrivi **email** e **password** che ti ha dato l\'amministratore (o l\'economo, se sei magazziniere) e premi «Accedi».',
            'Al primo accesso su un dispositivo il programma scarica i dati delle tue strutture: compare «Primo allineamento con il cloud in corso…». Serve la rete e qualche secondo.',
            'Si apre la pagina **☀️ Oggi** (la pagina principale), diversa per ogni ruolo.',
          ] },
          { tipo: 'p', testo: 'Per uscire: menu a sinistra, in fondo, «Esci». Sul tablet in verticale il menu si apre con il pulsante ☰ in alto a sinistra.' },
          { tipo: 'attenzione', testo: 'Su un dispositivo condiviso esci sempre a fine lavoro: le operazioni restano registrate con il tuo nome.' },
        ],
      },
      {
        id: 'barra-alta',
        titolo: 'La barra in alto',
        blocchi: [
          { tipo: 'p', testo: 'La barra in alto resta ferma mentre la pagina scorre. Contiene, da sinistra:' },
          { tipo: 'elenco', voci: [
            '**☰** (solo tablet in verticale e telefono): apre il menu.',
            '**Struttura**: la struttura su cui stai lavorando. Tutte le pagine mostrano i suoi dati. Vedi solo le strutture assegnate a te.',
            '**← Indietro**: torna alla pagina precedente con i filtri come li avevi lasciati.',
            '**Barra di ricerca**: trova funzioni, pagine, spiegazioni e dati (capitolo «Cercare»).',
            '**＋ Nuovo**: tutto quello che puoi creare, diviso per area (sezione «Il menu a sinistra»).',
            '**? Guida**: la spiegazione rapida della pagina in cui sei; in cima c\'è «📖 Apri il manuale completo».',
            '**Aspetto**: tema chiaro, scuro o automatico (segue il dispositivo). La scelta vale solo per quel dispositivo.',
            '**Stato della sincronizzazione**: «Sincronizzato», «Senza rete», «Server non raggiungibile» o il numero di operazioni in attesa di invio.',
          ] },
          { tipo: 'p', testo: '**Sullo smartphone** il programma ha un aspetto suo, più compatto (tablet e PC restano come sono):' },
          { tipo: 'elenco', voci: [
            'la barra in alto sta su **una riga**: ☰, sigla della struttura, **←** (Indietro), **🔍** (apre la ricerca a tutto schermo), **＋** (Nuovo) e lo stato della sincronizzazione in breve (es. «Senza rete · 2 in attesa di invio»);',
            '**? Guida** e **Aspetto** sono nel menu ☰, in fondo, sopra «Esci»;',
            'in basso c\'è la **barra delle aree**, a portata di pollice (sezione «Il menu a sinistra»);',
            'i campi stanno **uno sotto l’altro, a tutta larghezza**: si leggono per intero;',
            'mentre scrivi in un campo (tastiera a schermo aperta) **la barra in alto e quella di salvataggio si nascondono**, per lasciarti vedere il resto; riappaiono appena chiudi la tastiera o tocchi fuori dal campo;',
            'le finestre (conferme, import, articolo nuovo…) occupano tutto lo schermo;',
            '**le tabelle diventano schede** da scorrere in verticale (niente scorrimento di lato): in grassetto i primi due dati (es. numero e data), sotto gli altri con il loro nome; i dati vuoti non compaiono. Si ordina con «Ordina per…» e il pulsante ▲/▼; «Filtri» mostra i filtri uno sotto l’altro; Colonne, Excel e PDF funzionano come sul tablet.',
          ] },
        ],
      },
      {
        id: 'menu',
        titolo: 'Il menu a sinistra',
        blocchi: [
          { tipo: 'p', testo: 'Il menu è diviso in **aree**, una per ogni compito. Ogni ruolo vede solo le aree, le pagine e le azioni del suo lavoro. In fondo restano sempre visibili il tuo nome, il ruolo e «Esci».' },
          { tipo: 'elenco', voci: [
            '**☀️ Oggi**: la pagina principale, con le cose da fare, i percorsi a passi e i maxi tasti.',
            '**📥 Merce in entrata** (è arrivata merce o una fattura): Fatture, Listini; importare e caricare fatture, DDT, note di credito, reso al fornitore, carico manuale, giacenza iniziale.',
            '**📦 Magazzino e reparti** (esce merce o si conta la merce): Documenti di magazzino, Giacenze, Storia articolo; spostamenti, scarichi, resi dai reparti, distruzioni, inventari.',
            '**💶 Costi e budget** (quanto abbiamo speso, siamo nel budget): Report budget, Consumo dei reparti, Presenze, Budget e stagione.',
            '**🍽️ Cucina e allergeni** (cosa serviamo, cosa contiene): Ricettario, Libro allergeni, Ingredienti, Allergeni dei prodotti; piatti del giorno, cartellini.',
            '**⚙️ Impostazioni** (come è configurato il programma): Articoli, Categorie, Reparti, Strutture, Utenti, Modelli dei cartellini, Registro modifiche, Operazioni respinte.',
            '**📖 Manuale**: questa guida.',
          ] },
          { tipo: 'p', testo: 'Toccando un’area si apre la sua **pagina**: in alto «Cosa vuoi fare», i tasti per creare (es. «Nuovo spostamento», «Inventario»); sotto «Da consultare», le pagine dell’area con una riga che dice a cosa servono.' },
          { tipo: 'elenco', voci: [
            '**＋ Nuovo**, sempre in alto: tutto quello che puoi creare, diviso per area. È la via più veloce per un documento nuovo.',
            'La **stellina ☆** accanto a una pagina la mette tra i **★ Preferiti**, in cima al menu: le pagine che usi spesso le apri con un tocco. I preferiti ti seguono su ogni tuo dispositivo; un altro tocco sulla stellina li toglie.',
            'Sotto i preferiti, gli **🕘 Usati di recente**: le ultime pagine aperte su questo dispositivo.',
            'Sullo **smartphone** le aree sono anche nella **barra in basso**, a portata di pollice; se non ci stanno tutte si **scorre la barra** a destra o a sinistra (una sfumatura sul lato dice che ce ne sono altre). La barra si nasconde mentre scrivi.',
            'Un **pallino con il numero** su un’area, su una pagina o sulla barra in basso dice quante cose aspettano lì (rosso = molto importante, arancio = da fare, giallo = da tenere d’occhio). Nella pagina dell’area, in cima, **«Da fare»** le elenca con i particolari: vedi «La pagina principale → Da fare: avvisi e pallini».',
            'Chef, ricevimento, direzione e controllori non hanno l’area Impostazioni: le «Operazioni respinte», se ce ne sono, si aprono dall’avviso in «Oggi» o dalla barra di ricerca.',
          ] },
        ],
      },
      {
        id: 'guida-suggerimenti',
        titolo: 'Guida, suggerimenti e colori',
        blocchi: [
          { tipo: 'elenco', voci: [
            '**? Guida**: tre schede, «Questa pagina», «Il programma», «Come si usa».',
            '**Suggerimenti brevi**: le scritte grigie sotto molti campi e pulsanti.',
            '**Suggerimenti approfonditi**: tieni fermo il mouse o il dito per 3 secondi su un elemento (pulsante, campo, voce del menu, titolo di tabella o di colonna). Tocca altrove per chiuderlo.',
          ] },
          { tipo: 'tabella', intestazioni: ['Colore', 'Significato'], righe: [
            ['Verde pieno', 'Salvare (es. «Salva documento», «Carica in magazzino»)'],
            ['Colore principale', 'Creare qualcosa di nuovo (es. «＋ Nuovo spostamento»)'],
            ['Rosso', 'Annullare o disattivare; valori negativi; sopra budget'],
            ['Arancione', 'Avvisi, cose da controllare, modifiche non salvate'],
            ['Azzurro', 'Dove si inseriscono i dati (es. «Aggiungi articoli»)'],
            ['Viola', 'Filtri e collegamenti «Vedi» verso i documenti'],
          ] },
          { tipo: 'nota', testo: 'Le informazioni importanti sono sempre scritte anche a parole (es. «sopra budget»): si leggono anche in una stampa in bianco e nero.' },
        ],
      },
      {
        id: 'pulsante-grigio',
        titolo: 'Un pulsante è grigio? Il programma dice cosa manca',
        blocchi: [
          { tipo: 'p', testo: 'Quando un pulsante principale non si può ancora premere (es. «Carica in magazzino», «Applica la nota di credito»), sotto compare un riquadro arancione «Per attivare…» con l\'elenco di cosa manca: righe da abbinare con i loro numeri, prezzi da vedere, conti che non tornano.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'ruoli',
    titolo: 'Ruoli e permessi',
    perChi: 'Tutti',
    intro: 'Chi vede cosa e chi può fare cosa. Il programma mostra a ognuno solo le funzioni del suo ruolo.',
    sezioni: [
      {
        id: 'tabella-ruoli',
        titolo: 'I ruoli',
        blocchi: [
          { tipo: 'tabella', intestazioni: ['Ruolo', 'Vede', 'Può fare'], righe: [
            ['Amministratore di gruppo', 'Tutto, tutte le strutture', 'Anagrafica (articoli, categorie), strutture, utenti, stagioni e importi del budget, tipi di budget e di presenza, listini di tutte le strutture, modelli, logo e colori dei cartellini del buffet; anche tutto quello che fanno economo e magazziniere'],
            ['Direzione', 'Tutte le strutture: Report budget, Consumo dei reparti, Giacenze, Ricettario, Libro allergeni, Ingredienti, Allergeni dei prodotti', 'Solo consultazione'],
            ['Controllore (controllori e manager, anche l’F&B manager)', 'Le strutture assegnate (tutte o alcune): le stesse pagine della direzione', 'Consultazione; rivede gli ingredienti creati o cambiati dallo chef («da rivedere» nella pagina principale)'],
            ['Economo', 'Le sue strutture (anche più di una) e l\'anagrafica', 'Tutto sulle sue strutture: documenti di ogni tipo (anche carico manuale), fatture e note di credito, articoli (anche a mano, e correzione della scheda), reparti, listini delle sue strutture, presenze, inventari e resi; allergeni dei prodotti, ingredienti, ricette, libro allergeni e cartellini; crea magazzinieri, chef e ricevimento delle sue strutture; controlla «da rivedere»'],
            ['Magazziniere', 'La sua struttura e l\'anagrafica: Documenti di magazzino, Fatture, Giacenze, Storia articolo, Presenze, Articoli, Consumo dei reparti', 'Spostamenti, scarichi, carichi da DDT, giacenza iniziale, resi dai reparti e al fornitore, distruzioni, inventari (quello del magazzino lo chiude l\'economo), fatture e note di credito (con gli articoli nuovi che ne nascono), presenze, categorie e unità di misura al volo'],
            ['Chef', 'La sua struttura: ricettario, libro allergeni, ingredienti, allergeni dei prodotti; il ricettario comune di tutte le strutture; mai costi, fatture, listini, budget, magazzino', 'Ricette e ingredienti, piatti del giorno, libro allergeni e cartellini del buffet'],
            ['Ricevimento (segretario di ricevimento, assistente alla direzione…)', 'La sua struttura, senza costi: libro allergeni; ricettario, ingredienti e allergeni dei prodotti in sola lettura', 'Piatti del giorno, libro allergeni e cartellini del buffet; ricette solo con il permesso «Può scrivere le ricette»'],
          ] },
          { tipo: 'p', testo: 'Ogni ruolo vede nel menu (aree, pagine e tasti), in «＋ Nuovo» e nella barra di ricerca **solo ciò che riguarda il suo lavoro**: meno voci, meno confusione. Listini, Budget e stagione, Categorie, Reparti, Strutture e Utenti sono di economo e amministratore. Dai collegamenti dentro le pagine (per esempio «Apri documento» nel Report) si possono comunque aprire i documenti che il proprio ruolo può leggere.' },
          { tipo: 'p', testo: 'Chef e ricevimento hanno un’interfaccia ridotta: vedono solo le loro pagine. I dati di costo non arrivano nemmeno sul loro dispositivo. L’economo crea magazzinieri, chef e ricevimento della sua struttura.' },
          { tipo: 'p', testo: 'Il magazziniere deve potersela cavare **da solo** anche quando l\'economo segue più strutture: per questo può fare quasi tutto il lavoro quotidiano. Quello che fa in autonomia finisce nell\'elenco «da rivedere» dell\'economo, che lo controlla senza bloccare nulla.' },
          { tipo: 'nota', testo: 'Se una funzione che ti aspetti non c\'è, probabilmente non è del tuo ruolo: chiedi all\'economo o all\'amministratore.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'logica',
    titolo: 'Come ragiona il programma',
    perChi: 'Tutti, soprattutto economi',
    intro: 'La logica dietro ai numeri: il percorso della merce, come si calcolano valori, budget e costo pasto.',
    sezioni: [
      {
        id: 'percorso-merce',
        titolo: 'Il percorso della merce',
        blocchi: [
          { tipo: 'p', testo: 'Ogni struttura ha **un solo magazzino centrale** (senza scaffali o locazioni). La merce:' },
          { tipo: 'passi', voci: [
            '**Entra** nel magazzino centrale: con la fattura del fornitore, con il DDT quando la fattura non è ancora arrivata, con la giacenza iniziale al primo avvio del programma o con un carico manuale dell\'economo. Ogni entrata crea un **lotto** con quantità, costo, data ed eventuale scadenza.',
            '**Esce** verso un reparto (cucina, bar, sala…) **solo** con il documento di **spostamento**, oppure va direttamente sul budget con lo **scarico di materiale di consumo**. Esce anche, senza essere consumo dei reparti, con il **reso al fornitore**, la **distruzione** e gli ammanchi dell\'**inventario** (sulle perdite); un reparto può riportarla con il **reso dal reparto**.',
            'Nel momento in cui esce è **consumata**: il suo valore conta quel giorno sul budget della **destinazione** scelta (colazione, pranzo, cena, AI bar, frigobar…).',
          ] },
          { tipo: 'p', testo: 'Le giacenze dei reparti non si gestiscono: quello che è uscito dal magazzino centrale è già speso. L\'**inventario di reparto**, facoltativo, serve solo a vedere il consumo reale (capitolo «Report budget»).' },
        ],
      },
      {
        id: 'fifo',
        titolo: 'Valore delle uscite: FIFO e FEFO',
        blocchi: [
          { tipo: 'p', testo: 'Quando la merce esce, il programma prende i lotti nell\'ordine in cui sono entrati (**FIFO**, prima entrato prima uscito). Per gli articoli segnati **FEFO** prende prima i lotti che scadono prima. Il valore dell\'uscita è la somma dei costi dei lotti usati.' },
          { tipo: 'esempio', titolo: 'FIFO', testo: 'Entrano 10 kg a 5,00 € (lotto 1) e poi 10 kg a 5,50 € (lotto 2). Escono 12 kg: 10 kg dal lotto 1 (50,00 €) + 2 kg dal lotto 2 (11,00 €) = **61,00 €**. In magazzino restano 8 kg a 5,50 € = 44,00 €.' },
          { tipo: 'p', testo: 'Ogni lotto conserva il **valore residuo al centesimo**: l\'ultima uscita di un lotto prende esattamente quello che resta, così la somma delle uscite è sempre uguale al costo del carico.' },
          { tipo: 'p', testo: 'Il calcolo definitivo lo fa il **server**. Sul dispositivo, finché il documento non è arrivato al server, il valore è una stima segnata «provvisorio».' },
          { tipo: 'p', testo: 'Se arriva o si corregge un documento con una **data passata**, il server ricalcola l\'articolo da quella data in avanti: le uscite già fatte prendono il valore giusto e i report si aggiornano da soli.' },
        ],
      },
      {
        id: 'provvisori',
        titolo: 'Valori provvisori',
        blocchi: [
          { tipo: 'p', testo: 'Un valore è **provvisorio** (segnato «provvisorio» o con *) quando non è ancora definitivo. Capita in tre casi:' },
          { tipo: 'elenco', voci: [
            '**Documento non ancora sincronizzato**: il dispositivo stima il valore all\'ultimo costo noto; arriva quello vero quando il documento raggiunge il server.',
            '**Uscita oltre la giacenza**: si può far uscire più merce di quella registrata (succede se il carico non è ancora stato inserito). La parte scoperta vale l\'ultimo costo noto (quello dell\'ultimo acquisto: gli omaggi non contano) finché non arriva il carico, poi si ricalcola. La giacenza «dopo» si vede in rosso.',
            '**DDT senza prezzo**: la merce entrata con un DDT senza prezzo vale l\'ultimo costo noto dell\'articolo (zero se è un articolo nuovo) finché non arriva la fattura.',
          ] },
          { tipo: 'nota', testo: 'La pagina principale e il Report avvisano quando ci sono valori provvisori, con «Vedi» per trovare i documenti.' },
        ],
      },
      {
        id: 'budget-logica',
        titolo: 'Budget, presenze e costo pasto',
        blocchi: [
          { tipo: 'p', testo: 'Il budget non è una cifra fissa: è un **importo per presenza** stabilito a inizio stagione per ogni voce. Il budget di un giorno è **presenze della base × importo unitario**.' },
          { tipo: 'tabella', intestazioni: ['Voce di budget', 'Base (presenze per cui si moltiplica)'], righe: [
            ['Colazione', 'presenze a colazione'],
            ['Pranzo', 'presenze a pranzo'],
            ['Cena', 'presenze a cena'],
            ['AI bar', 'presenze All Inclusive'],
            ['Frigobar, Animazione, Materiale di consumo', 'presenze totali (= presenze a colazione)'],
            ['Pre-apertura', 'importo fisso (forfait) per il periodo di pre-apertura'],
            ['Voci create dall\'amministratore', 'una delle basi sopra, oppure un tipo di presenza nuovo (es. Infant)'],
          ] },
          { tipo: 'p', testo: '**Costo pasto del giorno = budget colazione + budget pranzo + budget cena** (non si moltiplicano le presenze per la somma degli importi, perché le presenze ai tre pasti sono diverse).' },
          { tipo: 'esempio', titolo: 'Costo pasto', testo: 'Presenze: colazione 400, pranzo 200, cena 340. Importi: colazione 2,00 €, pranzo 3,00 €, cena 4,00 €. Budget: 800 + 600 + 1.360 = **2.760,00 €** di costo pasto. Se lo speso con destinazione colazione, pranzo e cena è 2.900,00 €, lo scostamento è +140,00 € (sopra budget, +5,1%).' },
          { tipo: 'p', testo: 'Le **medie di un periodo** sono sempre **ponderate**: totale speso diviso totale presenze del periodo, mai la media delle medie giornaliere.' },
          { tipo: 'p', testo: 'Presenze dagli arrangiamenti: colazione = BB + HB + FB + AI; pranzo = FB + AI; cena = HB + FB + AI. Di solito però le presenze per pasto arrivano già calcolate dal gestionale alberghiero.' },
          { tipo: 'p', testo: 'La **mensa del personale** è un reparto come gli altri: quello che riceve conta nel costo pasto del pasto indicato come destinazione, senza aggiungere presenze.' },
          { tipo: 'p', testo: '**Perdite e distruzioni** (merce distrutta e differenze dei resi al fornitore): per ogni stagione l\'amministratore sceglie se hanno **il loro budget**, come frigobar e materiale di consumo (importo × presenze totali, fuori dal costo pasto), oppure se stanno **dentro il costo pasto**, senza budget, divise **in parti uguali** tra colazione, pranzo e cena del giorno. In tutti e due i casi le perdite restano visibili a parte nel Report.' },
          { tipo: 'esempio', titolo: 'Perdite nel costo pasto', testo: 'Il 15/07 si distruggono 10,00 € di yogurt scaduto. Con la regola «dentro il costo pasto» lo speso di quel giorno cresce di 3,33 € a colazione, 3,33 € a pranzo e 3,34 € a cena (l\'ultimo pasto prende il resto del centesimo).' },
        ],
      },
      {
        id: 'destinazioni',
        titolo: 'Destinazioni e speso non attribuito',
        blocchi: [
          { tipo: 'p', testo: 'Ogni riga di spostamento ha una **destinazione**, cioè la voce di budget su cui va lo speso: colazione, pranzo, cena, AI bar, frigobar, animazione, pre-apertura, i budget creati dall\'amministratore (es. Biberoneria), oppure **vendita diretta bar**, che è fuori da ogni budget.' },
          { tipo: 'p', testo: 'La destinazione è **facoltativa**. Una riga senza destinazione conta nello speso del reparto ma in nessun budget: è lo **«speso non attribuito»**, segnalato nella pagina principale e nel Report finché qualcuno non sceglie la destinazione (aprendo il documento).' },
          { tipo: 'p', testo: 'Un reparto può avere un elenco di **destinazioni ammesse**: in quel caso negli spostamenti verso di lui si scelgono solo quelle (es. Frigobar → solo frigobar). Elenco vuoto = nessun limite.' },
          { tipo: 'p', testo: 'Il **materiale di consumo** (detersivi, carta…) non passa dai reparti: va sul suo budget con lo scarico diretto, oppure direttamente al carico della fattura se la struttura è impostata così. Non entra mai nel costo pasto.' },
        ],
      },
      {
        id: 'numerazione',
        titolo: 'Numeri dei documenti',
        blocchi: [
          { tipo: 'p', testo: 'I documenti hanno un numero **AAAA/NNNN** per struttura, anno e tipo (es. spostamento 2026/0261). Il numero lo assegna il **server** quando il documento arriva: così due dispositivi senza rete non danno mai lo stesso numero. Prima compare «numero provvisorio».' },
        ],
      },
      {
        id: 'storico',
        titolo: 'Niente si cancella: annulli, disattivazioni, registro',
        blocchi: [
          { tipo: 'elenco', voci: [
            '**Documenti e fatture** si **annullano** con un motivo obbligatorio: restano nello storico con la scritta ANNULLATO e smettono di contare nei valori.',
            '**Righe** di un documento salvato: ✕ le annulla (↺ le ripristina). Si registra solo l\'annullamento; quantità e importi restano quelli salvati.',
            '**Articoli, reparti, utenti, categorie, tipi di presenza** si **disattivano**.',
            'Ogni inserimento e modifica finisce nel **registro modifiche** con prima, dopo, autore, ora del dispositivo e ora di arrivo al server.',
          ] },
        ],
      },
      {
        id: 'conflitti',
        titolo: 'Due persone modificano lo stesso dato',
        blocchi: [
          { tipo: 'p', testo: 'Se due persone correggono lo stesso dato (magari una delle due senza rete), **vale l\'ultima modifica arrivata al server**. La versione superata non si perde: resta nel registro, segnata «conflitto» se le due persone non potevano vedersi a vicenda.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'principale',
    titolo: 'La pagina principale',
    perChi: 'Tutti',
    intro: 'La pagina che si apre dopo ogni accesso: cosa c\'è da fare oggi e i tasti per il lavoro di tutti i giorni.',
    sezioni: [
      {
        id: 'avvisi',
        titolo: 'Da fare: avvisi e pallini',
        blocchi: [
          { tipo: 'p', testo: 'In «Da fare» c\'è **una riga per ogni cosa da sistemare**, solo quando c\'è: un **pallino con il numero** (quante sono), il nome e il tasto che porta alla **pagina dove si risolve**. Lì le voci da sistemare sono **in evidenza** (es. le fatture da caricare con lo sfondo arancione chiaro) o già filtrate (es. i DDT senza fattura). I particolari (il più vecchio, l\'importo…) sono nella **pagina dell\'area**, in cima.' },
          { tipo: 'p', testo: 'Il **colore del pallino** dice l\'importanza; il rosso è solo per le cose molto importanti, per non allarmare:' },
          { tipo: 'tabella', intestazioni: ['Colore', 'Cosa', 'Chi lo vede'], righe: [
            ['🔴 Rosso: molto importante', '**Operazioni respinte** dal server su questo dispositivo; **allergeni dei piatti cambiati**; **DDT senza fattura** e **resi al fornitore senza nota di credito** oltre la fine del mese successivo', 'Respinte: tutti. Allergeni: economo, chef, ricevimento, controllori, direzione. DDT e resi: chi lavora in magazzino'],
            ['🟠 Arancio: da fare', 'Giorni di stagione fino a ieri **senza presenze** (anche dei tipi nuovi, secondo l\'avviso scelto sul loro budget); **fatture da caricare**; **note di credito per merce resa** da abbinare al DDT di reso; righe di speso **senza destinazione**', 'Chi lavora in magazzino (amministratore, economo, magazziniere)'],
            ['🟡 Giallo: da tenere d\'occhio', 'Uscite con **valore provvisorio**; **inventario del magazzino aperto**; **prodotti con allergeni da verificare**; **«Da rivedere»**', 'Valori e inventario: chi lavora in magazzino. Allergeni dei prodotti: economo e amministratore. Da rivedere: economo e controllori'],
          ] },
          { tipo: 'p', testo: 'Gli stessi pallini sono sulle **aree del menu**, sulla **barra in basso** dello smartphone e sulle **pagine dentro l\'area**: un pallino somma le cose di quel posto e prende il colore della più importante. Su «☀️ Oggi» c\'è il pallino di «Da rivedere», che si sistema lì.' },
          { tipo: 'esempio', titolo: 'Fatture da caricare', testo: 'In «Oggi» compare «🟠 3 Fatture da caricare». Il menu mostra 3 anche su «📥 Merce in entrata»; nella pagina dell\'area la riga dice qual è la più vecchia e la scheda «Fatture» ha il pallino. «Vedi le fatture» apre l\'elenco con le tre fatture in arancione chiaro.' },
          { tipo: 'p', testo: 'Sotto «Da fare», secondo il ruolo: la scheda del **forfait di pre-apertura** (finché dura la pre-apertura), la domanda **«Chiudere il ricettario?»** a fine stagione (economo) e il riquadro **«Costo pasto»** di ieri e della stagione fino a ieri, con «Apri il Report» (tutti tranne il magazziniere). Il dettaglio di **«Allergeni dei piatti cambiati»** è in cima al **Libro allergeni**.' },
        ],
      },
      {
        id: 'maxi-tasti',
        titolo: 'Maxi tasti e percorsi a passi',
        blocchi: [
          { tipo: 'p', testo: 'I tasti grandi sono raggruppati per area (uscite dal magazzino, merce in entrata, presenze, controllo merce, budget e report, gestione) e cambiano secondo il ruolo. Quelli pieni creano qualcosa o hanno qualcosa in sospeso (es. «3 da caricare»).' },
          { tipo: 'p', testo: '**Percorsi a passi** (per chi lavora in magazzino): ogni passo si spunta da solo quando i dati ci sono; «Vai» porta al passo da fare; un passo **facoltativo** non blocca il percorso; i passi che spettano a un altro ruolo lo dicono tra parentesi. Ogni percorso compare solo nel suo momento:' },
          { tipo: 'tabella', intestazioni: ['Percorso', 'Quando', 'Passi'], righe: [
            ['Caricare le fatture', 'Sempre', 'Per ogni fattura da caricare: importata, articoli abbinati, carico in magazzino, con «Continua»'],
            ['Ogni giorno', 'Durante la stagione', 'Presenze di ieri; fatture arrivate caricate; uscite di oggi verso i reparti; speso con la sua destinazione'],
            ['Fine mese', 'Dal 25 del mese (mese in corso) al 10 del mese dopo (mese appena finito)', 'Presenze di tutti i giorni del mese; fatture del mese caricate; DDT del mese con la fattura; resi con la nota di credito; speso del mese con la destinazione; nessun valore provvisorio. Poi «Apri il Report»'],
            ['Chiusura della stagione', 'Da 14 giorni prima a 30 giorni dopo la chiusura', 'Tutte le fatture caricate; nessun DDT senza fattura; nessun reso senza nota; inventari di reparto (facoltativi); inventario finale del magazzino chiuso (economo); ricettario chiuso (economo). Valgono gli inventari chiusi da 14 giorni prima della chiusura in poi'],
            ['Avvio della stagione', 'Finché non è completo', 'Stagione e budget; reparti; giacenza iniziale (dalla seconda stagione: inventario di apertura, facoltativo); presenze dal primo giorno; prime uscite verso i reparti'],
          ] },
          { tipo: 'nota', testo: 'Durante la chiusura il percorso «Fine mese» non compare: i suoi passi sono già nella chiusura.' },
        ],
      },
      {
        id: 'economo-principale',
        titolo: 'Per l\'economo: le tue strutture e «da rivedere»',
        blocchi: [
          { tipo: 'p', testo: 'L\'economo che segue più strutture vede un riquadro per ognuna, con gli avvisi aperti e il costo pasto di ieri; «Lavora su questa» la sceglie in alto.' },
          { tipo: 'p', testo: '**Da rivedere** elenca quello che magazzinieri e chef hanno fatto in autonomia, con il dato esatto: giacenze iniziali, fatture caricate, presenze inserite o corrette (anche dei tipi nuovi), articoli, categorie, unità e motivi di distruzione nuovi, prezzi fuori listino visti, articoli aggiunti a un listino, quantità diverse tra DDT e fattura, merce dei DDT non fatturata, note di credito applicate o abbinate al reso, resi dal reparto, resi al fornitore, distruzioni, ingredienti creati, cambiati o disattivati dallo chef. Il **controllore** (anche l’F&B manager) ha un suo «Da rivedere» con i soli ingredienti dello chef.' },
          { tipo: 'elenco', voci: [
            'L\'elenco è chiuso, con il pallino giallo e il numero: **«Mostra l\'elenco»** lo apre.',
            'Tocca una voce: si apre la pagina giusta con l\'elemento **evidenziato** (lampeggia qualche secondo).',
            '«✓ Visto» su una voce la toglie; ricompare se il dato viene modificato di nuovo. «Segna tutto come visto» le toglie tutte.',
            'Non blocca nulla: il lavoro del magazziniere vale subito, l\'elenco serve a controllarlo.',
          ] },
        ],
      },
      {
        id: 'principale-cucina',
        titolo: 'Per chef e ricevimento',
        blocchi: [
          { tipo: 'p', testo: 'Chef e ricevimento hanno una pagina principale propria, senza costi: in «Da fare» le righe **«Allergeni dei piatti cambiati»** (porta al Libro allergeni) e **«Operazioni respinte»**, se ci sono; poi il **Ricettario** della stagione con «Apri il ricettario» e «Libro allergeni», gli **Ingredienti** e gli **Allergeni dei prodotti** con quanti sono ancora da verificare (li verifica l’economo).' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'cercare',
    titolo: 'Cercare nel programma',
    perChi: 'Tutti',
    intro: 'La barra di ricerca in alto trova tutto quello che si può fare e tutto quello che il programma contiene.',
    sezioni: [
      {
        id: 'barra-ricerca',
        titolo: 'La barra di ricerca',
        blocchi: [
          { tipo: 'passi', voci: [
            'Tocca la barra «Cerca funzioni, articoli, fatture, documenti…» (oppure premi **Ctrl+K** dalla tastiera).',
            'Scrivi cosa vuoi fare o cosa cerchi, anche a metà parola: «ddt», «spostam», «nota di credito», «costo pasto», un codice articolo, un numero di fattura o di documento.',
            '**Invio** apre il primo risultato; con le **frecce** scegli gli altri; **Esc** chiude.',
          ] },
          { tipo: 'tabella', intestazioni: ['Gruppo di risultati', 'Cosa trova', 'Dove porta'], righe: [
            ['Funzioni', 'Le cose che puoi fare (secondo il tuo ruolo), anche con parole diverse: «bolla» trova il carico da DDT', 'Alla pagina o al documento nuovo'],
            ['Pagine', 'Le pagine del programma', 'Alla pagina'],
            ['Articoli', 'Per codice o descrizione', 'Alla storia dell\'articolo'],
            ['Fatture', 'Fatture e note di credito per numero o fornitore', 'Alla fattura'],
            ['Documenti di magazzino', 'Per numero (2026/0261), numero del DDT, reparto, chi riceve, fornitore, numero della fattura da cui nasce il carico', 'Al documento'],
            ['Reparti, Categorie, Listini', 'Per nome', 'Alla pagina, con l\'elemento evidenziato'],
            ['Manuale e Come si fa', 'I capitoli di questo manuale e le spiegazioni della Guida', 'Al capitolo o alla pagina'],
          ] },
          { tipo: 'nota', testo: 'Funziona anche senza rete: cerca nei dati del dispositivo, nella struttura scelta in alto.' },
        ],
      },
      {
        id: 'cercare-tabelle',
        titolo: 'Cercare dentro una tabella',
        blocchi: [
          { tipo: 'p', testo: 'Ogni tabella ha il suo campo «Cerca nella tabella» e i filtri per colonna: vedi il capitolo «Tabelle, Excel e PDF». Nei «Documenti di magazzino» si cerca anche nel **contenuto** dei documenti (codici e descrizioni degli articoli), senza aprirli.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'stagione-budget',
    titolo: 'Stagione e budget',
    perChi: 'Amministratore (inserisce), economo (legge)',
    intro: 'Date di stagione, importi unitari del budget, voci di budget e tipi di presenza.',
    sezioni: [
      {
        id: 'stagione',
        titolo: 'La stagione',
        blocchi: [
          { tipo: 'p', testo: 'Ogni struttura ha **una stagione l\'anno**: data di apertura, data di chiusura ed eventuale **pre-apertura** (dal… al…, con un importo forfait). Senza stagione non c\'è budget.' },
          { tipo: 'passi', voci: [
            'Budget e stagione → «＋ Nuova stagione» (amministratore).',
            'Anno, apertura, chiusura; se serve, pre-apertura dal/al e forfait in euro.',
            '«Salva». Per cambiarle: «Modifica date»; report e budget si ricalcolano sulle nuove date.',
          ] },
          { tipo: 'p', testo: 'Durante la pre-apertura il Report e la pagina principale mostrano la scheda del forfait: speso, residuo, disponibile al giorno e proiezione (capitolo «Report budget»).' },
        ],
      },
      {
        id: 'importi',
        titolo: 'Importi unitari',
        blocchi: [
          { tipo: 'p', testo: 'Nella tabella «Importi unitari» l\'amministratore scrive gli **euro per presenza** di ogni voce, comunicati dall\'azienda a inizio stagione, e preme «Salva importi». Restano invariati per tutta la stagione. L\'economo li vede in sola lettura.' },
        ],
      },
      {
        id: 'tipi-budget',
        titolo: 'Voci di budget',
        blocchi: [
          { tipo: 'p', testo: 'Le voci sono **uguali per tutto il gruppo**. L\'amministratore ne crea di nuove con «＋ Nuovo budget»: nome, base di calcolo e se fanno parte del costo pasto. Ogni voce diventa subito anche una **destinazione** degli spostamenti.' },
          { tipo: 'p', testo: '**Perdite e distruzioni**: voce già presente (base presenze totali). Nella scheda della stagione («Modifica date») l\'amministratore sceglie la **regola delle perdite** per quella stagione: «con il loro budget» (scrivi l\'importo per presenza tra gli importi unitari) oppure «dentro il costo pasto, in parti uguali tra colazione, pranzo e cena» (nessun importo).' },
        ],
      },
      {
        id: 'tipi-presenza',
        titolo: 'Tipi di presenza nuovi (es. Infant)',
        blocchi: [
          { tipo: 'p', testo: 'Oltre a colazione, pranzo, cena e AI si possono avere altri **divisori** del budget, per esempio gli **Infant** per un budget «Biberoneria».' },
          { tipo: 'passi', voci: [
            'Budget e stagione → «Tipi di presenza nuovi» → «＋ Nuovo tipo di presenza» → nome (es. Infant). Solo l\'amministratore crea, rinomina e disattiva.',
            '«＋ Nuovo budget» → nome (es. Biberoneria) → base «presenze Infant».',
            'Scegli l\'**avviso se mancano le presenze**: ogni giorno di stagione, solo nei giorni in cui c\'è speso su quel budget, oppure nessun avviso.',
            'Scrivi l\'importo unitario della nuova voce nella tabella «Importi unitari».',
          ] },
          { tipo: 'elenco', voci: [
            'Nella pagina Presenze compare la colonna del tipo nuovo, **solo se un budget attivo lo usa**.',
            'I tipi nuovi **non** entrano nelle presenze totali e i loro budget **non** entrano mai nel costo pasto (nel Report sono tra gli «Altri budget»).',
            'Un giorno senza numero vale **zero**.',
          ] },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'presenze',
    titolo: 'Presenze',
    perChi: 'Magazziniere, economo, amministratore',
    intro: 'Le presenze del giorno sono il divisore del budget: senza presenze il budget di quel giorno non si calcola.',
    sezioni: [
      {
        id: 'presenze-pagina',
        titolo: 'La pagina Presenze',
        blocchi: [
          { tipo: 'p', testo: 'Una riga per ogni giorno del mese scelto, con colazione (= presenze totali), pranzo, cena, AI e le colonne dei tipi nuovi. I giorni di stagione fino a ieri senza presenze sono **arancioni** («da inserire») ed elencati in alto: toccane uno per inserirlo.' },
        ],
      },
      {
        id: 'presenze-mano',
        titolo: 'Inserire un giorno a mano',
        blocchi: [
          { tipo: 'passi', voci: [
            '«＋ Inserisci un giorno», oppure tocca il giorno nella tabella.',
            'Scegli **Conteggi per pasto** (colazione, pranzo, cena, AI) oppure **Da arrangiamenti** (BB, HB, FB, AI: il programma calcola i pasti).',
            'Compila anche i tipi nuovi (es. Infant), se ci sono.',
            '«Salva». Cambiando il giorno nella finestra si caricano i numeri già salvati di quel giorno.',
          ] },
          { tipo: 'nota', testo: 'Le correzioni restano nel registro modifiche. Se il giorno veniva da un file, la finestra lo ricorda.' },
        ],
      },
      {
        id: 'presenze-file',
        titolo: 'Importare le presenze da file',
        blocchi: [
          { tipo: 'passi', voci: [
            '«⤒ Importa da file» e scegli il file del gestionale alberghiero (.csv o .xlsx).',
            'La prima volta **associa le colonne** (Data, Colazione, Pranzo, Cena, AI, facoltative BB/HB/FB e i tipi nuovi): il programma prova a riconoscerle dai titoli e ricorda la scelta per i prossimi import.',
            'Controlla l\'**anteprima**: giorni validi, righe scartate con il motivo.',
            '«Importa N giorni». I giorni già presenti si sostituiscono (la versione precedente resta nel registro).',
          ] },
          { tipo: 'p', testo: 'Se il report del gestionale alberghiero non si legge bene (PDF, colonne diverse), usa **«Copia il prompt»**: incollalo nel tuo assistente IA (ChatGPT, Claude, Gemini, Copilot…) insieme al file, e carica il CSV che ti restituisce.' },
          { tipo: 'attenzione', testo: 'Usa l\'assistente IA solo se le regole della tua azienda permettono di condividere quel file, e controlla sempre l\'anteprima prima di importare.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'documenti',
    titolo: 'Magazzino: i documenti',
    perChi: 'Magazziniere, economo',
    intro: 'Tutti i movimenti del magazzino centrale: come si creano, correggono, annullano e stampano.',
    sezioni: [
      {
        id: 'tipi-documento',
        titolo: 'I tipi di documento',
        blocchi: [
          { tipo: 'tabella', intestazioni: ['Documento', 'A cosa serve', 'Chi lo fa'], righe: [
            ['Spostamento', 'Merce dal magazzino centrale a un reparto: consumata quel giorno sulla destinazione', 'Magazziniere, economo'],
            ['Scarico materiale di consumo', 'Uscita diretta sul budget materiale di consumo', 'Magazziniere, economo'],
            ['Carico da DDT', 'Merce arrivata con il documento di trasporto, prima della fattura (prezzo facoltativo)', 'Magazziniere, economo'],
            ['Carico da fattura', 'Creato dalla pagina della fattura, uno per data di arrivo; qui si consulta', 'Magazziniere, economo (dalla fattura)'],
            ['Giacenza iniziale', 'Merce già in magazzino al primo avvio, con il costo', 'Magazziniere, economo'],
            ['Carico manuale', 'Merce entrata senza fattura da importare', 'Economo'],
            ['Inventario di reparto', 'Merce rimasta in un reparto, solo informativa: serve al consumo reale', 'Economo e magazziniere'],
            ['Inventario del magazzino', 'Conteggio della merce, completo o parziale, riferito a data e ora: le differenze vanno sulle perdite', 'Magazziniere ed economo contano; chiude l\'economo'],
            ['Reso dal reparto', 'Merce che un reparto riporta al magazzino: rientra al costo con cui era uscita, lo speso del reparto cala nel giorno del reso', 'Magazziniere, economo'],
            ['DDT di reso al fornitore', 'Merce restituita al fornitore: esce dal magazzino senza essere consumo dei reparti', 'Magazziniere, economo'],
            ['Distruzione', 'Merce eliminata (scaduta, avariata, rotta…) con il motivo: va sulle perdite o sul budget scelto', 'Magazziniere, economo'],
          ] },
          { tipo: 'p', testo: 'Si creano con «＋ Nuovo» in alto, dalla pagina dell\'area (Merce in entrata o Magazzino e reparti), dai «Documenti di magazzino» (pulsanti in alto), dalla pagina principale o dalla barra di ricerca.' },
        ],
      },
      {
        id: 'spostamento',
        titolo: 'Fare uno spostamento',
        blocchi: [
          { tipo: 'passi', voci: [
            '«＋ Nuovo spostamento». La data è oggi (cambiala se serve: conta per lo speso di quel giorno).',
            '**Reparto che riceve**: scrivi le prime lettere e Invio. Se non esiste, l\'economo può crearlo al volo con «＋ Crea …».',
            '**Chi riceve**: nome e cognome di chi prende la merce (il programma suggerisce i nomi già usati per quel reparto). Chi consegna sei tu.',
            '**Aggiungi articoli**: scrivi codice o descrizione (o usa il lettore di codici a barre) e Invio.',
            '**Quantità** (fino a 3 decimali, con la virgola) nell\'unità di uscita o di acquisto: il tasto **U** le scambia.',
            '**Destinazione**: il budget su cui va lo speso; è proposta uguale alla riga sopra. Facoltativa.',
            '«Salva documento» (oppure Ctrl+Invio).',
          ] },
          { tipo: 'p', testo: 'Ogni riga mostra la **giacenza attuale** del magazzino centrale e quella **dopo** il documento. Se va sotto zero diventa rossa: si può salvare lo stesso (il carico mancante arriverà), il valore resta provvisorio.' },
          { tipo: 'nota', testo: 'Si può fare tutto senza mouse: ogni Invio passa al campo successivo e dall\'ultimo campo della riga si torna alla ricerca articolo. A ricerca vuota Invio porta su «Salva».' },
        ],
      },
      {
        id: 'carichi',
        titolo: 'Giacenza iniziale e carico manuale',
        blocchi: [
          { tipo: 'p', testo: 'Come lo spostamento, ma senza reparto: per ogni riga quantità, **prezzo** per l\'unità scelta, e se servono scadenza e lotto. Il prezzo diventa il costo del lotto. La giacenza iniziale si usa **una volta sola**, per la merce già in magazzino quando si comincia con il programma; il carico manuale (solo economo) per la merce entrata senza una fattura da importare.' },
          { tipo: 'attenzione', testo: '**Stagione nuova**: la merce rimasta prosegue da sola, con i suoi lotti e i suoi costi. Non riscriverla come giacenza iniziale: risulterebbe doppia (il programma avvisa). Prima dell\'apertura fai un **inventario del magazzino**, che corregge le differenze.' },
        ],
      },
      {
        id: 'carico-ddt',
        titolo: 'Carico da DDT',
        blocchi: [
          { tipo: 'p', testo: 'Quando la merce arriva con il **DDT** (documento di trasporto) e la fattura arriverà dopo, la si registra subito con il carico da DDT: così è in giacenza e si può spostare ai reparti.' },
          { tipo: 'passi', voci: [
            '«＋ Carico da DDT».',
            '**Data del DDT** (il giorno in cui è arrivata la merce), **Fornitore** e **Numero del DDT** come scritto sul documento. Fornitore nuovo: scrivi il nome e «＋ Crea», con la **partita IVA** (sul DDT) e la sigla.',
            'Aggiungi gli articoli con la quantità. Il **prezzo è facoltativo**: se il DDT lo riporta scrivilo, altrimenti lascialo vuoto.',
            'Prodotto mai visto: «＋ Articolo nuovo dal DDT» (codice del fornitore, descrizione, categoria, unità).',
            '«Salva documento».',
          ] },
          { tipo: 'elenco', voci: [
            'Senza prezzo la merce vale l\'**ultimo costo noto** dell\'articolo, come valore **provvisorio** (zero se l\'articolo è nuovo), e sono provvisorie anche le uscite che la consumano.',
            'Lo stesso DDT dello stesso fornitore non si registra due volte.',
            'Quando arriva la fattura il DDT si **abbina** dalla pagina della fattura (capitolo «Fatture»): prende quantità e prezzi della fattura e lo speso dei giorni passati si ricalcola. Da quel momento il DDT si consulta soltanto.',
            'Se la fattura non arriva **entro la fine del mese successivo** alla data del DDT, la pagina principale lo segnala: sollecitala al fornitore.',
          ] },
        ],
      },
      {
        id: 'reso',
        titolo: 'DDT di reso al fornitore',
        blocchi: [
          { tipo: 'p', testo: 'Quando la merce torna al fornitore (non conforme, sbagliata, in eccesso) si fa il **DDT di reso**: la merce esce dal magazzino centrale ma **non è consumo** di nessun reparto. Il DDT stampato accompagna la merce.' },
          { tipo: 'passi', voci: [
            '«＋ Nuovo» → «Reso al fornitore (DDT di reso)», oppure dalla pagina principale.',
            '**Fornitore** a cui si restituisce la merce (obbligatorio).',
            '**Fattura d\'acquisto** (facoltativa): se la indichi escono **prima i lotti di quella fattura**, al loro costo; senza fattura la merce esce in FIFO/FEFO come in uno spostamento.',
            '**Dati di trasporto**: indirizzo del destinatario, causale, trasportatore, data e ora del ritiro, colli, peso, aspetto dei beni, porto. **Nessuno è obbligatorio**: se non li hai il reso si emette lo stesso.',
            'Aggiungi gli articoli con la quantità. Il **valore del reso** (euro per unità, senza IVA) è proposto dal costo della merce e si può cambiare; vuoto vale il costo.',
            '«Salva documento», poi «Stampa documento (PDF)» per il DDT da dare al trasportatore (firme: economo e trasportatore).',
          ] },
          { tipo: 'elenco', voci: [
            'Dopo il salvataggio, sotto ogni riga: il **costo della merce uscita** (calcolato dal server) e la **differenza** con il valore del reso, che va sulle **perdite**.',
            'Quando arriva la **nota di credito** per la merce resa, la abbini al reso dalla pagina della nota (capitolo «Note di credito»): **il valore della nota prende il posto** di quello scritto e la differenza si ricalcola.',
            'Se la nota non arriva **entro la fine del mese successivo** al reso, la pagina principale lo segnala: sollecitala al fornitore.',
          ] },
          { tipo: 'esempio', titolo: 'Reso con differenza', testo: 'Rendi 4 kg di gamberi della fattura 26/045101, costati 6,00 €/kg: escono 24,00 € di merce. Il fornitore manda una nota di 20,00 €: i 4,00 € che mancano vanno su «Perdite e distruzioni». Se la nota fosse di 25,00 €, l\'euro in più ridurrebbe le perdite.' },
        ],
      },
      {
        id: 'reso-reparto',
        titolo: 'Reso dal reparto al magazzino',
        blocchi: [
          { tipo: 'p', testo: 'Quando un reparto riporta al magazzino centrale merce che non ha usato (es. avanzata dopo un evento), si registra un **reso dal reparto**: la merce torna in giacenza e lo speso del reparto cala.' },
          { tipo: 'passi', voci: [
            '«＋ Reso dal reparto» («＋ Nuovo», pagina principale o barra di ricerca).',
            '**Reparto che restituisce** e **Chi riporta** la merce.',
            'Aggiungi gli articoli con la quantità. Per ognuno il programma propone lo **spostamento d\'origine**: l\'ultimo spostamento di quell\'articolo verso quel reparto con merce ancora da restituire. Puoi sceglierne un altro o toglierlo.',
            '**Destinazione**: proposta quella dello spostamento d\'origine; puoi cambiarla o lasciarla vuota (speso non attribuito).',
            '«Salva documento».',
          ] },
          { tipo: 'p', testo: 'La merce rientra **allo stesso costo unitario con cui era uscita** con lo spostamento d\'origine. Senza origine (merce troppo vecchia o non trovata) rientra all\'**ultimo costo d\'acquisto**, e la riga lo dice. Il reso non è un acquisto: non cambia l\'ultimo costo.' },
          { tipo: 'p', testo: 'Lo speso del reparto **cala nel giorno del reso**, sulla destinazione della riga: i giorni passati non cambiano, come lo spostamento conta tutto nel giorno in cui avviene. La merce rientrata esce di nuovo in FIFO/FEFO, dopo i lotti più vecchi.' },
          { tipo: 'attenzione', testo: 'Se restituisci più di quanto era uscito con lo spostamento d\'origine, la riga lo segnala in rosso: è consentito, ma controlla la quantità o l\'origine.' },
          { tipo: 'esempio', titolo: 'Farina riportata dalla cucina', testo: 'Lunedì sposti 12 kg di farina in cucina, sul pranzo, per 62,00 € (FIFO: 10 kg a 5,00 € e 2 kg a 6,00 €). Mercoledì la cucina ne riporta 2 kg: rientrano a 62,00 / 12 × 2 = 10,33 € e lo speso del pranzo di mercoledì cala di 10,33 €. Lunedì resta a 62,00 €.' },
        ],
      },
      {
        id: 'inventario',
        titolo: 'Inventario del magazzino centrale',
        blocchi: [
          { tipo: 'p', testo: 'L\'**inventario** confronta la merce contata con la giacenza dei documenti e corregge le giacenze. Può essere **completo** (tutto il magazzino) o **parziale** (alcune categorie o alcuni articoli, per esempio solo le bevande).' },
          { tipo: 'passi', voci: [
            '«＋ Inventario» («＋ Nuovo», pagina principale o barra di ricerca).',
            '**Data e ora di riferimento**: di solito adesso. Il lavoro non si ferma: i movimenti registrati dopo quell\'ora non toccano l\'inventario.',
            '**Cosa si conta**: tutto il magazzino, alcune categorie o alcuni articoli. «Apri inventario».',
            'Per ogni articolo scrivi la **quantità contata** (anche 0) e premi Invio: si registra subito, anche senza rete, e passi al successivo. A fianco vedi la **giacenza teorica** e la differenza. Possono contare più persone insieme, ognuna dal suo dispositivo (meglio dividersi gli scaffali).',
            'Merce trovata ma non in elenco: «＋ Articolo trovato in magazzino ma non nell\'elenco».',
            '**Sistema le differenze** (economo e magazziniere, vedi sotto).',
            '**Chiudi inventario** (solo l\'economo): un riepilogo mostra contati, ammanchi ed eccedenze; gli articoli non contati restano come sono.',
          ] },
          { tipo: 'p', testo: 'Alla chiusura la giacenza di ogni articolo contato diventa la quantità contata. Le differenze ancora aperte vanno su **«Perdite e distruzioni»** del giorno dell\'inventario, secondo la regola della stagione: gli **ammanchi** escono al costo FIFO/FEFO, le **eccedenze** entrano all\'**ultimo costo d\'acquisto** (che non cambia) e riducono le perdite.' },
          { tipo: 'p', testo: '**Sistemare le differenze.** Spesso una differenza non è merce persa ma uno spostamento scritto male: per questo, prima della chiusura, economo e magazziniere la possono riportare sugli spostamenti verso i reparti (colonna «Sistema», solo a inventario aperto).' },
          { tipo: 'elenco', voci: [
            '**In blu, c\'è più merce del previsto**: «Togli dagli spostamenti» cala la quantità dell\'ultimo spostamento dell\'articolo verso un reparto prima dell\'ora dell\'inventario; se non basta, quello prima, e così via fino all\'inventario precedente. Una riga che scende a zero si annulla. Quello che non si riesce a togliere resta come eccedenza. «Togli tutte le eccedenze dagli spostamenti» lo fa per tutti gli articoli in blu.',
            '**In rosso, manca merce**: «Assegna…» chiede dove è andata. Puoi aggiungerla a uno degli ultimi spostamenti dell\'articolo (con il suo reparto e la sua destinazione), a uno **scarico nuovo** verso un reparto scelto da te, con la destinazione, alla stessa ora dell\'inventario (un attimo prima), oppure lasciarla su «Perdite e distruzioni».',
            'Il valore è sempre quello FIFO/FEFO e lo speso del reparto cambia nel giorno dello spostamento; ogni correzione resta nel registro. La differenza si azzera subito, anche senza rete.',
          ] },
          { tipo: 'esempio', titolo: 'Differenze sistemate', testo: 'Pasta: teorica 6 kg, contati 7. Lo spostamento in cucina di ieri era di 4 kg ma ne sono usciti 3: «Togli dagli spostamenti» lo porta a 3 kg e lo speso del pranzo di ieri cala di 2 €. Olio: teorica 7 l, contati 5: «Assegna…» → «Aggiungi allo spostamento del 05/12 verso Cucina · Pranzo» e lo spostamento passa da 3 a 5 l. Alla chiusura non resta nulla sulle perdite.' },
          { tipo: 'p', testo: '**Con Excel.** Nella pagina dell\'inventario «Scarica modulo Excel» scarica l\'elenco da contare con la giacenza teorica e le quantità già scritte; compila **solo la colonna gialla «Quantità contata»** (vuota = non contato, 0 = finito, in unità di uscita, al massimo 3 decimali) e ricaricalo con «Carica Excel compilato». Prima di usare le quantità il programma mostra cosa ha letto, le righe da correggere nel file e gli articoli che non riconosce. Dalla pagina **Giacenze** «Rettifica da Excel» fa lo stesso partendo dalle giacenze di oggi e apre un inventario nuovo: l\'ora del conteggio proposta è quella in cui hai scaricato il modulo, e si può cambiare.' },
          { tipo: 'p', testo: 'Se dopo la chiusura si registra un movimento con una data precedente (per esempio uno spostamento dimenticato), la differenza si ricalcola da sola. L\'economo può correggere un conteggio anche dopo la chiusura, o **riaprire** l\'inventario: finché è aperto le sue differenze non contano.' },
          { tipo: 'attenzione', testo: 'Lo stesso articolo contato in due punti del magazzino: scrivi il totale. Se due dispositivi lo scrivono insieme, vale l\'ultimo arrivato (resta nel registro).' },
          { tipo: 'esempio', titolo: 'Inventario delle bevande', testo: 'Alle 15:00 apri un inventario delle sole bevande. L\'acqua ha teorica 120 bottiglie, ne conti 114: ammanco di 6 a 0,25 € = 1,50 € sulle perdite. Il tè freddo ha teorica 30, ne conti 32: eccedenza di 2 all\'ultimo costo 0,60 € = 1,20 € che riduce le perdite. Alle 15:30 il bar prende altra acqua: è dopo l\'ora dell\'inventario e non cambia il conteggio.' },
        ],
      },
      {
        id: 'inventario-reparto',
        titolo: 'Inventario di reparto',
        blocchi: [
          { tipo: 'p', testo: 'L\'**inventario di reparto** registra la merce rimasta in un reparto (cucina, bar…). È **facoltativo e solo informativo**: non cambia giacenze né budget e serve a calcolare il **consumo reale**. Di solito lo conta il personale del reparto (cuoco, barista) su richiesta dell\'economo, che lo controlla e lo scrive; lo possono scrivere e chiudere economo e magazziniere.' },
          { tipo: 'passi', voci: [
            '«＋ Inventario di reparto» («＋ Nuovo», pagina principale o barra di ricerca).',
            'Scegli il **reparto**, la **data e l\'ora del conteggio** (la merce arrivata dopo non è compresa) e chi ha contato. «Apri inventario di reparto».',
            'L\'elenco propone la merce arrivata al reparto dall\'inventario precedente (il primo: negli ultimi 30 giorni) e quella contata la volta prima. Scrivi la quantità (anche 0) e premi Invio: si registra subito, anche senza rete.',
            'Merce trovata ma non in elenco: «＋ Articolo trovato nel reparto ma non nell\'elenco».',
            '«Chiudi inventario». Per correggere: «Riapri per correggere», poi richiudi.',
          ] },
          { tipo: 'p', testo: '**Con Excel**: già all\'apertura, scelto il reparto, «Scarica modulo Excel» dà l\'elenco della merce arrivata al reparto e di quella contata la volta prima; fallo compilare nella colonna gialla «Quantità contata» (vuota = non contato) e ricaricalo con «Carica Excel compilato», indicando data e ora del conteggio: l\'inventario si apre già compilato. Gli stessi tasti sono nella pagina dell\'inventario aperto.' },
          { tipo: 'p', testo: 'Ogni riga mostra l\'inventario precedente, quanto è arrivato al reparto (spostamenti meno resi), la quantità contata con il suo valore all\'ultimo costo d\'acquisto e il **consumo reale** = precedente + arrivati − contata. Il primo inventario di un reparto non ha consumo: si vede dal secondo, e nella pagina «Consumo dei reparti».' },
          { tipo: 'attenzione', testo: 'Senza inventario tutto ciò che arriva al reparto risulta consumato. Un articolo non contato vale zero: alla chiusura l\'avviso ricorda quanti articoli non sono stati contati.' },
          { tipo: 'esempio', titolo: 'Bar', testo: 'Inventario del bar il 1° luglio: 10 bottiglie di sciroppo. Nel mese arrivano 40 bottiglie e ne tornano 2. Inventario del 31 luglio: 8 bottiglie. Consumo reale = 10 + 40 − 2 − 8 = 40 bottiglie; nel budget sono andate 38 bottiglie (trasferito netto).' },
        ],
      },
      {
        id: 'distruzione',
        titolo: 'Distruzione della merce',
        blocchi: [
          { tipo: 'p', testo: 'La merce che non si può usare (scaduta, avariata, rotta, richiamata dal produttore) si elimina con il documento di **distruzione**, che ne lascia traccia con il motivo.' },
          { tipo: 'passi', voci: [
            '«＋ Distruzione».',
            '**Motivo** (obbligatorio): scegli dall\'elenco; se non c\'è scrivilo e «＋ Crea» (vale per tutte le strutture). Nelle **note** i dettagli: chi ha deciso, eventuali testimoni.',
            'Aggiungi gli articoli con la quantità.',
            '**Dove va il costo**: proposto «Perdite e distruzioni»; puoi scegliere un altro budget quando la merce si è rovinata durante il servizio (es. un vassoio caduto a cena → cena).',
            '«Salva documento»; la stampa ha le firme di economo e testimone.',
          ] },
          { tipo: 'p', testo: 'La merce esce al **costo FIFO/FEFO**, come in uno spostamento. Sulle perdite conta secondo la regola della stagione (capitolo «Come ragiona il programma»).' },
        ],
      },
      {
        id: 'correggere',
        titolo: 'Correggere e annullare un documento',
        blocchi: [
          { tipo: 'p', testo: 'Un documento salvato si **corregge sul posto** (se il tuo ruolo può crearlo): aggiungi righe nel riquadro azzurro, cambia quantità o destinazioni, togli una riga con ✕. La barra in fondo dice «● Modifiche non salvate»; «Salva modifiche» le registra, «Annulla modifiche» torna alla versione salvata. Ogni correzione va nel registro.' },
          { tipo: 'p', testo: '«Annulla documento» (rosso, in alto) chiede il motivo: il documento resta nello storico come ANNULLATO e smette di contare nei valori.' },
          { tipo: 'attenzione', testo: 'Il carico da fattura e il DDT già abbinato non si correggono qui: i loro valori vengono dalla fattura. Il reso con la nota di credito abbinata si corregge annullando prima la nota.' },
        ],
      },
      {
        id: 'elenco-documenti',
        titolo: 'Trovare i documenti',
        blocchi: [
          { tipo: 'p', testo: 'La pagina «Documenti di magazzino» si apre sulla **stagione intera** (fino a oggi). Puoi cambiare il periodo (Dal/Al, Stagione, Ultimi 7 giorni, Tutto lo storico), il tipo di documento, e «Contiene l\'articolo» per vedere solo i documenti con quell\'articolo (con quantità e valore dell\'articolo in ogni documento). La colonna «Documento di origine» dice da dove nasce ogni carico: per i carichi da fattura numero, data e fornitore della fattura; per i carichi da DDT numero e fornitore del DDT, con la fattura abbinata oppure «in attesa di fattura». Scrivendo il numero della fattura in «Cerca nella tabella» (o nella barra di ricerca in alto) trovi subito il suo carico. Se non compare, controlla il periodo: il carico ha la data del DDT o della fattura, che può cadere prima dell\'apertura della stagione (usa «Tutto lo storico»).' },
        ],
      },
      {
        id: 'stampa',
        titolo: 'Stampare un documento (PDF)',
        blocchi: [
          { tipo: 'p', testo: '«Stampa documento (PDF)», in alto nel documento: A4 verticale con i **dati societari della struttura** in testa (ripetuti su ogni pagina), tutte le righe, totali, riepilogo per destinazione, note, firme e «pag. N di M».' },
          { tipo: 'elenco', voci: [
            'Spostamenti e scarichi: «**Con valori**» per l\'ufficio, «**Senza valori**» per la copia del reparto.',
            'Firme: spostamento → consegna e riceve; carichi → chi ha ricevuto la merce; reso → economo e trasportatore; distruzione → economo e testimone.',
            'DDT di reso: mittente (la struttura) e destinatario (il fornitore con l\'indirizzo), fattura d\'acquisto e i dati di trasporto scritti; quelli vuoti non compaiono.',
            'Carico da DDT: numero e fornitore del DDT; le righe senza prezzo sono indicate.',
            'Con modifiche non salvate la stampa non parte: salva prima. Un documento annullato si stampa con la scritta ANNULLATO.',
          ] },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'fatture',
    titolo: 'Fatture',
    perChi: 'Magazziniere, economo',
    intro: 'Dalla fattura elettronica del fornitore al carico in magazzino al centesimo, con il controllo dei prezzi.',
    sezioni: [
      {
        id: 'importare',
        titolo: 'Importare le fatture',
        blocchi: [
          { tipo: 'passi', voci: [
            'Scarica le fatture dal cassetto fiscale (o dal tuo programma): file **.xml**, **.p7m** (firmati) o **.zip** con più fatture.',
            'Fatture → «Importa fatture» e scegli i file, anche molti insieme. La lettura avviene sul dispositivo, anche senza rete.',
            'Controlla l\'**anteprima**: fornitore, numero, data, righe, imponibile e totale.',
            'Fornitore nuovo: conferma o cambia la **sigla** proposta (vedi sotto).',
            '«Importa». Le fatture compaiono nell\'elenco come «Da caricare».',
          ] },
          { tipo: 'elenco', voci: [
            '**Fatture doppie bloccate**: stesso file, oppure stesso fornitore con stesso numero, data e totale, anche se importate in un\'altra struttura.',
            '**Controlli dei conti**: il programma rifà i conti come lo SdI (importo di ogni riga, sconti, riepiloghi IVA, totale). Se qualcosa non torna la fattura è segnata «da guardare» ma si importa lo stesso; i dettagli sono nella sua pagina.',
            'Il **file originale** resta archiviato nel cloud: «Scarica il file originale» nella pagina della fattura (serve la rete).',
          ] },
        ],
      },
      {
        id: 'sigla',
        titolo: 'Fornitori, sigla e codici articolo',
        blocchi: [
          { tipo: 'p', testo: 'Gli articoli nati dalle fatture hanno il codice **codice prodotto del fornitore + «-» + sigla del fornitore** (es. 633028-MAR). La sigla sono 3 lettere ricavate dal nome saltando forme societarie e punteggiatura («F.lli Frontini S.r.l.» → FRO).' },
          { tipo: 'elenco', voci: [
            'La prima volta l\'operatore conferma o cambia la sigla; poi resta fissa (la cambia solo l\'amministratore).',
            'Ogni fornitore ha una sigla diversa: se è già usata il programma propone un\'alternativa (es. MRT, MA2).',
          ] },
        ],
      },
      {
        id: 'carico-fattura',
        titolo: 'Caricare una fattura in magazzino',
        blocchi: [
          { tipo: 'p', testo: 'Apri una fattura «Da caricare»: sotto i dati c\'è il riquadro **«Carico in magazzino»**.' },
          { tipo: 'passi', voci: [
            '**Merce o Non di magazzino**: ogni riga è proposta. Non di magazzino = trasporto, contributi, imballi, sconti di testata, righe senza codice o solo descrittive: diventano **costo a parte** della fattura, fuori da giacenze e budget. Correggi se serve.',
            '**Abbinamento**: le righe già viste si abbinano da sole all\'articolo. Per le altre «Abbina o crea articolo»: **articolo nuovo** (codice-sigla, descrizione, **categoria**, unità di acquisto e di uscita, conversione, eventuale materiale di consumo o FEFO) oppure **articolo esistente**. L\'abbinamento si ricorda per le prossime fatture di quel fornitore.',
            '**Prezzi**: sotto ogni riga il confronto con il listino (vedi «Listini»). Oltre la soglia della struttura la riga è arancione: controlla e spunta **«Visto»**, con una nota se serve.',
            '**DDT**: se la merce era già entrata con un carico da DDT, vedi la sezione successiva.',
            '**Data di arrivo**: proposta dal DDT della riga (senza DDT: data della fattura), modificabile. Un documento di carico per ogni data.',
            '**Quadratura**: merce + costo a parte = imponibile della fattura, **al centesimo** («torna al centesimo»).',
            '«**Carica in magazzino**». La fattura diventa «Caricata» con i collegamenti ai documenti di carico.',
          ] },
          { tipo: 'elenco', voci: [
            'I costi in magazzino sono **senza IVA** (l\'imponibile delle righe).',
            'Righe a **prezzo zero** (omaggi) entrano in giacenza a costo zero e non cambiano l\'ultimo costo dell\'articolo.',
            'Unità della fattura diversa da quella dell\'articolo: nella finestra di abbinamento indichi la conversione (es. 1 CT = 6 LT).',
          ] },
          { tipo: 'nota', testo: 'Se «Carica in magazzino» è grigio, il riquadro arancione sotto elenca esattamente cosa manca.' },
        ],
      },
      {
        id: 'ddt-fattura',
        titolo: 'Fattura di merce già entrata con il DDT',
        blocchi: [
          { tipo: 'p', testo: 'Nel carico della fattura compare il riquadro **«DDT di … ancora senza fattura»** con i DDT aperti dello stesso fornitore.' },
          { tipo: 'elenco', voci: [
            'Quelli **citati dalla fattura** (numero e data) sono già spuntati, con la scritta «citato in fattura».',
            'Gli altri si spuntano a mano: per esempio il **pane consegnato ogni mattina** con un DDT e fatturato a fine mese.',
            'Le righe della fattura, sia **una per DDT** sia **riepilogative per articolo** (es. «Pane 560 kg» per tutto il mese), si abbinano alle consegne: sotto la riga «Merce già entrata con DDT n. …».',
            '**Vale la fattura**: le righe dei DDT prendono quantità e prezzi della fattura e lo speso dei giorni passati si ricalcola. Quella merce non si carica una seconda volta, ma conta nella quadratura.',
            '**Quantità diversa** tra DDT e fattura: avviso sulla riga; la differenza va sull\'ultima consegna e l\'economo la ritrova in «da rivedere».',
            'Righe dei DDT scelti che la fattura non riporta: avviso; restano a valore provvisorio e finiscono in «da rivedere».',
            'Articolo creato dal DDT: sotto la riga «**Aggiorna con i dati della fattura**» (codice e descrizione della fattura; resta lo stesso articolo) oppure «Lascia così».',
          ] },
          { tipo: 'esempio', titolo: 'Il pane del mese', testo: 'Ogni mattina il panificio consegna il pane con un DDT: il magazziniere fa un carico da DDT senza prezzo (30 DDT in un mese). A fine mese arriva una fattura con una sola riga «Pane 560 kg — 1.120,00 €». Aprendo la fattura si spuntano i 30 DDT: il programma divide i 1.120,00 € sulle 30 consegne in proporzione ai chili, al centesimo, e ricalcola lo speso di ogni giorno.' },
        ],
      },
      {
        id: 'annullare-fattura',
        titolo: 'Fattura importata per errore',
        blocchi: [
          { tipo: 'p', testo: 'Se una fattura è stata importata per errore (es. nella struttura sbagliata) e non è ancora caricata: aprila e «Annulla fattura» con il motivo. Resta nello storico e il file si può reimportare.' },
        ],
      },
      {
        id: 'stampa-fattura',
        titolo: 'Stampare una fattura',
        blocchi: [
          { tipo: 'p', testo: '«Stampa documento (PDF)» nella pagina della fattura: copia di consultazione con fornitore, cliente (i dati societari della struttura), righe, totali e riepilogo IVA. L\'originale con valore fiscale resta il file XML.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'note-credito',
    titolo: 'Note di credito',
    perChi: 'Magazziniere, economo',
    intro: 'Come una nota di credito abbassa il costo della merce e ricalcola lo speso.',
    sezioni: [
      {
        id: 'nc-tipi',
        titolo: 'Due tipi di nota di credito',
        blocchi: [
          { tipo: 'tabella', intestazioni: ['Tipo', 'Quando', 'Effetto'], righe: [
            ['Di prezzo (abbuono)', 'Sconto, abbuono, differenza di prezzo, premio', 'Abbassa il costo della merce delle fatture collegate; lo speso già calcolato si ricalcola'],
            ['Merce resa', 'Il fornitore accredita merce restituita', 'Si abbina al DDT di reso: il suo valore diventa quello del reso, la differenza con il costo va sulle perdite'],
          ] },
          { tipo: 'p', testo: 'Il programma **propone** il tipo (merce resa se nel testo si parla di reso, restituzione, rientro; altrimenti di prezzo); tu **confermi o cambi**.' },
        ],
      },
      {
        id: 'nc-prezzo',
        titolo: 'Applicare una nota di prezzo',
        blocchi: [
          { tipo: 'passi', voci: [
            'Importa la nota come una fattura (Fatture → «Importa fatture»). Compare come «Nota di credito … Da caricare».',
            'Aprila. Nel riquadro «Nota di credito» lascia «**Di prezzo (abbuono)**».',
            '**Fatture su cui va l\'abbuono**: quelle citate dalla nota sono già spuntate. Se la nota non ne cita (es. premio di fine anno) spunta tu le fatture dello stesso fornitore. Devono essere **già caricate** in magazzino.',
            'Per ogni riga della nota: «**Abbuono merce**» (di solito) oppure «**Costo a parte**» (es. storno del trasporto: non tocca il costo degli articoli).',
            'Controlla dove va l\'abbuono e l\'**Effetto** (valore di ogni lotto prima e dopo) e che la quadratura «torni al centesimo».',
            '«**Applica la nota di credito**».',
          ] },
          { tipo: 'elenco', voci: [
            'Riga con il **codice di un articolo** delle fatture scelte: l\'abbuono va **solo sui lotti di quell\'articolo**.',
            'Riga **generica** (senza codice, o con un codice che non c\'è): l\'abbuono si divide **su tutta la merce** delle fatture scelte, in proporzione al valore di ogni lotto.',
            'Un lotto non può scendere sotto zero.',
            'Fattura citata non ancora caricata: la nota **aspetta** («Carica prima in magazzino la fattura n. …»).',
          ] },
          { tipo: 'esempio', titolo: 'Differenza di prezzo', testo: 'La fattura del 26/09 ha 19,666 kg di mazzancolle per 124,73 €. Ne sono usciti 5 kg a pranzo: 31,71 €. Arriva una nota di credito di 8,70 € «differenza prezzo» sulle mazzancolle: applicata, il lotto vale 116,03 € e quei 5 kg diventano 29,50 € nello speso del giorno.' },
          { tipo: 'p', testo: 'Dopo l\'applicazione, nella nota trovi l\'elenco delle fatture con l\'abbuono, e sulle righe dei carichi «Abbuono da nota di credito: −x €» con il costo netto. **Annullare la nota** («Annulla fattura») annulla anche i suoi abbuoni: i costi tornano come prima.' },
        ],
      },
      {
        id: 'nc-reso',
        titolo: 'Abbinare una nota per merce resa al reso',
        blocchi: [
          { tipo: 'passi', voci: [
            'Importa la nota e aprila. Nel riquadro «Nota di credito» scegli (o lascia) «**Merce resa**».',
            'Compaiono i **DDT di reso** dello stesso fornitore ancora senza nota: quello citato dalla nota (nel file o nella causale, es. «reso DDT n. 12») è già scelto, altrimenti sceglilo tu.',
            'Controlla il riepilogo: per ogni riga del reso il costo e il valore che viene dalla nota (l\'imponibile della nota diviso in proporzione), e la perdita o il guadagno.',
            '«**Abbina al reso**».',
          ] },
          { tipo: 'elenco', voci: [
            'Il magazzino non cambia: la merce era già uscita con il reso. Cambia solo la differenza sulle perdite.',
            'Nessun reso aperto per quel fornitore: prima registra il DDT di reso («＋ Nuovo» → «Reso al fornitore (DDT di reso)»).',
            '**Annullare la nota** libera il reso: torna al valore scritto e si può abbinare un\'altra nota.',
          ] },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'listini',
    titolo: 'Listini e controllo dei prezzi',
    perChi: 'Economo, amministratore (caricano); magazziniere (vede)',
    intro: 'I prezzi concordati con i fornitori e come il programma li usa per controllare le fatture.',
    sezioni: [
      {
        id: 'listini-come',
        titolo: 'Come sono fatti i listini',
        blocchi: [
          { tipo: 'elenco', voci: [
            'Un listino è di **un fornitore, per un anno**, e vale per **tutte le strutture** (fornitori nazionali) o per **una o alcune** (fornitori locali o regionali).',
            'Ogni prezzo (senza IVA) ha la data **«valido dal»**: un aggiornamento cambia solo i prezzi presenti nel file; quelli di prima restano nello **storico prezzi**.',
            'Se per una struttura valgono due listini dello stesso fornitore, vale il **più specifico** (quello con meno strutture), articolo per articolo.',
          ] },
        ],
      },
      {
        id: 'listini-carica',
        titolo: 'Caricare un listino',
        blocchi: [
          { tipo: 'passi', voci: [
            'Listini → «＋ Nuovo listino»: fornitore, anno, strutture.',
            '«⤒ Importa da file»: Excel .xlsx o .csv, una riga per articolo, prima riga con i titoli. Servono il **codice del fornitore** e il **prezzo senza IVA**; consigliata l\'**unità di misura**. Nella finestra ci sono istruzioni, esempio e modello da scaricare.',
            'La prima volta associ le colonne; per quel fornitore il programma lo ricorda.',
            'Scegli «Prezzi validi dal» e controlla l\'anteprima: articoli nuovi, prezzi che cambiano (con la variazione %), righe scartate con il motivo.',
            '«Importa».',
          ] },
          { tipo: 'p', testo: 'File in un formato diverso (PDF, foto, tabelle strane)? «Copia il prompt» e fallo trasformare dal tuo assistente IA. Toccando una riga del listino vedi lo storico del prezzo e i prezzi pagati in fattura; da lì «Cambia prezzo» o «Togli dal listino».' },
          { tipo: 'tabella', intestazioni: ['Chi', 'Cosa'], righe: [
            ['Amministratore', 'Listini di tutte le strutture e di qualsiasi struttura'],
            ['Economo', 'Listini di una o alcune delle sue strutture; aggiunge articoli «Non a listino» a ogni listino valido per la sua struttura'],
            ['Magazziniere', 'Li vede; dal carico di una fattura aggiunge gli articoli «Non a listino» ai listini delle sue strutture'],
          ] },
        ],
      },
      {
        id: 'controllo-prezzi',
        titolo: 'Il controllo dei prezzi al carico della fattura',
        blocchi: [
          { tipo: 'p', testo: 'Al carico, ogni riga di merce si confronta con il **prezzo di riferimento**: il prezzo di listino valido **alla data della fattura**; se l\'articolo non è a listino, l\'**ultimo prezzo pagato** a quel fornitore.' },
          { tipo: 'elenco', voci: [
            'Dentro la soglia della struttura (di solito ±2%): riga con ✓.',
            'Oltre la soglia: riga **arancione** «Fuori listino» con la differenza in %; per caricare si spunta «**Visto**» (con una nota facoltativa). L\'anomalia va in «da rivedere» dell\'economo e resta sulla riga della fattura.',
            '**Unità diversa** da quella del listino: il prezzo non si confronta e lo si dice.',
            '**Non a listino**: il codice non è nel listino del fornitore. Non blocca: «Aggiungi al listino» (sulla riga o «Aggiungi tutte» in cima) lo aggiunge con il prezzo della fattura.',
            'Un listino mancante non blocca nulla.',
          ] },
          { tipo: 'p', testo: 'La soglia si imposta per struttura nella pagina Strutture.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'anagrafica',
    titolo: 'Articoli, categorie e unità di misura',
    perChi: 'Magazziniere (consulta gli articoli); economo e amministratore (correggono)',
    intro: 'L\'anagrafica degli articoli è unica per tutto il gruppo.',
    sezioni: [
      {
        id: 'articoli',
        titolo: 'Gli articoli',
        blocchi: [
          { tipo: 'elenco', voci: [
            'Gli articoli **nascono soprattutto dalle fatture** (e dai DDT); amministratore ed economo possono crearli anche **a mano** («＋ Nuovo articolo»), con codice libero, per esempio per la giacenza iniziale.',
            'Ogni articolo ha **unità di acquisto** e **di uscita** con il **fattore di conversione** (es. 1 CT = 12 LT), la **categoria**, e due scelte: **materiale di consumo** (si scarica direttamente sul suo budget) e **FEFO** (esce prima la merce che scade prima).',
            'Toccando un articolo (in Articoli, Categorie, Giacenze, Listini) scegli «**Storia dei movimenti**» oppure «**Scheda articolo**» (i suoi dati e i codici dei fornitori abbinati). La scheda la correggono economo e amministratore; ogni modifica va nel registro.',
            'Un articolo non si cancella: si **disattiva**.',
          ] },
        ],
      },
      {
        id: 'voci-al-volo',
        titolo: 'Voci nuove nei menu a tendina',
        blocchi: [
          { tipo: 'p', testo: 'Se in un menu a tendina non trovi la voce (categoria, unità di misura, reparto, tipo di reparto, fornitore), **scrivila e scegli «＋ Crea …»** in fondo all\'elenco: si crea senza lasciare la maschera in cui lavori.' },
          { tipo: 'elenco', voci: [
            'Una voce **uguale** a una esistente (anche con maiuscole, accenti o spazi diversi) non si crea; per una **simile** compare «Forse cercavi…».',
            'Con la tastiera «＋ Crea» non si sceglie mai da sola: freccia giù e Invio.',
            'Categorie e unità: amministratore, economo e magazziniere. Reparti e tipi di reparto: amministratore ed economo. La voce vale subito per tutte le strutture (i reparti per la propria). Rinomina e disattivazione: solo l\'amministratore.',
          ] },
        ],
      },
      {
        id: 'categorie',
        titolo: 'Categorie merceologiche',
        blocchi: [
          { tipo: 'p', testo: 'Raggruppano gli articoli (es. Dispensa, Bevande, Pesce). Toccando una categoria vedi tutti i suoi articoli con giacenza e valore nella struttura scelta.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'giacenze-storia',
    titolo: 'Giacenze e storia di un articolo',
    perChi: 'Magazziniere, economo, amministratore; direzione e controllori (giacenze)',
    intro: 'Quanta merce c\'è, quanto vale, e tutto quello che è successo a un articolo.',
    sezioni: [
      {
        id: 'giacenze',
        titolo: 'Giacenze',
        blocchi: [
          { tipo: 'p', testo: 'Quantità e valore di ogni articolo nel magazzino centrale, calcolati dal server con FIFO/FEFO. «Mostra anche a zero» include gli esauriti. Una quantità **rossa (scoperto)** significa che è uscita più merce di quella caricata: manca un carico. Il totale in fondo somma le righe filtrate.' },
          { tipo: 'p', testo: '**Rettifica da Excel** (economo e magazziniere): «Rettifica da Excel: scarica modulo» scarica gli articoli mostrati con la giacenza teorica; scrivi le quantità contate solo nella colonna gialla e ricarica il file con «Carica Excel compilato». Si apre un inventario già compilato dove sistemi le differenze; lo chiude l\'economo. Dettagli nel capitolo dell\'inventario.' },
        ],
      },
      {
        id: 'storia',
        titolo: 'Storia articolo',
        blocchi: [
          { tipo: 'elenco', voci: [
            'Scegli l\'articolo; Dal/Al restringono il periodo (senza date: tutto lo storico).',
            'In alto: giacenza di oggi, entrate, uscite, costo medio, e una frase che riassume a parole.',
            '**Movimenti**: entrate (verdi) e uscite (azzurre) in ordine di data, con la **giacenza dopo** ogni movimento; tocca una riga per aprire il documento.',
            '**Dove è andato**: per reparto e per destinazione, con quantità, numero di volte e valore.',
            'Se la giacenza ricostruita non coincide con quella del server compare un avviso: di solito ci sono documenti non ancora inviati.',
          ] },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'report',
    titolo: 'Report budget',
    perChi: 'Economo, amministratore, direzione, controllori (il magazziniere vede «Consumo dei reparti»)',
    intro: 'Quanto si è speso rispetto al budget, per giorno e per periodo, e dove è andato lo speso.',
    sezioni: [
      {
        id: 'periodo',
        titolo: 'Scegliere il periodo',
        blocchi: [
          { tipo: 'p', testo: 'Il Report si apre sulla **stagione intera fino a oggi** (a stagione chiusa fino alla chiusura; senza stagione dal 1° gennaio). Dal/Al per qualsiasi periodo; i pulsanti Stagione, Oggi, Ieri, Ultimi 7 giorni, Mese per quelli più usati. Chi vede più strutture può passare a «Gruppo».' },
        ],
      },
      {
        id: 'tabelle-report',
        titolo: 'Cosa mostra',
        blocchi: [
          { tipo: 'tabella', intestazioni: ['Parte', 'Cosa dice'], righe: [
            ['Costo pasto', 'Colazione, pranzo, cena e totale: presenze, budget, speso, € per presenza, budget per presenza, scostamento in € e %, esito a parole'],
            ['Altri budget', 'AI bar, frigobar, animazione, materiale di consumo, budget sui tipi di presenza nuovi e gli altri creati dall\'amministratore'],
            ['Speso non attribuito', 'Merce spostata senza destinazione, con «Vedi i documenti da attribuire»'],
            ['Vendita diretta bar', 'Fuori da ogni budget'],
            ['Perdite e distruzioni', 'Merce distrutta e differenze dei resi; con la regola «dentro il costo pasto» una riga sotto il costo pasto dice quanto ne comprende'],
            ['Progressivi', 'Costo pasto del giorno, della settimana, del mese e della stagione fino all\'ultimo giorno del periodo'],
            ['Proiezione', 'Dove si arriva a fine stagione al ritmo attuale'],
            ['Ultimi 7 giorni', 'Il costo pasto giorno per giorno'],
            ['Dove va lo speso', 'Per reparto, per categoria, per articolo'],
            ['Giorni da controllare', 'Presenze senza trasferimenti, trasferimenti senza presenze, giorni fuori stagione'],
          ] },
          { tipo: 'p', testo: 'Scostamento positivo = **sopra budget** (rosso), negativo = **sotto budget** (verde). Le medie per presenza sono ponderate.' },
        ],
      },
      {
        id: 'vedi',
        titolo: 'Dal dato ai documenti: «Vedi»',
        blocchi: [
          { tipo: 'p', testo: 'Accanto ai riquadri e su ogni riga c\'è «**Vedi**»: apre i «Documenti di magazzino» con periodo e filtri già impostati, cioè i documenti che hanno prodotto quel dato. Il totale «Valore righe trovate» in fondo è il dato del Report. Nella vista di gruppo non c\'è.' },
          { tipo: 'esempio', titolo: 'Sistemare lo speso non attribuito', testo: '«Vedi i documenti da attribuire» → apri un documento → scegli la destinazione sulle righe → «Salva modifiche» → «Indietro»: il documento sparisce dall\'elenco e il Report si aggiorna.' },
        ],
      },
      {
        id: 'forfait',
        titolo: 'Forfait di pre-apertura',
        blocchi: [
          { tipo: 'p', testo: 'Se la stagione ha un **forfait di pre-apertura** (date e importo in «Budget e stagione»), dal primo giorno di pre-apertura il Report mostra in alto la sua sezione e la **pagina principale** una scheda, finché dura la pre-apertura. Conta la merce spostata con destinazione **«Pre-apertura»** nelle date del periodo.' },
          { tipo: 'tabella', intestazioni: ['Voce', 'Cosa dice'], righe: [
            ['Speso', 'Valore FIFO/FEFO della merce spostata sulla pre-apertura, dall’inizio del periodo fino alla data finale del Report'],
            ['Residuo', 'Forfait meno speso (rosso se negativo)'],
            ['Disponibile al giorno', 'Residuo diviso i giorni di pre-apertura che restano: quanto si può spendere ogni giorno per restare nel forfait'],
            ['Proiezione', 'Media giornaliera finora × giorni di pre-apertura: dove si arriva al ritmo attuale'],
          ] },
          { tipo: 'attenzione', testo: 'Avviso arancione se la proiezione supera il forfait. All’apertura il forfait si chiude: la sezione resta nel Report come riepilogo (speso e residuo finali). Merce con destinazione «Pre-apertura» ma data fuori dal periodo non conta e viene segnalata.' },
          { tipo: 'esempio', titolo: 'Forfait di 4.000 € per 30 giorni', testo: 'Dopo 12 giorni sono stati spesi 1.800 €: media 150 € al giorno, residuo 2.200 €, disponibili 122,22 € al giorno per i 18 giorni che restano. Al ritmo attuale si arriva a 4.500 €: 500 € oltre il forfait, avviso arancione.' },
        ],
      },
      {
        id: 'consumo-reparti',
        titolo: 'Consumo reale dei reparti',
        blocchi: [
          { tipo: 'p', testo: 'La pagina **«Consumo dei reparti»** (area «Costi e budget», pagina principale o barra di ricerca) mostra per ogni reparto e articolo, nel periodo scelto: **consumo reale = inventario di reparto iniziale + trasferito − resi − inventario finale**. Accanto c\'è il **trasferito netto**, cioè lo speso che va nel budget.' },
          { tipo: 'elenco', voci: [
            'Inventario iniziale: l\'ultimo inventario di reparto **chiuso prima** del periodo; finale: l\'ultimo chiuso **fino alla fine** del periodo.',
            '**Senza inventari** di reparto tutto il trasferito risulta consumato. Un articolo non contato in un inventario vale zero.',
            'Valori: trasferito e resi al costo FIFO/FEFO (quello del budget), merce contata all\'ultimo costo d\'acquisto.',
            '«Scorta nel reparto €» = trasferito netto − consumo: positivo vuol dire che il reparto ha accumulato merce già spesa nel budget ma non ancora consumata.',
          ] },
          { tipo: 'attenzione', testo: 'È solo informativo: il budget e il costo pasto restano calcolati sul trasferito (trasferito = consumato). Un consumo negativo indica merce trovata nel reparto senza che risulti arrivata: controlla il conteggio o uno spostamento mancante.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'allergeni',
    titolo: 'Allergeni e ingredienti',
    perChi: 'Economo, chef, ricevimento, amministratore; controllori e direzione consultano',
    intro: 'Allergeni di ogni prodotto e ingredienti (gruppi di prodotti equivalenti), base di ricette, libro allergeni e cartellini del buffet.',
    sezioni: [
      {
        id: 'allergeni-prodotti',
        titolo: 'Allergeni dei prodotti',
        blocchi: [
          { tipo: 'p', testo: 'Per ogni prodotto alimentare si segnano i **14 allergeni** dell’Allegato II del Regolamento (UE) n. 1169/2011, dalla scheda tecnica del fornitore. **«Può contenere tracce» vale come «contiene»**.' },
          { tipo: 'elenco', voci: [
            'Glutine (cereali che lo contengono), crostacei, uova, pesce, arachidi, soia, latte, frutta a guscio, sedano, senape, sesamo, solfiti (oltre 10 mg/kg o mg/l), lupini, molluschi.',
          ] },
          { tipo: 'passi', voci: [
            'Menu → «Cucina e allergeni» → «Allergeni dei prodotti»: si apre sui prodotti **da verificare**.',
            'Tocca il prodotto, tocca gli allergeni presenti, premi **«Salva e conferma»**. Nessun allergene: salva senza toccare nulla.',
            'Il prodotto diventa **verificato**, con nome e ora di chi l’ha controllato.',
          ] },
          { tipo: 'attenzione', testo: 'Un prodotto «da verificare» non è «senza allergeni»: i suoi allergeni non sono ancora noti. Gli articoli nuovi (anche quelli nati dalle fatture) partono da verificare. Il materiale di consumo non compare.' },
        ],
      },
      {
        id: 'ingredienti',
        titolo: 'Ingredienti',
        blocchi: [
          { tipo: 'p', testo: 'Un **ingrediente** raccoglie i prodotti equivalenti di marche diverse: «Panna da cucina» con la panna del fornitore A e quella del fornitore B. Le ricette useranno l’ingrediente: se la marca cambia, gli allergeni dei piatti si aggiornano da soli.' },
          { tipo: 'passi', voci: [
            'Menu → «Cucina e allergeni» → «Ingredienti» → «Nuovo ingrediente».',
            'Scrivi il nome, poi «Aggiungi un prodotto» per ogni marca. La ✕ toglie un prodotto (non si cancella nulla: il legame si disattiva).',
            'Sotto vedi gli allergeni dell’ingrediente: l’unione di quelli dei suoi prodotti; arancione se qualche prodotto è da verificare.',
            'Se l’ingrediente l’ha creato o cambiato lo chef, finisce nell’elenco «da rivedere» dell’economo, che controlla i prodotti collegati quando può: lo chef non resta mai bloccato.',
          ] },
          { tipo: 'esempio', titolo: 'Panna da cucina', testo: 'Panna A: latte. Panna B: latte e soia. L’ingrediente «Panna da cucina» ha latte e soia. Se si aggiunge una panna C non ancora verificata, l’ingrediente mostra «1 da verificare» finché l’economo non controlla la scheda.' },
        ],
      },
      {
        id: 'ricettario',
        titolo: 'Ricettario e ricette',
        blocchi: [
          { tipo: 'p', testo: 'Ogni struttura ha un **ricettario per stagione** (es. «Struttura A 2027»), che si può preparare anche prima dell’apertura. Lo scrivono economo e chef; il ricevimento solo se economo o amministratore gli danno il permesso «Può scrivere le ricette». Controllori e direzione lo leggono.' },
          { tipo: 'passi', voci: [
            'Menu → «Cucina e allergeni» → «Ricettario». In alto scegli l’anno; se è «(da aprire)», premi **«Apri il ricettario»**.',
            '**«Nuova ricetta»**: nome in italiano (obbligatorio) e, se vuoi, in inglese; categoria (antipasti, primi…).',
            '**«Aggiungi un ingrediente»** per ogni ingrediente; **«Aggiungi un semilavorato»** per usare un’altra ricetta dello stesso ricettario (es. il ragù nelle lasagne).',
            'Quantità, unità, porzioni e procedimento sono **facoltativi**: si scrivono anche dopo, quando c’è tempo.',
            '**«Salva»**. Per togliere un piatto: «Togli dal ricettario» (non si cancella).',
          ] },
          { tipo: 'p', testo: '**Come si calcolano gli allergeni del piatto**: per ogni ingrediente contano le marche **presenti in magazzino** nella struttura; se non ce n’è nessuna, quella dell’**ultimo carico**; se nessuna è mai stata caricata, **tutte** le marche collegate (per prudenza). Si aggiungono gli allergeni dei semilavorati e quelli **aggiunti a mano** (viola), che servono per ciò che non è negli ingredienti, come una guarnizione: si aggiungono soltanto, quelli calcolati non si tolgono mai.' },
          { tipo: 'attenzione', testo: 'Il piatto è **«da verificare»** (arancione, con il motivo) se una marca usata non ha la scheda verificata, se un ingrediente non ha prodotti collegati o se il piatto non ha ancora ingredienti. Non vuol dire «senza allergeni».' },
          { tipo: 'esempio', titolo: 'Lasagne', testo: 'Ingredienti: pasta all’uovo (glutine, uova), besciamella (semilavorato: latte, glutine), ragù (semilavorato: sedano). Allergeni delle lasagne: glutine, uova, latte, sedano. Se arriva una marca di pasta diversa con soia, quando è in magazzino la soia compare da sola.' },
          { tipo: 'p', testo: '**Ricettario comune**: le ricette di tutte le strutture e di tutti gli anni (Ricettario → «Ricettario comune»). Lo vedono economi, chef, controllori, direzione e il ricevimento con il permesso; mai con i costi. Una ricetta importata e **non cambiata** è sempre la stessa ricetta: compare una volta sola, con «Usata in» (es. «Struttura A 2026, Struttura B 2027»). Se una copia viene **cambiata** (ingredienti o semilavorati, quantità, procedimento, allergeni aggiunti a mano) diventa un’altra ricetta: nel comune compare come «Ragù · Struttura B 2027», mentre nel suo ricettario resta «Ragù». Correggere traduzioni, categoria o porzioni non la rende diversa.' },
          { tipo: 'passi', voci: [
            'Apri il ricettario della stagione nuova, poi **«Importa ricette»**.',
            '«Da dove»: un **ricettario intero** (es. «Struttura A 2026») arriva tutto spuntato; i piatti che ci sono già sono segnati «già c’è» e non si importano. Oppure il **ricettario comune**, per scegliere singole ricette (c’è la ricerca).',
            'Togli le spunte che non ti servono e premi **«Importa»**.',
          ] },
          { tipo: 'p', testo: 'Ogni ricetta importata è una **copia indipendente**: cambiarla non tocca l’originale, e nella scheda è scritto da dove viene. I **semilavorati** arrivano da soli (il ragù dentro le lasagne); se nel ricettario c’è già un piatto con lo stesso nome, si usa quello.' },
          { tipo: 'esempio', titolo: 'Lo chef cambia struttura', testo: 'Lo chef che nel 2026 era alla Struttura A passa alla Struttura B nel 2027: apre «Struttura B 2027», «Importa ricette», sceglie «Struttura A 2026» e importa tutto il suo ricettario in un colpo.' },
          { tipo: 'p', testo: '**Avvisi di cambio degli allergeni**: il programma ricalcola da solo gli allergeni dei piatti dei ricettari aperti quando una marca entra o finisce in magazzino, arriva un nuovo carico, viene corretta la scheda allergeni di un prodotto, cambiano i prodotti di un ingrediente o cambia la ricetta (anche un suo semilavorato). Se l’elenco cambia, economo, chef, controllore, ricevimento e direzione trovano in «Oggi» la riga **«Allergeni dei piatti cambiati»** con il pallino rosso; «Controlla» apre il **Libro allergeni**, in cima al quale c’è il riquadro con il piatto, cosa è cambiato (+ in arancione, − in grigio) e perché. Ognuno tocca «Visto» per conto suo; «Apri» porta alla ricetta.' },
          { tipo: 'esempio', titolo: 'Marca di pasta con la soia', testo: 'In magazzino finisce la pasta A (glutine, uova) e arriva la pasta B (glutine, uova, soia). Appena la pasta B è caricata, «Lasagne» mostra «+ Soia — in magazzino: Pasta B». Lo chef aggiorna il cartellino, il ricevimento il libro allergeni, e ognuno segna «Visto».' },
          { tipo: 'nota', testo: 'Mentre una ricetta nuova si sta scrivendo (primi 10 minuti) non nascono avvisi; più cambi ravvicinati sullo stesso piatto danno un avviso solo.' },
          { tipo: 'p', testo: '**Chiusura a fine stagione**: dalla data di chiusura della stagione (Budget e stagione) la pagina principale dell’economo chiede «Chiudere il ricettario?». «Chiudi il ricettario» lo mette in sola lettura; «Tienilo aperto» lo lascia com’è e la domanda torna dopo 30 giorni. Economo e amministratore possono anche chiuderlo o riaprirlo quando vogliono dalla pagina Ricettario.' },
        ],
      },
      {
        id: 'libro-allergeni',
        titolo: 'Libro allergeni',
        blocchi: [
          { tipo: 'p', testo: 'Il **libro allergeni** elenca tutti i piatti del ricettario della stagione con i 14 allergeni di legge (Regolamento UE n. 1169/2011, Allegato II): una riga per piatto, una colonna per allergene, un **pallino** dove l’allergene c’è, anche solo in tracce. I piatti sono divisi per categoria. Lo preparano e lo stampano economo, chef e ricevimento; controllori e direzione lo consultano.' },
          { tipo: 'passi', voci: [
            'Menu → «Cucina e allergeni» → **«Libro allergeni»** (oppure dal Ricettario o dalla pagina principale dello chef). In alto scegli l’anno del ricettario.',
            '**«Lingue del libro»**: l’italiano c’è sempre; di base c’è anche l’inglese. Puoi toglierlo o aggiungere le altre lingue: compaiono il nome del piatto (se scritto nella ricetta) e il nome degli allergeni. La scelta resta ricordata.',
            '**«Stampa il libro (PDF)»**: A4 orizzontale, con la data «aggiornato al» e il numero di pagina in ogni foglio. **«Libro in Excel»** dà lo stesso libro in un foglio di calcolo, con il perché dei piatti da verificare.',
          ] },
          { tipo: 'p', testo: 'Il libro è **sempre quello di adesso**: gli allergeni si calcolano dalle ricette con le marche presenti in magazzino, come nel Ricettario. «Aggiornato al» è l’ultimo cambio tra ricette, ingredienti dei piatti e allergeni dei prodotti usati: se è più recente della copia appesa, ristampala.' },
          { tipo: 'attenzione', testo: 'I piatti **«da verificare»** restano nel libro, in **rosso**, con gli allergeni noti finora: prima di stampare o esportare il programma dice quanti sono. Toccando il piatto si vede il perché (di solito un prodotto con la scheda da confermare in «Allergeni dei prodotti»).' },
          { tipo: 'p', testo: 'Le ricette che non si servono da sole (besciamella, fondo bruno…) si segnano nella scheda con **«Solo semilavorato»**: non entrano nel libro, ma i piatti che le usano ne prendono gli allergeni.' },
          { tipo: 'p', testo: '**Libro del giorno**: in alto «Del giorno» mostra solo i piatti scelti per un giorno e un **servizio** (colazione, pranzo, cena e gli altri che si aggiungono, es. «Snack in piscina»). Li scelgono economo, chef e ricevimento.' },
          { tipo: 'passi', voci: [
            'Libro allergeni → **«Del giorno»**; scegli il giorno e il servizio.',
            '**«Scegli i piatti»**: spunta i piatti del ricettario (c’è la ricerca) e premi «Salva». Togliendo la spunta il piatto esce dal giorno.',
            'Oppure **«Copia da…»**: di base propone lo stesso giorno della settimana scorsa e lo stesso servizio; i piatti si aggiungono a quelli già scelti. Da un giorno di un altro anno i piatti si cercano per nome nel ricettario di quest’anno; quelli che mancano sono elencati.',
            '**«Stampa il libro (PDF)»**: in testa «Cena di sabato 06/06/2027».',
            'Per lavorare sull’**intera giornata** scegli il servizio **«Tutto il giorno»**: il libro è diviso per servizio (colazione, poi pranzo, poi cena, ognuno con le sue categorie; un piatto servito a pranzo e a cena compare in tutte e due); «Scegli i piatti» ha una scheda per servizio, salvate insieme; «Copia da…» copia l’intera giornata, ogni servizio nel suo.',
          ] },
          { tipo: 'p', testo: '**Cartellini elettronici**: il pulsante **«Per i cartellini elettronici»** (nel libro completo e in quello del giorno) scarica un **file CSV** o **Excel** da caricare nel programma dei cartellini, di qualsiasi marca. Una riga per piatto con: **codice** fisso del piatto, categoria, nome in italiano e in tutte le altre lingue, allergeni a parole (italiano e inglese), una colonna **Sì/No** per ognuno dei 14 allergeni, «Da verificare», data dell’ultimo cambio. Nel libro di tutto il giorno c’è anche il servizio.' },
          { tipo: 'nota', testo: 'Il **codice** del piatto non cambia mai e una ricetta importata (es. nel ricettario dell’anno dopo) ha lo stesso codice di quella di partenza: il programma dei cartellini riconosce il piatto e lo aggiorna invece di crearne un doppione. Il collegamento automatico, senza passare dal file, arriverà quando sarà scelta la marca dei cartellini.' },
          { tipo: 'esempio', titolo: 'Menu a rotazione settimanale', testo: 'Il lunedì il menu della cena è quasi uguale a quello del lunedì prima: «Del giorno», cena di lunedì, «Copia da…» (propone già il lunedì prima), «Copia», poi «Scegli i piatti» per togliere il piatto che cambia e spuntare quello nuovo.' },
        ],
      },
      {
        id: 'cartellini',
        titolo: 'Cartellini del buffet',
        blocchi: [
          { tipo: 'p', testo: 'I **cartellini stampati** del buffet riportano **solo il nome del piatto e gli allergeni** (mai lotti o scadenze), nelle lingue scelte. Gli allergeni sono scritti con il **numero dell’Allegato II** in un cerchio colorato (1 glutine … 14 molluschi) e il nome accanto, ad esempio «① Glutine / Gluten». Un piatto senza allergeni porta «Nessuno dei 14 allergeni».' },
          { tipo: 'passi', voci: [
            'Libro allergeni (completo, del giorno o di tutto il giorno) → **«Stampa i cartellini»**.',
            'Scegli il **modello**; se serve, cambia le lingue e i segni di taglio solo per questa stampa. L’anteprima mostra il primo piatto spuntato.',
            'Tutti i piatti del libro sono già spuntati: **togli** quelli che non servono (o «Nessuno» e poi spunta i pochi da ristampare) e scegli le **copie** per piatto.',
            '**«Stampa i cartellini (PDF)»**: fogli A4 con i cartellini uno accanto all’altro e i **segni di taglio** sul bordo; si taglia seguendo i segni.',
          ] },
          { tipo: 'attenzione', testo: 'I piatti **da verificare** partono **senza spunta**: al buffet il cliente non vede l’avviso, quindi conviene prima confermare le schede dei prodotti. Se li spunti, il programma chiede conferma prima di stampare.' },
          { tipo: 'p', testo: '**Modelli, logo e colori** li prepara l’**amministratore** nella pagina **«Modelli dei cartellini»**, uguali per tutto il gruppo. «＋ Nuovo modello» parte da una preimpostazione: **10×5 cm** (10 per foglio, per i porta-cartellini in plexiglass), **a tenda** (alto il doppio, si piega a metà e si legge dai due lati del buffet; 4 per foglio), **fronte e retro** (seconda pagina da stampare sul retro, girando il foglio sul lato lungo) e **grande 15×10 cm**. Nell’editor si cambiano misura, lati, posizione del logo, modo di scrivere gli allergeni (numero e nome, solo numero, solo nome), carattere, lingue, bordo, riga «Per informazioni sugli allergeni rivolgersi al personale» e segni di taglio, con l’**anteprima dal vivo**: il cartellino stampato è uguale.' },
          { tipo: 'nota', testo: 'Il nome lungo di un piatto va a capo e il carattere si rimpicciolisce da solo perché tutto stia nel cartellino. Se cambiano gli allergeni di un piatto, l’avviso «Allergeni dei piatti cambiati» ricorda di ristampare il suo cartellino: «Stampa i cartellini», «Nessuno», spunta quel piatto.' },
          { tipo: 'esempio', titolo: 'Fronte e retro senza stampante fronte-retro', testo: 'Stampa la prima pagina, rimetti il foglio nel cassetto girato sul lato lungo e stampa la seconda: ogni retro cade dietro il suo cartellino. Se i lati non combaciano, meglio un modello «a tenda», che va con qualsiasi stampante.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'tabelle',
    titolo: 'Tabelle, Excel e PDF',
    perChi: 'Tutti',
    intro: 'Tutte le tabelle del programma funzionano allo stesso modo.',
    sezioni: [
      {
        id: 'ordinare-filtrare',
        titolo: 'Ordinare, cercare, filtrare',
        blocchi: [
          { tipo: 'elenco', voci: [
            'Tocca il **titolo di una colonna** per ordinare: ▲ crescente, ▼ decrescente, al terzo tocco torna com\'era. Ordinando per data, a parità di giorno va sopra l\'ultimo documento creato.',
            '«**Cerca nella tabella**»: cerca in tutte le colonne; con più parole restano le righe che le contengono tutte; maiuscole e accenti non contano.',
            '«**Filtri**»: un filtro per colonna (contiene… per i testi, elenco a scelta, da/a per importi, quantità e date). «Azzera filtri» li toglie.',
            'Le tabelle lunghe mostrano le prime righe («Mostrate 100 di 250 righe»): «Mostra tutte» per vederle tutte.',
          ] },
        ],
      },
      {
        id: 'colonne',
        titolo: 'Tabelle su misura (solo per te)',
        blocchi: [
          { tipo: 'elenco', voci: [
            '«⚙ Colonne»: scegli le colonne da vedere e il loro ordine.',
            'Larghezza: trascina la barretta tra i titoli; doppio clic per la larghezza automatica.',
            'La tabella si riapre con l\'ordinamento dell\'ultima volta.',
            'Tutto resta sul tuo account, su qualsiasi dispositivo; gli altri non lo vedono. «Ripristina come in origine» torna alla disposizione standard.',
          ] },
        ],
      },
      {
        id: 'esportare',
        titolo: 'Esportare in Excel o PDF',
        blocchi: [
          { tipo: 'p', testo: '«Excel» e «PDF» sopra ogni tabella esportano **le righe filtrate, nell\'ordine e con le colonne che vedi**, con un\'intestazione (titolo, struttura, filtri, data e ora, utente). In Excel importi e quantità sono numeri veri e le date sono date; il PDF è A4 orizzontale con i numeri di pagina. Funziona anche senza rete.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'senza-rete',
    titolo: 'Lavorare senza rete',
    perChi: 'Tutti',
    intro: 'Il programma funziona anche senza connessione: ecco cosa succede ai dati.',
    sezioni: [
      {
        id: 'offline',
        titolo: 'Come funziona',
        blocchi: [
          { tipo: 'elenco', voci: [
            'I dati delle tue strutture stanno anche sul dispositivo: puoi consultare, creare documenti, importare fatture, inserire presenze.',
            'Quello che fai resta in **coda** e parte da solo quando torna la rete. In alto vedi «Senza rete» o il numero di operazioni in attesa; «Server non raggiungibile» con «Ricollega» se la rete c\'è ma il server non risponde.',
            'Inviare due volte la stessa operazione non crea doppioni: ogni dato ha un identificativo nato sul dispositivo.',
            'Numeri dei documenti e valori FIFO definitivi arrivano dal server alla sincronizzazione.',
            'Servono la rete: creare utenti, il registro modifiche, scaricare il file originale di una fattura.',
          ] },
          { tipo: 'attenzione', testo: 'Non cancellare i dati del browser con operazioni in attesa: si perderebbero quelle non ancora inviate. Aspetta «Sincronizzato».' },
        ],
      },
      {
        id: 'respinte',
        titolo: 'Operazioni respinte',
        blocchi: [
          { tipo: 'p', testo: 'Se il server non accetta un\'operazione (es. permesso mancante, codice doppio), non si perde: finisce in **Operazioni respinte**, descritta a parole con il motivo e «Apri documento». Un\'operazione respinta non blocca le altre. Rifai l\'operazione nel modo corretto, poi «Segna come visto».' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'amministrazione',
    titolo: 'Strutture, reparti, utenti e registro',
    perChi: 'Amministratore, economo',
    intro: 'Le impostazioni di base.',
    sezioni: [
      {
        id: 'strutture',
        titolo: 'Strutture',
        blocchi: [
          { tipo: 'elenco', voci: [
            '**Materiale di consumo**: al carico della fattura (senza giacenza) oppure all\'uscita dall\'economato (con giacenza e scarico).',
            '**Soglia prezzo**: oltre questa differenza dal prezzo di riferimento la riga della fattura è «fuori listino» (di solito ±2%).',
            '**Dati societari**: ragione sociale, sede, P.IVA, codice fiscale, telefono, email, PEC, codice SDI, indirizzo della struttura. Sono l\'intestazione dei documenti stampati; ogni struttura ha i suoi (le strutture possono essere di società diverse).',
          ] },
        ],
      },
      {
        id: 'reparti',
        titolo: 'Reparti',
        blocchi: [
          { tipo: 'p', testo: 'I reparti che ricevono merce (cucina, sala, bar, mensa del personale…), con il tipo e le eventuali **destinazioni ammesse** (si possono scegliere tutte le voci di budget attive, anche quelle create dall\'amministratore, e la vendita diretta). Si creano dalla pagina Reparti o al volo dallo spostamento; non si cancellano, si disattivano.' },
        ],
      },
      {
        id: 'utenti',
        titolo: 'Utenti',
        blocchi: [
          { tipo: 'p', testo: 'L\'amministratore crea tutti gli utenti, con ruolo e strutture (per il controllore: tutte o alcune). L\'economo crea magazzinieri, chef e ricevimento delle sue strutture (al ricevimento può dare il permesso «Può scrivere le ricette»). Serve la rete. Un utente non si cancella: si disattiva.' },
        ],
      },
      {
        id: 'registro',
        titolo: 'Registro modifiche',
        blocchi: [
          { tipo: 'p', testo: 'Ogni modifica ai dati con prima, dopo, autore, «Fatta il» (ora del dispositivo) e «Arrivata il» (ora del server). «Conflitto» = due persone hanno modificato lo stesso dato senza vedersi: vale l\'ultima arrivata, la versione superata resta qui. Solo amministratore, serve la rete.' },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'faq',
    titolo: 'Domande frequenti e curiosità',
    perChi: 'Tutti',
    intro: 'Le domande più comuni, con la risposta breve.',
    sezioni: [
      {
        id: 'faq-merce',
        titolo: 'Merce e magazzino',
        blocchi: [
          { tipo: 'esempio', titolo: 'La merce è arrivata ma la fattura no: cosa faccio?', testo: 'Fai un «Carico da DDT», anche senza prezzi. La merce è subito in giacenza e la puoi spostare. Quando arriva la fattura, aprila: il DDT si abbina e prende i prezzi veri.' },
          { tipo: 'esempio', titolo: 'Posso far uscire merce che risulta finita?', testo: 'Sì: la giacenza «dopo» diventa rossa ma si salva. Il valore resta provvisorio finché qualcuno non registra il carico mancante; poi si ricalcola da solo.' },
          { tipo: 'esempio', titolo: 'Ho sbagliato la quantità in uno spostamento di ieri.', testo: 'Apri il documento (Documenti di magazzino, o cercalo con la barra in alto), correggi la quantità e «Salva modifiche». I valori e il Report si ricalcolano; la correzione resta nel registro.' },
          { tipo: 'esempio', titolo: 'Ho fatto un documento che non dovevo fare.', testo: '«Annulla documento» con il motivo. Non si cancella, ma smette di contare.' },
          { tipo: 'esempio', titolo: 'Devo rendere merce al fornitore ma non so ancora quanto mi riconosce.', testo: 'Fai il «DDT di reso» lasciando il valore proposto (il costo). Quando arriva la nota di credito la abbini al reso: vale la nota e l\'eventuale differenza va sulle perdite.' },
          { tipo: 'esempio', titolo: 'Un cartone di uova si è rotto durante la colazione.', testo: 'Fai una «Distruzione» con motivo «Rotto o danneggiato» e, sulla riga, «Dove va il costo» = Colazione: conta come speso della colazione invece che sulle perdite.' },
          { tipo: 'esempio', titolo: 'In basso è comparso «È disponibile una versione nuova del programma».', testo: 'Salva il lavoro in corso e tocca «Aggiorna ora»: l\'app si ricarica in pochi secondi con le novità, i dati salvati restano. Con «Più tardi» l\'avviso torna dopo mezz\'ora; la versione nuova si installa comunque alla prossima apertura dell\'app.' },
          { tipo: 'esempio', titolo: 'Perché il numero del documento dice «provvisorio»?', testo: 'Il numero lo dà il server quando il documento arriva. Senza rete resta provvisorio; con la rete arriva in pochi secondi.' },
        ],
      },
      {
        id: 'faq-fatture',
        titolo: 'Fatture e prezzi',
        blocchi: [
          { tipo: 'esempio', titolo: 'Il prezzo in fattura è più alto del listino.', testo: 'La riga è arancione: controlla, spunta «Visto» e scrivi una nota se serve (es. «aumento comunicato»). Puoi caricare; l\'economo lo vede in «da rivedere».' },
          { tipo: 'esempio', titolo: 'Il fornitore manda uno sconto a fine anno.', testo: 'È una nota di credito di prezzo che non cita fatture: aprila, spunta le fatture dell\'anno di quel fornitore e applicala. Lo sconto si divide su tutta la loro merce in proporzione.' },
          { tipo: 'esempio', titolo: 'Ho importato la fattura nella struttura sbagliata.', testo: 'Se non è ancora caricata: «Annulla fattura» con il motivo, poi cambia struttura in alto e reimporta il file.' },
          { tipo: 'esempio', titolo: 'Perché il trasporto non entra nel costo degli articoli?', testo: 'Le righe non di magazzino (trasporto, contributi, imballi, sconti di testata) sono un costo a parte della fattura: non cambiano il costo degli articoli e non entrano nei budget, ma si vedono nella fattura.' },
        ],
      },
      {
        id: 'faq-budget',
        titolo: 'Budget e report',
        blocchi: [
          { tipo: 'esempio', titolo: 'Il report di ieri non ha budget.', testo: 'Mancano le presenze di quel giorno (la pagina principale lo segnala) oppure il giorno è fuori dalle date di stagione.' },
          { tipo: 'esempio', titolo: 'Perché il costo pasto non è presenze × (colazione + pranzo + cena)?', testo: 'Perché a pranzo e a cena ci sono meno persone che a colazione: si somma il budget di ogni pasto, ciascuno con le sue presenze.' },
          { tipo: 'esempio', titolo: 'Lo speso di un giorno passato è cambiato da solo.', testo: 'È arrivato un documento con data passata, una fattura per merce entrata con DDT senza prezzo, o una nota di credito: il server ricalcola le uscite da quella data in avanti.' },
        ],
      },
      {
        id: 'curiosita',
        titolo: 'Curiosità',
        blocchi: [
          { tipo: 'elenco', voci: [
            'Le quantità arrivano a 3 decimali e i prezzi unitari delle fatture fino a 8: i conti si fanno con numeri decimali esatti, mai arrotondati per strada.',
            'Quando un importo si divide su più righe (una nota di credito, la fattura del pane), i centesimi che avanzano vanno alle righe con la parte decimale più grande: la somma torna sempre esatta.',
            'Il tema scuro è comodo in magazzino con poca luce; «Automatica» segue il tablet.',
            'Su un dispositivo nuovo il programma si allinea da solo al primo accesso.',
          ] },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'glossario',
    titolo: 'Glossario',
    perChi: 'Tutti',
    intro: 'Le parole e le sigle usate nel programma.',
    sezioni: [
      {
        id: 'termini',
        titolo: 'Termini',
        blocchi: [
          { tipo: 'tabella', intestazioni: ['Termine', 'Significato'], righe: [
            ['Abbuono', 'Riduzione del costo della merce dovuta a una nota di credito di prezzo'],
            ['AI', 'All Inclusive: ospiti con trattamento tutto compreso'],
            ['Allergeni (i 14)', 'Le sostanze dell’Allegato II del Regolamento (UE) n. 1169/2011 da dichiarare ai clienti; «può contenere tracce» vale come «contiene»'],
            ['Area', 'Gruppo del menu per compito (es. Merce in entrata): apre una pagina con i tasti delle azioni e le pagine da consultare'],
            ['BB / HB / FB', 'Pernottamento e colazione / mezza pensione / pensione completa'],
            ['Costo a parte', 'Righe di fattura non di magazzino (trasporto, contributi, sconti di testata): fuori da giacenze e budget'],
            ['Consumo reale', 'Quello che un reparto ha davvero usato: inventario iniziale + trasferito − resi − inventario finale (solo informativo)'],
            ['Costo pasto', 'Somma dei budget (o dello speso) di colazione, pranzo e cena'],
            ['DDT', 'Documento di trasporto che accompagna la merce alla consegna'],
            ['Destinazione', 'La voce di budget su cui va lo speso di una riga di spostamento'],
            ['Economato', 'Il magazzino centrale della struttura'],
            ['FEFO', 'First Expired, First Out: esce prima la merce che scade prima'],
            ['FIFO', 'First In, First Out: esce prima la merce entrata prima'],
            ['Forfait', 'Importo fisso del budget di pre-apertura'],
            ['Giacenza', 'Merce presente nel magazzino centrale, in quantità e valore'],
            ['Imponibile', 'Importo senza IVA: è il costo usato in magazzino'],
            ['Ingrediente', 'Gruppo di prodotti equivalenti di marche diverse (es. Panna da cucina), usato nelle ricette'],
            ['Inventario', 'Conteggio della merce: nel magazzino centrale corregge le giacenze; nei reparti è solo informativo'],
            ['Libro allergeni', 'Elenco dei piatti con i 14 allergeni, da tenere a disposizione dei clienti'],
            ['Lotto', 'Ogni entrata di merce, con la sua quantità, il suo costo e la sua data'],
            ['Nota di credito', 'Documento del fornitore che riduce un importo fatturato (TD04)'],
            ['Perdite e distruzioni', 'Merce distrutta e differenze dei resi al fornitore; budget a parte o dentro il costo pasto, secondo la regola della stagione'],
            ['Pre-apertura', 'Periodo prima dell’apertura in cui si prepara la struttura, con un budget a forfait'],
            ['Presenze totali', 'Le presenze a colazione: base di frigobar, animazione, materiale di consumo'],
            ['Provvisorio', 'Valore non ancora definitivo (vedi capitolo «Come ragiona il programma»)'],
            ['Reso (DDT di reso)', 'Documento che accompagna la merce restituita al fornitore'],
            ['Reso dal reparto', 'Merce che un reparto riporta al magazzino centrale: rientra al costo con cui era uscita'],
            ['SdI', 'Sistema di Interscambio dell\'Agenzia delle Entrate, da cui arrivano le fatture elettroniche'],
            ['Semilavorato', 'Ricetta usata dentro un’altra (es. il ragù nelle lasagne); con «Solo semilavorato» non entra nel libro allergeni'],
            ['Sigla', 'Le 3 lettere del fornitore nei codici articolo (es. -MAR)'],
            ['Speso', 'Valore della merce uscita dal magazzino centrale (trasferito = consumato)'],
            ['Speso non attribuito', 'Speso senza destinazione: conta nel reparto ma in nessun budget'],
            ['Sincronizzazione', 'L\'invio dei dati dal dispositivo al cloud e il loro aggiornamento'],
          ] },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------------------------
  {
    id: 'novita',
    titolo: 'Novità e funzioni in arrivo',
    perChi: 'Tutti',
    intro: 'Cosa è cambiato di recente e cosa arriverà. Questo capitolo si aggiorna a ogni novità.',
    sezioni: [
      {
        id: 'registro-novita',
        titolo: 'Novità',
        blocchi: [
          { tipo: 'tabella', intestazioni: ['Data', 'Novità'], righe: [
            ['12/12/2026', 'Magazzino: gli omaggi non cambiano più l\'ultimo costo noto; le uscite di articoli che costano meno di un centesimo al pezzo non danno più valori negativi; stagione nuova: la merce rimasta prosegue da sola, la giacenza iniziale avvisa se la merce c\'è già e l\'«Avvio della stagione» propone l\'inventario di apertura'],
            ['06/12/2026', 'Inventario con Excel: «Scarica modulo Excel» e «Carica Excel compilato» nelle Giacenze («Rettifica da Excel»), nell\'inventario del magazzino e in quello di reparto, anche all\'apertura; si compila solo la colonna gialla delle quantità. Differenze dell\'inventario sistemate sugli spostamenti verso i reparti (eccedenze tolte dagli ultimi spostamenti, ammanchi assegnati a uno spostamento, a uno scarico nuovo o alle perdite), da economo e magazziniere'],
            ['06/12/2026', 'Smartphone: la barra delle aree in basso si scorre a destra e a sinistra al posto del menu «Altro»'],
            ['06/12/2026', 'Menu in aree definitivo: una voce per compito (Oggi, Merce in entrata, Magazzino e reparti, Costi e budget, Cucina e allergeni, Impostazioni); ogni area apre una pagina con i tasti delle azioni e le pagine da consultare. Restano «＋ Nuovo» in alto, i preferiti con la stellina ☆, gli usati di recente e, sullo smartphone, la barra delle aree in basso'],
            ['06/12/2026', 'Pallini con il numero su aree, pagine e barra in basso (rosso = molto importante, arancio = da fare, giallo = da tenere d’occhio); in «Oggi» una riga per categoria che porta dove si risolve, con le voci in evidenza; «Da fare» con i particolari nelle pagine d’area; avvisi sugli allergeni dei piatti nel Libro allergeni; «Da rivedere» a tendina; percorsi «Ogni giorno», «Fine mese» e «Chiusura della stagione»'],
            ['06/12/2026', 'Manuale e Guida ricontrollati da cima a fondo e allineati al programma di oggi (ruoli, avvisi, pagina principale, glossario); Guida propria per le pagine delle aree'],
            ['05/12/2026', 'Cartellini del buffet stampati: «Stampa i cartellini» dal libro allergeni (piatti e copie, PDF con i segni di taglio); modelli con anteprima dal vivo, logo e colori del gruppo nella pagina «Modelli dei cartellini» (amministratore): un lato, a tenda o fronte e retro, allergeni con numero e nome'],
            ['04/12/2026', 'File per i cartellini elettronici (CSV ed Excel) dal libro allergeni, con il codice fisso del piatto, nomi in tutte le lingue e Sì/No per ogni allergene'],
            ['04/12/2026', '«Tutto il giorno» nei piatti del giorno: libro diviso per servizio, scelta dei piatti con una scheda per servizio, copia dell’intera giornata'],
            ['04/12/2026', 'Piatti del giorno per servizio (colazione, pranzo, cena e servizi aggiunti) con «Copia da…»; libro allergeni del giorno in PDF ed Excel'],
            ['04/12/2026', 'Libro allergeni: tutti i piatti della stagione con i 14 allergeni, per categoria; stampa PDF ed Excel in italiano e inglese (o altre lingue); piatti da verificare in rosso. Nelle ricette, la spunta «Solo semilavorato»'],
            ['03/12/2026', 'Avvisi «Allergeni dei piatti cambiati» (calcolo sul server, «Visto» personale); domanda di chiusura del ricettario a fine stagione; «Chiudi» e «Riapri il ricettario»'],
            ['03/12/2026', 'Ricettario comune di tutte le strutture e di tutti gli anni, senza doppioni (versioni cambiate con struttura e anno); «Importa ricette»: un ricettario intero o singole ricette, con i semilavorati'],
            ['03/12/2026', 'Ricettario di struttura per stagione: ricette con nomi in più lingue, categoria, ingredienti e semilavorati (quantità facoltative), allergeni del piatto calcolati dalle marche in magazzino, allergeni aggiunti a mano (motivo facoltativo); permesso «Può scrivere le ricette» per il ricevimento'],
            ['03/12/2026', 'Avviso «È disponibile una versione nuova del programma»: l\'app controlla da sola e si aggiorna con «Aggiorna ora», senza chiuderla e riaprirla'],
            ['03/12/2026', 'Menu più semplici: ogni ruolo vede solo le pagine del suo lavoro (magazziniere: lavoro quotidiano; direzione e controllori: report, giacenze, ingredienti e allergeni). Il ricevimento vede ingredienti e allergeni in sola lettura; il controllore (anche l’F&B manager) rivede gli ingredienti dello chef'],
            ['03/12/2026', 'Allergeni dei prodotti (14 di legge, «da verificare» finché nessuno controlla la scheda tecnica), ingredienti come gruppi di prodotti equivalenti, ruoli Chef e Ricevimento con interfaccia ridotta e senza dati di costo'],
            ['03/12/2026', 'Forfait di pre-apertura nel Report budget e sulla pagina principale: speso, residuo, disponibile al giorno e proiezione, con avviso arancione se si va oltre'],
            ['03/12/2026', 'Inventario di reparto (facoltativo, solo informativo) e pagina «Consumo dei reparti»: consumo reale = inventario iniziale + trasferito − resi − inventario finale, accanto al trasferito'],
            ['03/12/2026', 'Inventario del magazzino centrale, completo o parziale, riferito a data e ora, con la giacenza teorica durante il conteggio; alla chiusura (economo) le differenze vanno su «Perdite e distruzioni»'],
            ['03/12/2026', 'Reso dal reparto al magazzino centrale: la merce rientra al costo con cui era uscita (spostamento d’origine proposto dal programma) e lo speso del reparto cala nel giorno del reso'],
            ['03/12/2026', 'Smartphone: interfaccia compatta e distinta da quella del tablet (misure ridotte, barra in alto su una riga, menu compatto, campi a tutta larghezza, tabelle come schede, barre nascoste mentre si scrive, finestre a tutto schermo)'],
            ['27/10/2026', 'DDT di reso al fornitore (con la nota di credito per merce resa) e distruzione motivata; budget «Perdite e distruzioni» con la regola della stagione'],
            ['27/10/2026', 'Magazzino: colonna «Documento di origine» (fattura o DDT da cui nasce il carico), cercabile per numero di fattura'],
            ['20/10/2026', 'Manuale completo (questa pagina), raggiungibile da ogni pagina e dalla barra di ricerca'],
            ['20/10/2026', 'Barra di ricerca fissa in alto (Ctrl+K): funzioni, pagine, spiegazioni e dati'],
            ['20/10/2026', 'Note di credito di prezzo: abbuono sul costo della merce e ricalcolo dello speso'],
            ['20/10/2026', 'Carico da DDT e abbinamento alla fattura, anche con più DDT (es. il pane del mese)'],
            ['20/10/2026', 'Tipi di presenza nuovi (es. Infant) e budget su di essi'],
            ['19/10/2026', 'Listini dei fornitori e controllo dei prezzi al carico delle fatture'],
            ['19/10/2026', 'Scheda articolo; categorie con i loro articoli; «da rivedere» con il dato esatto'],
            ['16/10/2026', 'Pagina principale guidata; tabelle su misura; voci nuove nei menu a tendina'],
            ['15/10/2026', 'Import delle fatture elettroniche e carico in magazzino; stampa dei documenti in PDF'],
          ] },
        ],
      },
      {
        id: 'in-arrivo',
        titolo: 'In arrivo',
        blocchi: [
          { tipo: 'elenco', voci: [
            'Collegamento automatico con i cartellini elettronici, quando sarà scelta la marca (ora si passa dal file CSV o Excel).',
            'Costo dei piatti calcolato dalle ricette.',
            'Messa in produzione, copie di sicurezza automatiche ed esportazione completa dei dati.',
          ] },
        ],
      },
    ],
  },
];

/** Testo di un blocco, per la ricerca. */
function testoBlocco(b: Blocco): string {
  switch (b.tipo) {
    case 'elenco':
    case 'passi':
      return b.voci.join(' ');
    case 'tabella':
      return [...b.intestazioni, ...b.righe.flat()].join(' ');
    case 'esempio':
      return `${b.titolo} ${b.testo}`;
    default:
      return b.testo;
  }
}

/** Tutto il testo di una sezione (con il titolo del capitolo), senza segni di formattazione: per cercare. */
export function testoSezione(c: Capitolo, s: Sezione): string {
  return `${c.titolo} ${s.titolo} ${s.blocchi.map(testoBlocco).join(' ')}`.replace(/\*\*/g, '');
}
