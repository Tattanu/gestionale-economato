import { CAPITOLI, testoSezione } from '../aiuto/manuale';
import { AIUTI, GUIDA_PAGINE } from '../aiuto/testi';
import { vedePagina } from '../menu';

// Ricerca nella barra in alto (richiesta del 20/10/2026): tutto quello che si può fare (funzioni e pagine,
// secondo il ruolo) e le spiegazioni della Guida. I dati (articoli, fatture, documenti…) si cercano a parte nel
// database del dispositivo. Funzioni pure, provate con i test.

export type GruppoRicerca = 'Funzioni' | 'Pagine' | 'Manuale' | 'Come si fa';

export interface VoceRicerca {
  chiave: string;
  gruppo: GruppoRicerca;
  titolo: string;
  descrizione: string;
  link: string;
  /** parole in più con cui la si trova (sinonimi, modi di dire) */
  parole?: string;
}

export interface Permessi {
  ruolo: string | null;
  /** amministratore ed economo */
  gestisceStruttura: boolean;
  /** amministratore */
  gestisceAnagrafica: boolean;
  /** amministratore, economo, magazziniere */
  lavoraFatture: boolean;
  scrivePresenze: boolean;
  /** Fase 5a: falso per chef e ricevimento (assente = vede i costi) */
  vedeCosti?: boolean;
  /** Fase 5a: amministratore, economo, chef */
  scriveRicette?: boolean;
  /** Fase 5b-2: vede il ricettario comune */
  vedeComune?: boolean;
  /** Fase 5c-2: compila i piatti del giorno */
  compilaMenu?: boolean;
}

/** Revisione dei menu (03/12/2026): si trovano solo le pagine che il ruolo vede nel menu (lib/menu.ts). */
function ammessa(link: string, p: Permessi): boolean {
  return vedePagina(p.ruolo, link);
}

