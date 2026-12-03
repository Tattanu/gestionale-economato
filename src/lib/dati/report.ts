import { Big, daDatabase } from '../decimale';
import type { GiornoReport, Presenze, TipoBudget } from '../calcoli/budget';

// Dati del report letti dal database locale (funziona anche senza rete).
// Lo speso viene dalle valorizzazioni calcolate dal server; le righe non
// ancora valorizzate (create senza rete) sono stimate all'ultimo costo noto
// e marcate come provvisorie.

export const SQL_TIPI = 'SELECT * FROM tipi_budget WHERE attivo = 1 ORDER BY ordine, nome';

export const SQL_STAGIONI = 'SELECT * FROM stagioni WHERE attivo = 1';

export const SQL_IMPORTI = `
  SELECT ib.stagione_id, ib.importo_unitario, tb.codice
  FROM importi_budget ib JOIN tipi_budget tb ON tb.id = ib.tipo_budget_id
  WHERE ib.attivo = 1`;

export const SQL_PRESENZE = `
  SELECT struttura_id, data, colazione, pranzo, cena, ai
  FROM presenze WHERE attivo = 1 AND data BETWEEN ? AND ?`;

/** Numeri dei tipi di presenza nuovi (19/10/2026). */
export const SQL_PRESENZE_ALTRE = `
  SELECT struttura_id, data, tipo_presenza_id, numero
  FROM presenze_altre WHERE attivo = 1 AND data BETWEEN ? AND ?`;

/**
 * Speso valorizzato dal server, escluse righe e documenti annullati (anche se l'annullo non è ancora salito).
 * Reso al fornitore (Fase 3f): non è speso; conta solo la differenza con il valore riconosciuto, sulle perdite.
 */
export const SQL_SPESO = `
  SELECT v.struttura_id, v.data,
         CASE WHEN v.effetto = 'reso' THEN 'perdite' ELSE v.destinazione END AS destinazione,
         CASE WHEN v.effetto = 'reso' THEN v.perdita ELSE v.importo END AS importo,
         v.provvisorio, v.reparto_id, v.articolo_id, a.categoria_id
  FROM valorizzazioni v
  JOIN righe_documento rd ON rd.id = v.id
  JOIN documenti d ON d.id = rd.documento_id
  LEFT JOIN articoli a ON a.id = v.articolo_id
  WHERE v.data BETWEEN ? AND ? AND d.annullato = 0 AND rd.annullata = 0
    AND (v.effetto <> 'reso' OR coalesce(v.perdita, 0) <> 0)`;

/** Righe di uscita non ancora valorizzate dal server: stima all'ultimo costo (il reso dal reparto, Fase 4a, in negativo). */
export const SQL_DA_STIMARE = `
  SELECT d.struttura_id, d.data, rd.destinazione, d.reparto_id, rd.articolo_id, a.categoria_id,
         CASE WHEN d.tipo = 'reso_reparto' THEN -rd.quantita ELSE rd.quantita END AS quantita, rd.unita, a.um_uscita, a.fattore_conversione, g.ultimo_costo
  FROM righe_documento rd
  JOIN documenti d ON d.id = rd.documento_id
  JOIN articoli a ON a.id = rd.articolo_id
  LEFT JOIN valorizzazioni v ON v.id = rd.id
  LEFT JOIN giacenze g ON g.id = d.struttura_id || ':' || rd.articolo_id
  WHERE v.id IS NULL AND d.tipo IN ('spostamento', 'scarico_consumo', 'distruzione', 'reso_reparto')
    AND d.annullato = 0 AND rd.annullata = 0 AND d.data BETWEEN ? AND ?`;

