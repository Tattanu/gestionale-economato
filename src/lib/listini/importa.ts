import { Big, perDatabase } from '../decimale';
import { normalizzaCodice, normalizzaUnita } from './riferimento';

// Fase 3c — import dei listini da file Excel/CSV del fornitore (decisione del 14/10/2026: la prima volta
// si associano le colonne, poi l'associazione si ricorda per il fornitore). Funzioni pure.
// Un aggiornamento può essere parziale: cambiano solo i codici presenti nel file.

export type CampoListino = 'codice' | 'descrizione' | 'unita' | 'prezzo';

export const CAMPI_LISTINO: { campo: CampoListino; etichetta: string; obbligatorio: boolean; parole: string[] }[] = [
  { campo: 'codice', etichetta: 'Codice prodotto del fornitore', obbligatorio: true, parole: ['codice', 'cod', 'articolo', 'code', 'sku'] },
  { campo: 'descrizione', etichetta: 'Descrizione', obbligatorio: false, parole: ['descr', 'prodotto', 'denominaz', 'nome'] },
  { campo: 'unita', etichetta: 'Unità di misura', obbligatorio: false, parole: ['u.m', 'um', 'unit', 'misura', 'conf'] },
  { campo: 'prezzo', etichetta: 'Prezzo (senza IVA)', obbligatorio: true, parole: ['prezzo', 'price', 'listino', 'importo', '€'] },
];

/** indice di colonna per ogni campo (null = non presente) */
export type MappaturaListino = Partial<Record<CampoListino, number | null>>;

export interface RigaListino {
  codice: string;
  descrizione: string | null;
  unita: string | null;
  /** formato database, 4 decimali */
  prezzo: string;
}

/** Prova a riconoscere le colonne dai nomi delle intestazioni. */
export function indovinaMappaturaListino(intestazioni: string[]): MappaturaListino {
  const m: MappaturaListino = {};
  const norm = intestazioni.map((h) => h.toLowerCase().trim());
  const usate = new Set<number>();
  // titolo uguale (3) > che inizia con la parola (2) > che la contiene (1): «DESCRIZIONE ARTICOLO» non è il codice
  const punti = (h: string, parole: string[]) => Math.max(0, ...parole.map((p) => (h === p ? 3 : h.startsWith(p) ? 2 : h.includes(p) ? 1 : 0)));
  for (const c of CAMPI_LISTINO) {
    let i = -1;
    let meglio = 0;
    norm.forEach((h, idx) => {
      const v = usate.has(idx) || h === '' ? 0 : punti(h, c.parole);
      if (v > meglio) [i, meglio] = [idx, v];
    });
    m[c.campo] = i >= 0 ? i : null;
    if (i >= 0) usate.add(i);
  }
  return m;
}

/**
 * Prezzo scritto nel file. Con la virgola è all'italiana («1.234,56»); senza virgola il punto è il
 * separatore dei decimali (Excel dà sempre «2.29»). Toglie «€» e spazi. Negativo o illeggibile: null.
 */
export function interpretaPrezzo(testo: string | undefined): Big | null {
  let t = (testo ?? '').replace(/[€\s]/g, '').replace(/^EUR/i, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return new Big(t);
}

export function applicaMappaturaListino(righe: string[][], m: MappaturaListino) {
  const validi: RigaListino[] = [];
  const errori: { riga: number; messaggio: string }[] = [];
  const visti = new Map<string, number>();
  righe.forEach((r, i) => {
    const n = i + 2; // riga del file (1 = intestazioni)
    const codice = m.codice != null ? normalizzaCodice(r[m.codice] ?? '') : '';
    const testoPrezzo = m.prezzo != null ? (r[m.prezzo] ?? '').trim() : '';
    if (!codice && !testoPrezzo) return; // riga vuota o di titolo
    if (!codice) return void errori.push({ riga: n, messaggio: 'codice mancante' });
    const prezzo = interpretaPrezzo(testoPrezzo);
    if (!prezzo) return void errori.push({ riga: n, messaggio: `${codice}: prezzo non valido «${testoPrezzo}»` });
    if (visti.has(codice)) return void errori.push({ riga: n, messaggio: `${codice}: compare già alla riga ${visti.get(codice)}` });
    visti.set(codice, n);
    const descrizione = m.descrizione != null ? (r[m.descrizione] ?? '').trim() || null : null;
    const unita = m.unita != null ? (r[m.unita] ?? '').trim().toUpperCase() || null : null;
    validi.push({ codice, descrizione, unita, prezzo: perDatabase(prezzo, 4) });
  });
  return { validi, errori };
}

export interface PrezzoAttuale {
  prezzo: string;
  unita: string | null;
  descrizione: string | null;
}

export interface Cambiato extends RigaListino {
  prima: string;
  variazione: Big; // %
}

/**
 * Confronto del file con i prezzi attuali del listino: nuovi codici, prezzi (o unità) cambiati, uguali.
 * Solo nuovi e cambiati diventano versioni nuove; gli uguali non si toccano.
 */
export function confrontaConAttuali(validi: RigaListino[], attuali: Map<string, PrezzoAttuale>) {
  const nuovi: RigaListino[] = [];
  const cambiati: Cambiato[] = [];
  const uguali: RigaListino[] = [];
  for (const r of validi) {
    const a = attuali.get(r.codice);
    if (!a) {
      nuovi.push(r);
      continue;
    }
    const prima = new Big(a.prezzo);
    const ora = new Big(r.prezzo);
    const unitaCambiata = r.unita !== null && normalizzaUnita(r.unita) !== normalizzaUnita(a.unita);
    if (prima.eq(ora) && !unitaCambiata) {
      uguali.push(r);
      continue;
    }
    const variazione = prima.eq(0) ? new Big(0) : ora.minus(prima).div(prima).times(100).round(2, Big.roundHalfUp);
    cambiati.push({ ...r, prima: a.prezzo, variazione });
  }
  return { nuovi, cambiati, uguali };
}
