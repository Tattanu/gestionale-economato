import type { Ruolo } from './dominio';

// Revisione dei menu per ruolo (decisione dell'utente del 03/12/2026, regola «semplificare»): ogni ruolo vede nel
// menu e nella barra di ricerca solo le pagine del suo lavoro. Unico elenco per menu e ricerca.
// Le pagine restano raggiungibili dai collegamenti interni (es. «Apri documento» dal Report) se il ruolo può leggerne
// i dati: qui si decide solo cosa si mostra; i dati di costo li ferma già il server (chef e ricevimento).

const TUTTI: Ruolo[] = ['amministratore', 'direzione', 'controllore', 'economo', 'magazziniere', 'chef', 'ricevimento'];
const GESTORI: Ruolo[] = ['amministratore', 'economo'];
/** lavoro quotidiano di magazzino */
const MAGAZZINO: Ruolo[] = [...GESTORI, 'magazziniere'];
/** direzione e controllori (anche l'F&B manager): solo i report, in sola lettura */
const CONTROLLO: Ruolo[] = ['direzione', 'controllore'];

export const PAGINE_PER_RUOLO: Record<string, Ruolo[]> = {
  '/': TUTTI,
  // prototipo del menu in aree (05/12/2026): ogni area contiene solo pagine e azioni ammesse (lib/aree.ts)
  '/area': TUTTI,
  '/report': [...GESTORI, ...CONTROLLO],
  '/consumo-reparti': [...MAGAZZINO, ...CONTROLLO],
  '/giacenze': [...MAGAZZINO, ...CONTROLLO],
  '/magazzino': MAGAZZINO,
  '/fatture': MAGAZZINO,
  '/storia': MAGAZZINO,
  '/presenze': MAGAZZINO,
  '/articoli': MAGAZZINO,
  '/listini': GESTORI,
  '/budget': GESTORI,
  '/categorie': GESTORI,
  '/reparti': GESTORI,
  '/strutture': GESTORI,
  '/utenti': GESTORI,
  '/registro': ['amministratore'],
  // Fase 5: chef e ricevimento; direzione e controllori in sola lettura (controllo allergeni)
  '/ricette': [...GESTORI, 'chef', 'ricevimento', ...CONTROLLO],
  '/libro-allergeni': [...GESTORI, 'chef', 'ricevimento', ...CONTROLLO],
  '/ingredienti': [...GESTORI, 'chef', 'ricevimento', ...CONTROLLO],
  '/allergeni': [...GESTORI, 'chef', 'ricevimento', ...CONTROLLO],
  // Fase 5d: modelli dei cartellini, logo e colori (decisione del 05/12/2026: solo l'amministratore)
  '/cartellini': ['amministratore'],
  '/respinti': TUTTI,
  '/manuale': TUTTI,
};

/** Prima parte dell'indirizzo: «/magazzino/nuovo/spostamento?x» → «/magazzino», «/manuale#fifo» → «/manuale». */
export function basePagina(link: string): string {
  return '/' + (link.split(/[/?#]/)[1] ?? '');
}

/** Il ruolo vede la pagina nel menu e nella ricerca? */
export function vedePagina(ruolo: string | null, link: string): boolean {
  if (!ruolo) return false;
  const ammessi = PAGINE_PER_RUOLO[basePagina(link)];
  return !!ammessi && ammessi.includes(ruolo as Ruolo);
}