export interface RigaStagione {
  id: string;
  struttura_id: string;
  anno: number;
  apertura: string;
  chiusura: string;
  preapertura_inizio: string | null;
  preapertura_fine: string | null;
  forfait_importo: string | null;
  /** Fase 3f: 'budget' o 'costo_pasto' (perdite divise in parti uguali tra i pasti) */
  regola_perdite?: string | null;
}
export interface RigaImporto {
  stagione_id: string;
  importo_unitario: string;
  codice: string;
}
export interface RigaPresenze extends Presenze {
  struttura_id: string;
  data: string;
}
export interface RigaPresenzeAltre {
  struttura_id: string;
  data: string;
  tipo_presenza_id: string;
  numero: number;
}
export interface RigaSpeso {
  struttura_id: string;
  data: string;
  destinazione: string | null;
  importo: string;
  provvisorio: number;
  reparto_id: string | null;
  articolo_id: string;
  categoria_id: string | null;
}
export interface RigaDaStimare {
  struttura_id: string;
  data: string;
  destinazione: string | null;
  reparto_id: string | null;
  articolo_id: string;
  categoria_id: string | null;
  quantita: string;
  unita: string;
  um_uscita: string;
  fattore_conversione: string;
  ultimo_costo: string | null;
}

/** Unisce valorizzazioni e stime in un'unica lista di movimenti di speso. */
export function movimentiSpeso(valorizzati: RigaSpeso[], daStimare: RigaDaStimare[]): RigaSpeso[] {
  const stimati = daStimare.map((r) => {
    const q = daDatabase(r.quantita) ?? new Big(0);
    const qUscita = r.unita === r.um_uscita ? q : q.times(daDatabase(r.fattore_conversione) ?? 1);
    const costo = daDatabase(r.ultimo_costo) ?? new Big(0);
    return {
      struttura_id: r.struttura_id,
      data: r.data,
      destinazione: r.destinazione || null,
      importo: qUscita.times(costo).round(2, Big.roundHalfUp).toString(),
      provvisorio: 1,
      reparto_id: r.reparto_id,
      articolo_id: r.articolo_id,
      categoria_id: r.categoria_id,
    };
  });
  return [...valorizzati, ...stimati];
}