/** Funzioni e pagine che il ruolo può usare. */
export function funzioni(p: Permessi): VoceRicerca[] {
  const movimenta = p.gestisceStruttura || p.ruolo === 'magazziniere';
  const voci: (VoceRicerca & { se?: boolean })[] = [
    // --- funzioni (azioni) ---
    { chiave: 'f-spostamento', gruppo: 'Funzioni', titolo: 'Nuovo spostamento', descrizione: 'Merce dal magazzino centrale a un reparto', link: '/magazzino/nuovo/spostamento', parole: 'uscita trasferimento reparto cucina bar consegna', se: movimenta },
    { chiave: 'f-scarico', gruppo: 'Funzioni', titolo: 'Scarico materiale di consumo', descrizione: 'Uscita diretta sul budget materiale di consumo', link: '/magazzino/nuovo/scarico_consumo', parole: 'pulizia detersivi uscita', se: movimenta },
    { chiave: 'f-ddt', gruppo: 'Funzioni', titolo: 'Carico da DDT', descrizione: 'Merce arrivata con il documento di trasporto, prima della fattura', link: '/magazzino/nuovo/carico_ddt', parole: 'bolla documento di trasporto arrivo merce entrata consegna fornitore', se: movimenta },
    { chiave: 'f-reso', gruppo: 'Funzioni', titolo: 'Reso al fornitore (DDT di reso)', descrizione: 'Merce restituita al fornitore, poi abbinata alla nota di credito', link: '/magazzino/nuovo/reso_fornitore', parole: 'reso restituzione rendere fornitore non conforme uscita ddt', se: movimenta },
    { chiave: 'f-reso-reparto', gruppo: 'Funzioni', titolo: 'Reso dal reparto', descrizione: 'Merce che un reparto riporta al magazzino centrale: rientra al costo con cui era uscita', link: '/magazzino/nuovo/reso_reparto', parole: 'reso rientro restituzione riportare ritorno reparto cucina bar magazzino avanzo', se: movimenta },
    { chiave: 'f-inventario-reparto', gruppo: 'Funzioni', titolo: 'Inventario di reparto', descrizione: 'Scrivi la merce contata in un reparto (cucina, bar…): serve al consumo reale', link: '/magazzino/nuovo/inventario_reparto', parole: 'inventario reparto cucina bar conta consumo reale rimanenze', se: movimenta },
    { chiave: 'f-rettifica-excel', gruppo: 'Funzioni', titolo: 'Rettifica inventariale da Excel', descrizione: 'Scarica il modulo delle giacenze, compila le quantità contate e ricaricalo: si apre un inventario già compilato', link: '/giacenze', parole: 'rettifica inventario excel modulo foglio file quantità contate carica scarica xlsx', se: movimenta },
    { chiave: 'f-sistema-differenze', gruppo: 'Funzioni', titolo: 'Sistemare le differenze dell’inventario', descrizione: 'Eccedenze tolte dagli ultimi spostamenti, ammanchi assegnati a uno spostamento, a un reparto o alle perdite', link: '/manuale#inventario', parole: 'differenze inventario ammanco eccedenza spostamento reparto perdite sistemare assegna togli', se: movimenta },
    { chiave: 'f-inventario', gruppo: 'Funzioni', titolo: 'Inventario del magazzino', descrizione: 'Conta la merce del magazzino centrale (tutto o in parte): le differenze vanno sulle perdite', link: '/magazzino/nuovo/inventario', parole: 'inventario conta contare conteggio giacenza differenza ammanco eccedenza rettifica fine stagione chiusura', se: movimenta },
    { chiave: 'f-distruzione', gruppo: 'Funzioni', titolo: 'Distruzione merce', descrizione: 'Merce scaduta, avariata o rotta, con il motivo: va sulle perdite', link: '/magazzino/nuovo/distruzione', parole: 'distruggere eliminare scaduto avariato rotto perdita buttare smaltimento', se: movimenta },
    { chiave: 'f-giacenza', gruppo: 'Funzioni', titolo: 'Giacenza iniziale', descrizione: 'Merce già in magazzino al primo avvio, con il costo', link: '/magazzino/nuovo/giacenza_iniziale', parole: 'inventario apertura rimanenze entrata', se: movimenta },
    { chiave: 'f-carico-manuale', gruppo: 'Funzioni', titolo: 'Carico manuale', descrizione: 'Merce entrata senza fattura da importare', link: '/magazzino/nuovo/carico_manuale', parole: 'entrata', se: p.gestisceStruttura },
    { chiave: 'f-importa-fatture', gruppo: 'Funzioni', titolo: 'Importa fatture', descrizione: 'File .xml, .p7m o .zip dal cassetto fiscale: «Importa fatture» nella pagina Fatture', link: '/fatture', parole: 'fattura elettronica xml p7m sdi cassetto fiscale nota di credito', se: p.lavoraFatture },
    { chiave: 'f-carica-fatture', gruppo: 'Funzioni', titolo: 'Caricare una fattura in magazzino', descrizione: 'Apri la fattura «Da caricare» e usa il riquadro «Carico in magazzino»', link: '/fatture', parole: 'abbina articoli carico fattura', se: p.lavoraFatture },
    { chiave: 'f-nota', gruppo: 'Funzioni', titolo: 'Applicare una nota di credito', descrizione: 'Apri la nota di credito importata: abbuono sul costo della merce delle fatture collegate', link: '/fatture', parole: 'nota credito abbuono sconto premio', se: p.lavoraFatture },
    { chiave: 'f-nota-reso', gruppo: 'Funzioni', titolo: 'Nota di credito per merce resa: abbinarla al reso', descrizione: 'Apri la nota per merce resa e scegli il DDT di reso', link: '/fatture', parole: 'nota credito merce resa reso restituzione', se: p.lavoraFatture },
    { chiave: 'f-presenze', gruppo: 'Funzioni', titolo: 'Inserire o importare le presenze', descrizione: 'Presenze del giorno a mano o dal file del gestionale alberghiero', link: '/presenze', parole: 'ospiti colazione pranzo cena all inclusive infant import', se: p.scrivePresenze },
    { chiave: 'f-listino', gruppo: 'Funzioni', titolo: 'Nuovo listino o import prezzi', descrizione: 'Listini dei fornitori da Excel/CSV, prezzi validi da una data', link: '/listini', parole: 'prezzi fornitore excel csv', se: p.gestisceStruttura },
    { chiave: 'f-articolo', gruppo: 'Funzioni', titolo: 'Nuovo articolo', descrizione: 'Articolo a mano in anagrafica (gli altri nascono dalle fatture)', link: '/articoli', parole: 'anagrafica prodotto', se: p.gestisceStruttura },
    { chiave: 'f-reparto', gruppo: 'Funzioni', titolo: 'Nuovo reparto', descrizione: 'Reparti della struttura e destinazioni ammesse', link: '/reparti', parole: 'cucina bar', se: p.gestisceStruttura },
    { chiave: 'f-utente', gruppo: 'Funzioni', titolo: 'Nuovo utente', descrizione: 'Utenze e ruoli', link: '/utenti', parole: 'magazziniere password accesso', se: p.gestisceStruttura },
    { chiave: 'f-stagione', gruppo: 'Funzioni', titolo: 'Stagione e importi del budget', descrizione: 'Date di stagione, importi unitari e regola delle perdite (amministratore)', link: '/budget', parole: 'apertura chiusura forfait pre-apertura importo unitario perdite distruzioni regola', se: p.gestisceAnagrafica },
    { chiave: 'f-tipo-presenza', gruppo: 'Funzioni', titolo: 'Nuovo tipo di presenza o nuovo budget', descrizione: 'Es. Infant e Biberoneria (amministratore)', link: '/budget', parole: 'infant biberoneria budget', se: p.gestisceAnagrafica },
    { chiave: 'f-non-attribuito', gruppo: 'Funzioni', titolo: 'Attribuire lo speso senza destinazione', descrizione: 'Righe di spostamento senza destinazione: dal Report «Vedi i documenti da attribuire»', link: '/report', parole: 'non attribuito destinazione' },
    { chiave: 'f-da-rivedere', gruppo: 'Funzioni', titolo: 'Da rivedere', descrizione: 'Quello che magazzinieri e chef hanno fatto da soli (pagina principale)', link: '/', parole: 'controllo magazziniere chef ingredienti visto', se: p.ruolo === 'economo' },
    { chiave: 'f-rivedere-ingredienti', gruppo: 'Funzioni', titolo: 'Ingredienti da rivedere', descrizione: 'Ingredienti creati o cambiati dallo chef (pagina principale)', link: '/', parole: 'controllo chef ingredienti allergeni visto revisione', se: p.ruolo === 'controllore' },
    { chiave: 'f-aggiorna', gruppo: 'Funzioni', titolo: 'Aggiornare il programma', descrizione: 'Quando c\'è una versione nuova compare l\'avviso in basso: «Aggiorna ora». Altrimenti chiudi e riapri l\'app', link: '/manuale', parole: 'aggiornamento versione nuova ricarica aggiornare app vecchia' },
    { chiave: 'f-comune', gruppo: 'Funzioni', titolo: 'Ricettario comune', descrizione: 'Le ricette di tutte le strutture e di tutti gli anni', link: '/ricette/comune', parole: 'ricettario comune ricette altre strutture anni precedenti chef', se: !!p.vedeComune },
    { chiave: 'f-importa-ricette', gruppo: 'Funzioni', titolo: 'Importare ricette', descrizione: 'Ricettario → «Importa ricette»: un ricettario intero o singole ricette dal comune', link: '/ricette', parole: 'importa importare copiare ricettario anno scorso altra struttura chef', se: p.scriveRicette },
    { chiave: 'f-avvisi-allergeni', gruppo: 'Funzioni', titolo: 'Allergeni dei piatti cambiati', descrizione: 'Riga rossa in «Oggi»; il dettaglio è in cima al Libro allergeni', link: '/libro-allergeni', parole: 'avviso avvisi allergeni cambiati piatto cartellino libro allergeni marca nuova', se: !!p.vedeComune || p.ruolo === 'ricevimento' },
    { chiave: 'f-chiudi-ricettario', gruppo: 'Funzioni', titolo: 'Chiudere il ricettario', descrizione: 'Ricettario → «Chiudi il ricettario» (fine stagione) o «Riapri il ricettario»', link: '/ricette', parole: 'chiudere chiusura riaprire ricettario fine stagione', se: p.gestisceStruttura },
    { chiave: 'f-cartellini-elettronici', gruppo: 'Funzioni', titolo: 'File per i cartellini elettronici', descrizione: 'Libro allergeni → «Per i cartellini elettronici»: CSV o Excel con codice, nomi e allergeni', link: '/libro-allergeni', parole: 'cartellini elettronici etichette elettroniche display buffet esporta csv excel codice piatto' },
    { chiave: 'f-piatti-giorno', gruppo: 'Funzioni', titolo: 'Piatti del giorno e libro allergeni del giorno', descrizione: 'Libro allergeni → «Del giorno»: giorno, servizio, «Scegli i piatti» o «Copia da…»', link: '/libro-allergeni?vista=giorno', parole: 'piatti del giorno menu servizio colazione pranzo cena buffet copia settimana libro allergeni giorno', se: !!p.compilaMenu },
    { chiave: 'f-solo-semilavorato', gruppo: 'Funzioni', titolo: 'Togliere una ricetta dal libro allergeni', descrizione: 'Nella ricetta: spunta «Solo semilavorato (non si serve da solo)»', link: '/ricette', parole: 'semilavorato besciamella fondo libro allergeni togliere nascondere', se: p.scriveRicette },
    { chiave: 'f-ricetta', gruppo: 'Funzioni', titolo: 'Nuova ricetta', descrizione: 'Nel Ricettario: «＋ Nuova ricetta» (nome, ingredienti; quantità facoltative)', link: '/ricette', parole: 'ricetta piatto nuovo scrivere aggiungere chef', se: p.scriveRicette },
    { chiave: 'f-stampa', gruppo: 'Funzioni', titolo: 'Stampare un documento in PDF', descrizione: 'Apri il documento o la fattura e premi «Stampa documento (PDF)»', link: '/magazzino', parole: 'stampa pdf firma' },
    { chiave: 'f-menu-aree', gruppo: 'Funzioni', titolo: 'Menu in aree, preferiti e «＋ Nuovo»', descrizione: 'Il menu è diviso per compito: ogni area apre una pagina con i tasti delle azioni e le pagine da consultare', link: '/manuale#menu', parole: 'menu aree navigazione preferiti stellina recenti nuovo barra in basso' },
    { chiave: 'f-pallini', gruppo: 'Funzioni', titolo: 'Pallini e cose da fare', descrizione: 'Pallino con il numero su aree e pagine: rosso molto importante, arancio da fare, giallo da tenere d’occhio', link: '/manuale#avvisi', parole: 'pallino pallini badge avvisi notifiche da fare rosso arancio giallo segnalazioni' },
    { chiave: 'f-percorsi', gruppo: 'Funzioni', titolo: 'Percorsi: ogni giorno, fine mese, chiusura', descrizione: 'In «Oggi» i passi del momento della stagione, che si spuntano da soli', link: '/manuale#maxi-tasti', parole: 'percorso percorsi passi giorno quotidiano fine mese chiusura stagione inventario finale checklist', se: p.lavoraFatture },
    { chiave: 'f-excel', gruppo: 'Funzioni', titolo: 'Esportare una tabella in Excel o PDF', descrizione: 'Pulsanti «Excel» e «PDF» sopra ogni tabella: righe filtrate, nell\'ordine a video', link: '/giacenze', parole: 'esporta excel pdf tabella' },
    // --- pagine ---
    { chiave: 'p-principale', gruppo: 'Pagine', titolo: 'Oggi (pagina principale)', descrizione: 'Avvisi e tasti per il lavoro di ogni giorno', link: '/', parole: 'home inizio pagina principale oggi' },
    { chiave: 'p-report', gruppo: 'Pagine', titolo: 'Report budget', descrizione: 'Speso, budget e costo pasto per giorno e periodo', link: '/report', parole: 'costo pasto scostamento budget speso' },
    { chiave: 'p-magazzino', gruppo: 'Pagine', titolo: 'Documenti di magazzino', descrizione: 'Tutti i movimenti: spostamenti, scarichi, carichi, DDT', link: '/magazzino', parole: 'documenti movimenti' },
    { chiave: 'p-fatture', gruppo: 'Pagine', titolo: 'Fatture', descrizione: 'Fatture e note di credito importate', link: '/fatture' },
    { chiave: 'p-listini', gruppo: 'Pagine', titolo: 'Listini', descrizione: 'Prezzi dei fornitori e storico prezzi', link: '/listini' },
    { chiave: 'p-ricette', gruppo: 'Pagine', titolo: 'Ricettario', descrizione: 'Le ricette della struttura per stagione, con gli allergeni dei piatti', link: '/ricette', parole: 'ricetta ricette piatto piatti menu buffet cucina chef semilavorato allergeni' },
    { chiave: 'f-cartellini-stampati', gruppo: 'Funzioni', titolo: 'Stampa i cartellini del buffet', descrizione: 'Libro allergeni → «Stampa i cartellini»: PDF con il modello scelto, piatti e copie', link: '/libro-allergeni', parole: 'cartellini cartellino buffet stampa segnaposto etichette piatti allergeni tenda porta cartellini plexiglass taglio' },
    { chiave: 'p-cartellini', gruppo: 'Pagine', titolo: 'Modelli dei cartellini', descrizione: 'Modelli dei cartellini stampati, logo e colori del gruppo', link: '/cartellini', parole: 'modelli cartellini cartellino logo colori misura tenda fronte retro editor anteprima' },
    { chiave: 'p-libro-allergeni', gruppo: 'Pagine', titolo: 'Libro allergeni', descrizione: 'Tutti i piatti della stagione con i 14 allergeni: stampa PDF ed Excel', link: '/libro-allergeni', parole: 'libro allergeni registro tabella piatti buffet stampa pdf excel ospiti celiaco intolleranze inglese' },
    { chiave: 'p-ingredienti', gruppo: 'Pagine', titolo: 'Ingredienti', descrizione: 'Gruppi di prodotti equivalenti (es. «Panna da cucina») con i loro allergeni', link: '/ingredienti', parole: 'ingrediente ricetta marca equivalente panna allergeni' },
    { chiave: 'p-allergeni', gruppo: 'Pagine', titolo: 'Allergeni dei prodotti', descrizione: 'I 14 allergeni di ogni prodotto dalla scheda tecnica; da verificare', link: '/allergeni', parole: 'allergeni allergene glutine latte uova scheda tecnica tracce celiaco intolleranze' },
    { chiave: 'p-forfait', gruppo: 'Pagine', titolo: 'Forfait di pre-apertura', descrizione: 'Speso, residuo, disponibile al giorno e proiezione del forfait (nel Report budget)', link: '/report', parole: 'forfait pre-apertura preapertura residuo disponibile proiezione' },
    { chiave: 'p-consumo-reparti', gruppo: 'Pagine', titolo: 'Consumo dei reparti', descrizione: 'Consumo reale di ogni reparto: inventario iniziale + trasferito − resi − inventario finale', link: '/consumo-reparti', parole: 'consumo reale reparto cucina bar inventario di reparto scorta consumato' },
    { chiave: 'p-giacenze', gruppo: 'Pagine', titolo: 'Giacenze', descrizione: 'Quanta merce c\'è in magazzino e quanto vale', link: '/giacenze', parole: 'scorte inventario valore magazzino' },
    { chiave: 'p-storia', gruppo: 'Pagine', titolo: 'Storia articolo', descrizione: 'Entrate, uscite e giacenza di un articolo', link: '/storia', parole: 'movimenti articolo' },
    { chiave: 'p-presenze', gruppo: 'Pagine', titolo: 'Presenze', descrizione: 'Presenze per giorno e per pasto', link: '/presenze' },
    { chiave: 'p-budget', gruppo: 'Pagine', titolo: 'Budget e stagione', descrizione: 'Stagione, importi unitari, tipi di budget e di presenza', link: '/budget' },
    { chiave: 'p-articoli', gruppo: 'Pagine', titolo: 'Articoli', descrizione: 'Anagrafica di gruppo', link: '/articoli' },
    { chiave: 'p-categorie', gruppo: 'Pagine', titolo: 'Categorie', descrizione: 'Categorie merceologiche e loro articoli', link: '/categorie' },
    { chiave: 'p-reparti', gruppo: 'Pagine', titolo: 'Reparti', descrizione: 'Reparti della struttura', link: '/reparti' },
    { chiave: 'p-strutture', gruppo: 'Pagine', titolo: 'Strutture', descrizione: 'Strutture del gruppo e dati societari', link: '/strutture' },
    { chiave: 'p-utenti', gruppo: 'Pagine', titolo: 'Utenti', descrizione: 'Utenze e ruoli', link: '/utenti', se: p.gestisceStruttura },
    { chiave: 'p-registro', gruppo: 'Pagine', titolo: 'Registro modifiche', descrizione: 'Chi ha cambiato cosa, prima e dopo', link: '/registro', se: p.gestisceAnagrafica },
    { chiave: 'p-respinti', gruppo: 'Pagine', titolo: 'Operazioni respinte', descrizione: 'Operazioni che il server non ha accettato, da sistemare', link: '/respinti', parole: 'errori sincronizzazione' },
    { chiave: 'p-manuale', gruppo: 'Pagine', titolo: 'Manuale', descrizione: 'La guida completa del programma, con indice e ricerca', link: '/manuale', parole: 'guida aiuto istruzioni come si usa' },
  ];
  return voci.filter((v) => v.se !== false && ammessa(v.link, p)).map(({ se: _se, ...v }) => v); // eslint-disable-line @typescript-eslint/no-unused-vars
}

