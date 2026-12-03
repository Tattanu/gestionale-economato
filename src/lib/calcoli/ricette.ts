import { leggiAllergeni, verificato, type ProdottoAllergeni } from './allergeni';

// Fase 5b — allergeni di un piatto (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-bis).
// Per ogni ingrediente si usano le marche PRESENTI nel magazzino della struttura del ricettario; se nessuna è in casa,
// quella (o quelle) dell'ULTIMO CARICO; se nessuna è mai stata caricata, TUTTE le marche collegate (scelta prudente).
// Si uniscono gli allergeni delle marche usate, dei semilavorati e quelli aggiunti a mano (che non tolgono mai nulla).
// Il piatto è «da verificare» se una marca usata è da verificare, se un ingrediente non ha prodotti collegati o se
// il piatto non ha ancora ingredienti.

export interface Marca extends ProdottoAllergeni {
  id: string;
  descrizione: string;
  /** presente nel magazzino della struttura */
  in_casa: boolean;
  /** data e ora dell'ultimo carico nella struttura (null = mai caricato) */
  ultimo_carico_il: string | null;
}

export type CriterioMarca = 'in_casa' | 'ultimo_carico' | 'tutte';

export interface AllergeniIngrediente {
  allergeni: string[];
  /** marche usate per il calcolo */
  marche: Marca[];
  criterio: CriterioMarca | null;
  /** marche usate senza scheda verificata */
  daVerificare: Marca[];
  senzaProdotti: boolean;
}

/** Quali marche di un ingrediente contano nella struttura. */
export function marcheUsate(marche: Marca[]): { marche: Marca[]; criterio: CriterioMarca | null } {
  if (!marche.length) return { marche: [], criterio: null };
  const inCasa = marche.filter((m) => m.in_casa);
  if (inCasa.length) return { marche: inCasa, criterio: 'in_casa' };
  const date = marche.map((m) => m.ultimo_carico_il).filter((d): d is string => !!d).sort();
  if (date.length) {
    const ultima = date[date.length - 1];
    return { marche: marche.filter((m) => m.ultimo_carico_il === ultima), criterio: 'ultimo_carico' };
  }
  return { marche, criterio: 'tutte' };
}

export function allergeniIngrediente(marche: Marca[]): AllergeniIngrediente {
  const { marche: usate, criterio } = marcheUsate(marche);
  const tutti = new Set<string>();
  for (const m of usate) if (verificato(m)) for (const c of leggiAllergeni(m.allergeni)) tutti.add(c);
  return {
    allergeni: leggiAllergeni([...tutti].join(',')),
    marche: usate,
    criterio,
    daVerificare: usate.filter((m) => !verificato(m)),
    senzaProdotti: !marche.length,
  };
}

export interface RigaPiatto {
  ingrediente_id: string | null;
  semilavorato_id: string | null;
}

export interface DatiPiatti {
  /** righe attive di ogni ricetta */
  righe: Map<string, RigaPiatto[]>;
  /** allergeni aggiunti a mano di ogni ricetta (testo con i codici) */
  aggiunti: Map<string, string | null>;
  /** nomi delle ricette e degli ingredienti, per spiegare i motivi */
  nomi: Map<string, string>;
  /** marche collegate a ogni ingrediente, con la loro situazione nella struttura */
  marche: Map<string, Marca[]>;
}

export interface AllergeniPiatto {
  /** tutti gli allergeni del piatto, nell'ordine dell'Allegato II */
  allergeni: string[];
  /** quelli che vengono dagli ingredienti e dai semilavorati */
  calcolati: string[];
  /** quelli aggiunti a mano su questo piatto */
  aggiunti: string[];
  daVerificare: boolean;
  /** perché è da verificare, in parole */
  motivi: string[];
}

/** Allergeni di una ricetta, semilavorati compresi (un giro chiuso viene ignorato e segnalato). */
export function allergeniPiatto(ricettaId: string, dati: DatiPiatti, inCorso: Set<string> = new Set()): AllergeniPiatto {
  const calcolati = new Set<string>();
  const motivi: string[] = [];
  const nome = (id: string) => dati.nomi.get(id) ?? '?';
  const righe = dati.righe.get(ricettaId) ?? [];
  if (!righe.length) motivi.push('nessun ingrediente');
  inCorso.add(ricettaId);
  for (const r of righe) {
    if (r.ingrediente_id) {
      const i = allergeniIngrediente(dati.marche.get(r.ingrediente_id) ?? []);
      i.allergeni.forEach((c) => calcolati.add(c));
      if (i.senzaProdotti) motivi.push(`${nome(r.ingrediente_id)}: nessun prodotto collegato`);
      for (const m of i.daVerificare) motivi.push(`${nome(r.ingrediente_id)}: ${m.descrizione} da verificare`);
    } else if (r.semilavorato_id) {
      if (inCorso.has(r.semilavorato_id)) {
        motivi.push(`${nome(r.semilavorato_id)}: giro chiuso tra semilavorati`);
        continue;
      }
      const s = allergeniPiatto(r.semilavorato_id, dati, inCorso);
      s.allergeni.forEach((c) => calcolati.add(c));
      for (const m of s.motivi) motivi.push(`${nome(r.semilavorato_id)} → ${m}`);
    }
  }
  inCorso.delete(ricettaId);
  const aggiunti = leggiAllergeni(dati.aggiunti.get(ricettaId));
  const calc = leggiAllergeni([...calcolati].join(','));
  return {
    allergeni: leggiAllergeni([...calc, ...aggiunti].join(',')),
    calcolati: calc,
    aggiunti: aggiunti.filter((c) => !calc.includes(c)),
    daVerificare: motivi.length > 0,
    motivi: [...new Set(motivi)],
  };
}

/** Il semilavorato scelto porterebbe a un giro chiuso (la ricetta è già dentro di lui)? */
export function creaGiro(ricettaId: string, semilavoratoId: string, righe: Map<string, RigaPiatto[]>): boolean {
  const visti = new Set<string>();
  const giu = [semilavoratoId];
  while (giu.length) {
    const id = giu.pop()!;
    if (id === ricettaId) return true;
    if (visti.has(id)) continue;
    visti.add(id);
    for (const r of righe.get(id) ?? []) if (r.semilavorato_id) giu.push(r.semilavorato_id);
  }
  return false;
}

/** Nomi nelle altre lingue: testo JSON {"en": "..."} ↔ oggetto. */
export function leggiNomi(testo: string | null | undefined): Record<string, string> {
  try {
    const o = JSON.parse(testo ?? '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[a-z]{2,3}$/.test(k) && typeof v === 'string' && v.trim()).map(([k, v]) => [k, (v as string).trim()]));
  } catch {
    return {};
  }
}

export function scriviNomi(nomi: Record<string, string>): string | null {
  const puliti = leggiNomi(JSON.stringify(nomi));
  return Object.keys(puliti).length ? JSON.stringify(puliti) : null;
}