/** Elenco dei giorni da `dal` ad `al` compresi (AAAA-MM-GG). */
export function giorni(dal: string, al: string): string[] {
  const out: string[] = [];
  const d = new Date(`${dal}T12:00:00Z`);
  const fine = new Date(`${al}T12:00:00Z`);
  while (d <= fine && out.length < 400) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function aggiungiGiorni(data: string, n: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lunedì della settimana che contiene la data. */
export function lunedi(data: string): string {
  const d = new Date(`${data}T12:00:00Z`);
  const g = (d.getUTCDay() + 6) % 7; // 0 = lunedì
  return aggiungiGiorni(data, -g);
}

/**
 * Fase 4d: stagione con il forfait di pre-apertura per una data: quella dell'anno della data, della struttura, con
 * forfait e date di pre-apertura (la pre-apertura viene prima dell'apertura, quindi non è «stagione del giorno»).
 */
export function stagioneConForfait(stagioni: RigaStagione[], struttura: string, data: string) {
  const anno = Number(data.slice(0, 4));
  return stagioni.find((s) => s.struttura_id === struttura && s.anno === anno && s.forfait_importo && s.preapertura_inizio && s.preapertura_fine) ?? null;
}

export function stagioneDelGiorno(stagioni: RigaStagione[], struttura: string, data: string) {
  return stagioni.find((s) => s.struttura_id === struttura && s.apertura <= data && s.chiusura >= data) ?? null;
}

/**
 * Perdite del giorno nel costo pasto (regola «costo_pasto» della stagione, 27/10/2026): in parti uguali tra colazione,
 * pranzo e cena, al centesimo; l'ultimo pasto prende il resto. Le perdite restano visibili a parte.
 */
export function perditeTraIPasti(perdite: Big): Record<'colazione' | 'pranzo' | 'cena', Big> {
  const terzo = perdite.div(3).round(2, Big.roundDown);
  return { colazione: terzo, pranzo: terzo, cena: perdite.minus(terzo.times(2)) };
}

/**
 * Costruisce i giorni del report per una struttura: presenze, importi della
 * stagione valida quel giorno, speso per destinazione.
 */
export function giorniReport(
  struttura: string,
  date: string[],
  presenze: RigaPresenze[],
  stagioni: RigaStagione[],
  importi: RigaImporto[],
  speso: RigaSpeso[],
  presenzeAltre: RigaPresenzeAltre[] = [],
): (GiornoReport & { data: string; struttura: string; inStagione: boolean; perditeNelPasto: Big })[] {
  const presPer = new Map(presenze.filter((p) => p.struttura_id === struttura).map((p) => [p.data, p]));
  const altrePer = new Map<string, Record<string, number>>();
  for (const a of presenzeAltre) {
    if (a.struttura_id !== struttura) continue;
    altrePer.set(a.data, { ...altrePer.get(a.data), [a.tipo_presenza_id]: Number(a.numero) || 0 });
  }
  const spesoPer = new Map<string, Record<string, Big>>();
  for (const s of speso) {
    if (s.struttura_id !== struttura) continue;
    const giorno = spesoPer.get(s.data) ?? {};
    const k = s.destinazione ?? 'non_attribuito';
    giorno[k] = (giorno[k] ?? new Big(0)).plus(daDatabase(s.importo) ?? 0);
    spesoPer.set(s.data, giorno);
  }
  return date.map((data) => {
    const st = stagioneDelGiorno(stagioni, struttura, data);
    const imp: Record<string, string> = {};
    if (st) for (const i of importi) if (i.stagione_id === st.id) imp[i.codice] = i.importo_unitario;
    // perdite dentro il costo pasto: nessun budget a parte, anche se un importo fosse stato scritto
    if (st?.regola_perdite === 'costo_pasto') delete imp.perdite;
    const p = presPer.get(data);
    const spesoGiorno = { ...(spesoPer.get(data) ?? {}) };
    // regola della stagione: le perdite entrano nello speso dei tre pasti (e restano visibili sul loro rigo)
    let perditeNelPasto = new Big(0);
    if (st?.regola_perdite === 'costo_pasto' && spesoGiorno.perdite && !spesoGiorno.perdite.eq(0)) {
      perditeNelPasto = spesoGiorno.perdite;
      for (const [pasto, quota] of Object.entries(perditeTraIPasti(perditeNelPasto))) {
        spesoGiorno[pasto] = (spesoGiorno[pasto] ?? new Big(0)).plus(quota);
      }
    }
    return {
      data,
      struttura,
      inStagione: Boolean(st),
      presenze: { colazione: p?.colazione ?? 0, pranzo: p?.pranzo ?? 0, cena: p?.cena ?? 0, ai: p?.ai ?? 0, altre: altrePer.get(data) ?? {} },
      importi: imp,
      speso: spesoGiorno,
      perditeNelPasto,
    };
  });
}

/** Somma per chiave (reparto, categoria, articolo) dello speso a budget. */
export function sommaPer(speso: RigaSpeso[], chiave: (s: RigaSpeso) => string | null): Map<string, Big> {
  const m = new Map<string, Big>();
  for (const s of speso) {
    if (s.destinazione === 'vendita_diretta_bar') continue;
    const k = chiave(s) ?? '—';
    m.set(k, (m.get(k) ?? new Big(0)).plus(daDatabase(s.importo) ?? 0));
  }
  return m;
}

export type { TipoBudget };

/**
 * Periodo con cui si aprono Report e Magazzino (decisione 14/10/2026): la stagione intera,
 * dall'apertura a oggi; a stagione chiusa fino alla chiusura; senza stagione dal 1° gennaio a oggi.
 * Con più strutture (vista di gruppo) vale l'apertura più vicina all'inizio dell'anno.
 */
export function periodoPredefinito(stagioni: RigaStagione[], strutture: string[], oggi: string): { dal: string; al: string } {
  const anno = Number(oggi.slice(0, 4));
  const candidate = strutture
    .map((id) => {
      const mie = stagioni.filter((s) => s.struttura_id === id && s.apertura <= oggi).sort((a, b) => (a.apertura < b.apertura ? 1 : -1));
      return mie.find((s) => s.anno === anno) ?? null;
    })
    .filter((s): s is RigaStagione => s !== null);
  if (candidate.length === 0) return { dal: `${anno}-01-01`, al: oggi };
  const dal = candidate.map((s) => s.apertura).sort()[0];
  const chiusura = candidate.map((s) => s.chiusura).sort().reverse()[0];
  return { dal, al: chiusura < oggi ? chiusura : oggi };
}