// pagina della Guida (e prefisso dei suggerimenti) → indirizzo
const PAGINA: Record<string, string> = {
  principale: '/', report: '/report', 'consumo-reparti': '/consumo-reparti', magazzino: '/magazzino', documento: '/magazzino', giacenze: '/giacenze', storia: '/storia',
  presenze: '/presenze', budget: '/budget', articoli: '/articoli', articolo: '/articoli', fatture: '/fatture', fattura: '/fatture',
  carico: '/fatture', nota: '/fatture', listini: '/listini', categorie: '/categorie', reparti: '/reparti', strutture: '/strutture',
  utenti: '/utenti', registro: '/registro', respinti: '/respinti', ddt: '/magazzino/nuovo/carico_ddt', manuale: '/manuale',
  allergeni: '/allergeni', ingredienti: '/ingredienti', ricette: '/ricette', ricetta: '/ricette',
};

/** Spiegazioni della Guida e dei suggerimenti, come voci «Come si fa» (non quelle delle pagine che il ruolo non vede). */
export function comeSiFa(p: Permessi): VoceRicerca[] {
  const out: VoceRicerca[] = [];
  for (const [k, g] of Object.entries(GUIDA_PAGINE)) {
    const link = PAGINA[k];
    if (!link) continue;
    g.sezioni.forEach((s, i) => s.punti.forEach((punto, j) => out.push({
      chiave: `g-${k}-${i}-${j}`, gruppo: 'Come si fa', titolo: `${g.titolo} · ${s.titolo}`, descrizione: punto, link,
    })));
  }
  for (const [k, a] of Object.entries(AIUTI)) {
    const link = PAGINA[k.split('.')[0]] ?? (k.startsWith('menu.') ? `/${k.slice(5)}` : null);
    if (!link) continue;
    out.push({ chiave: `a-${k}`, gruppo: 'Come si fa', titolo: a.titolo, descrizione: a.testo, link });
  }
  return out.filter((v) => ammessa(v.link, p));
}

