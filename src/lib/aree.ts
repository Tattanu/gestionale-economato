import { vedePagina, basePagina } from './menu';
import { funzioni, type Permessi, type VoceRicerca } from './ricerca/catalogo';

// Menu in aree per compito (richiesta dell'utente del 05/12/2026, prototipo da provare): ogni area raccoglie tutto
// ciò che serve per un compito o per un evento. Le pagine si mostrano solo se il ruolo le vede (lib/menu.ts) e le
// azioni vengono dal catalogo della ricerca (stessi permessi): qui si decide solo in quale area sta ogni cosa.

export type IdArea = 'entrata' | 'magazzino' | 'costi' | 'cucina' | 'impostazioni';

export interface PaginaArea {
  link: string;
  etichetta: string;
  descrizione: string;
}

export interface DefinizioneArea {
  id: IdArea;
  titolo: string;
  /** nome corto per la barra in basso dello smartphone */
  corto: string;
  icona: string;
  /** la domanda a cui risponde l'area */
  domanda: string;
  pagine: PaginaArea[];
  /** chiavi delle funzioni del catalogo della ricerca (lib/ricerca/catalogo.ts) */
  azioni: string[];
}

export interface Area extends Omit<DefinizioneArea, 'azioni'> {
  azioni: VoceRicerca[];
}

export const AREE: DefinizioneArea[] = [
  {
    id: 'entrata',
    titolo: 'Merce in entrata',
    corto: 'Entrata',
    icona: '📥',
    domanda: 'È arrivata merce o una fattura',
    pagine: [
      { link: '/fatture', etichetta: 'Fatture', descrizione: 'Fatture e note di credito importate, da caricare in magazzino' },
      { link: '/listini', etichetta: 'Listini', descrizione: 'Prezzi dei fornitori e storico prezzi' },
    ],
    azioni: ['f-importa-fatture', 'f-carica-fatture', 'f-ddt', 'f-nota', 'f-nota-reso', 'f-reso', 'f-carico-manuale', 'f-giacenza', 'f-listino'],
  },
  {
    id: 'magazzino',
    titolo: 'Magazzino e reparti',
    corto: 'Magazzino',
    icona: '📦',
    domanda: 'Esce merce o si conta la merce',
    pagine: [
      { link: '/magazzino', etichetta: 'Documenti di magazzino', descrizione: 'Tutti i movimenti: spostamenti, scarichi, carichi, resi, inventari' },
      { link: '/giacenze', etichetta: 'Giacenze', descrizione: 'Quanta merce c\'è in magazzino e quanto vale' },
      { link: '/storia', etichetta: 'Storia articolo', descrizione: 'Entrate, uscite e giacenza di un articolo' },
    ],
    azioni: ['f-spostamento', 'f-scarico', 'f-reso-reparto', 'f-distruzione', 'f-inventario', 'f-inventario-reparto'],
  },
  {
    id: 'costi',
    titolo: 'Costi e budget',
    corto: 'Costi',
    icona: '💶',
    domanda: 'Quanto abbiamo speso, siamo nel budget',
    pagine: [
      { link: '/report', etichetta: 'Report budget', descrizione: 'Speso, budget, costo pasto, forfait di pre-apertura e perdite' },
      { link: '/consumo-reparti', etichetta: 'Consumo dei reparti', descrizione: 'Consumo reale di ogni reparto, accanto al trasferito' },
      { link: '/presenze', etichetta: 'Presenze', descrizione: 'Presenze per giorno e per pasto: la base del budget' },
      { link: '/budget', etichetta: 'Budget e stagione', descrizione: 'Stagione, importi unitari, tipi di budget e di presenza' },
    ],
    azioni: ['f-presenze', 'f-non-attribuito', 'f-stagione', 'f-tipo-presenza'],
  },
  {
    id: 'cucina',
    titolo: 'Cucina e allergeni',
    corto: 'Cucina',
    icona: '🍽️',
    domanda: 'Cosa serviamo, cosa contiene',
    pagine: [
      { link: '/ricette', etichetta: 'Ricettario', descrizione: 'Le ricette della struttura per stagione, con gli allergeni dei piatti' },
      { link: '/libro-allergeni', etichetta: 'Libro allergeni', descrizione: 'Tutti i piatti con i 14 allergeni, piatti del giorno e cartellini' },
      { link: '/ingredienti', etichetta: 'Ingredienti', descrizione: 'Gruppi di prodotti equivalenti con i loro allergeni' },
      { link: '/allergeni', etichetta: 'Allergeni dei prodotti', descrizione: 'I 14 allergeni di ogni prodotto dalla scheda tecnica' },
    ],
    azioni: ['f-ricetta', 'f-piatti-giorno', 'f-cartellini-stampati', 'f-cartellini-elettronici', 'f-importa-ricette', 'f-comune'],
  },
  {
    id: 'impostazioni',
    titolo: 'Impostazioni',
    corto: 'Impost.',
    icona: '⚙️',
    domanda: 'Come è configurato il programma',
    pagine: [
      { link: '/articoli', etichetta: 'Articoli', descrizione: 'Anagrafica di gruppo' },
      { link: '/categorie', etichetta: 'Categorie', descrizione: 'Categorie merceologiche e loro articoli' },
      { link: '/reparti', etichetta: 'Reparti', descrizione: 'Reparti della struttura e destinazioni ammesse' },
      { link: '/strutture', etichetta: 'Strutture', descrizione: 'Strutture del gruppo e dati societari' },
      { link: '/utenti', etichetta: 'Utenti', descrizione: 'Utenze e ruoli' },
      { link: '/cartellini', etichetta: 'Modelli dei cartellini', descrizione: 'Modelli dei cartellini stampati, logo e colori del gruppo' },
      { link: '/registro', etichetta: 'Registro modifiche', descrizione: 'Chi ha cambiato cosa, prima e dopo' },
      { link: '/respinti', etichetta: 'Operazioni respinte', descrizione: 'Operazioni che il server non ha accettato, da sistemare' },
    ],
    azioni: ['f-articolo', 'f-reparto', 'f-utente'],
  },
];