/** Le sezioni del manuale (si trovano per qualsiasi parola del loro testo). */
export function sezioniManuale(): VoceRicerca[] {
  return CAPITOLI.flatMap((c, i) => c.sezioni.map((s, j) => {
    const primo = s.blocchi.find((b) => b.tipo === 'p');
    return {
      chiave: `m-${s.id}`, gruppo: 'Manuale' as const, titolo: `${i + 1}.${j + 1} ${s.titolo}`,
      descrizione: primo && primo.tipo === 'p' ? primo.testo.replace(/\*\*/g, '') : c.intro,
      link: `/manuale#${s.id}`, parole: testoSezione(c, s),
    };
  }));
}

/** Testo confrontabile: minuscole, senza accenti né punteggiatura. */
export function normalizza(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Voci che contengono tutte le parole cercate (anche a metà parola), le migliori prima: parola trovata nel titolo,
 * all'inizio di una parola, titolo che comincia con la ricerca; a parità, prima Funzioni, poi Pagine, poi Come si fa.
 */
export function cerca(testo: string, voci: VoceRicerca[], massimo = 30): VoceRicerca[] {
  const parole = normalizza(testo).split(' ').filter(Boolean);
  if (parole.length === 0) return [];
  const peso: Record<GruppoRicerca, number> = { Funzioni: 3, Pagine: 2, Manuale: 1, 'Come si fa': 0 };
  const trovate: { v: VoceRicerca; punti: number }[] = [];
  for (const v of voci) {
    const titolo = ` ${normalizza(v.titolo)}`;
    const tutto = ` ${normalizza(`${v.titolo} ${v.parole ?? ''} ${v.descrizione}`)}`;
    if (!parole.every((p) => tutto.includes(p))) continue;
    let punti = peso[v.gruppo];
    for (const p of parole) {
      if (titolo.includes(` ${p}`)) punti += 6;
      else if (titolo.includes(p)) punti += 4;
      else if (tutto.includes(` ${p}`)) punti += 2;
    }
    if (titolo.trimStart().startsWith(parole.join(' '))) punti += 5;
    trovate.push({ v, punti });
  }
  return trovate.sort((a, b) => b.punti - a.punti || a.v.titolo.localeCompare(b.v.titolo)).slice(0, massimo).map((x) => x.v);
}