/** Le aree del ruolo, ognuna con le sole pagine e azioni che può usare; le aree vuote non ci sono. */
export function areeDelRuolo(p: Permessi): Area[] {
  const perChiave = new Map(funzioni(p).map((f) => [f.chiave, f]));
  return AREE.map((a) => ({
    ...a,
    pagine: a.pagine.filter((pg) => vedePagina(p.ruolo, pg.link)),
    azioni: a.azioni.map((k) => perChiave.get(k)).filter((f): f is VoceRicerca => !!f),
  }))
    // un'area con le sole «Operazioni respinte» (es. chef, direzione) non serve: ci si arriva dall'avviso in «Oggi»
    .filter((a) => a.azioni.length > 0 || a.pagine.some((pg) => pg.link !== '/respinti'));
}

/** Area a cui appartiene un indirizzo (per aprire il gruppo giusto e per il percorso «Area › Pagina»). */
export function areaDiIndirizzo(percorso: string): DefinizioneArea | undefined {
  if (percorso.startsWith('/area/')) return AREE.find((a) => a.id === percorso.split('/')[2]);
  const base = basePagina(percorso);
  return AREE.find((a) => a.pagine.some((pg) => basePagina(pg.link) === base));
}

/** Titolo leggibile di un indirizzo (per preferiti e usati di recente). */
export function titoloIndirizzo(percorso: string): string | undefined {
  if (percorso === '/') return 'Oggi';
  if (percorso === '/manuale') return 'Manuale';
  if (percorso.startsWith('/area/')) return AREE.find((a) => a.id === percorso.split('/')[2])?.titolo;
  for (const a of AREE) {
    const pg = a.pagine.find((x) => x.link === percorso);
    if (pg) return pg.etichetta;
  }
  return undefined;
}
