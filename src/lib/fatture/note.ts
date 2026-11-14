import { Big } from '../decimale';
import { ripartisciAlCentesimo } from './carico';
import { normalizzaNumeroDdt } from './ddt';

// Fase 3e — note di credito (decisioni del 20/10/2026). Funzioni pure: tipo proposto (prezzo o merce resa),
// fatture citate, ripartizione dell'abbuono sui lotti delle fatture collegate al centesimo.

export type TipoNota = 'prezzo' | 'merce_resa';

const PAROLE_RESO = /\b(RES[OAIE]|RESTITU\w*|RIENTR\w*|RITIR\w*)\b/i;

/** Merce resa se causale o righe parlano di reso/restituzione; altrimenti nota di prezzo (sconto, abbuono, differenza). */
export function propostaTipoNota(causale: string | null, righe: { descrizione: string }[]): TipoNota {
  const testi = [causale ?? '', ...righe.map((r) => r.descrizione)];
  return testi.some((t) => PAROLE_RESO.test(t)) ? 'merce_resa' : 'prezzo';
}

const numeroNormale = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+(?=.)/, '');

/** Fatture dello stesso fornitore citate dalla nota (stesso numero; con più fatture dello stesso numero, anche la data). */
export function fattureCitate<T extends { id: string; numero: string; data: string }>(
  citate: { numero: string; data: string | null }[],
  fatture: T[],
): T[] {
  const out = new Map<string, T>();
  for (const c of citate) {
    const stesse = fatture.filter((f) => numeroNormale(f.numero) === numeroNormale(c.numero));
    const conData = stesse.filter((f) => f.data === c.data);
    for (const f of conData.length ? conData : stesse.length === 1 ? stesse : []) out.set(f.id, f);
  }
  return [...out.values()];
}

export type TipoRigaNota = 'abbuono' | 'costo_a_parte';

export interface RigaNota {
  id: string;
  numero_linea: number;
  codice: string | null;
  descrizione: string;
  /** importo della riga (positivo: la nota accredita) */
  importo: Big;
  tipo: TipoRigaNota;
}

/** Lotto (riga di carico) di una fattura collegata, con il valore al netto degli abbuoni già fatti. */
export interface LottoNota {
  id: string;
  fatturaId: string;
  articoloId: string;
  valore: Big;
}

export interface QuotaAbbuono {
  rigaDocumentoId: string;
  fatturaId: string;
  rigaNotaId: string;
  importo: string;
}

export interface PianoNota {
  quote: QuotaAbbuono[];
  /** per riga della nota: su quale merce va l'abbuono */
  destinazione: Map<string, 'articolo' | 'tutta'>;
  abbuoni: Big;
  costoAParte: Big;
  /** imponibile della nota − (abbuoni + costo a parte): zero se torna al centesimo */
  differenza: Big;
  errori: string[];
}

/**
 * Ripartisce le righe di abbuono sui lotti delle fatture collegate: una riga con il codice di un articolo di quelle
 * fatture va sui lotti di quell'articolo, una riga generica (o con un codice che non c'è) su tutta la loro merce;
 * sempre in proporzione al valore dei lotti, al centesimo. Un lotto non può scendere sotto zero.
 */
export function pianoNota(
  righe: RigaNota[],
  lotti: LottoNota[],
  /** articoli delle fatture collegate per codice del fornitore */
  articoliPerCodice: Map<string, Set<string>>,
  imponibile: string,
): PianoNota {
  const errori: string[] = [];
  const quote: QuotaAbbuono[] = [];
  const destinazione: PianoNota['destinazione'] = new Map();
  const residuo = new Map(lotti.map((l) => [l.id, l.valore]));
  let abbuoni = new Big(0);
  let costoAParte = new Big(0);
  for (const r of righe) {
    if (r.tipo === 'costo_a_parte') {
      costoAParte = costoAParte.plus(r.importo);
      continue;
    }
    abbuoni = abbuoni.plus(r.importo);
    const articoli = r.codice ? articoliPerCodice.get(r.codice.trim().toUpperCase()) : undefined;
    const suoi = articoli ? lotti.filter((l) => articoli.has(l.articoloId)) : [];
    const bersaglio = suoi.length ? suoi : lotti;
    destinazione.set(r.id, suoi.length ? 'articolo' : 'tutta');
    const base = bersaglio.reduce((s, l) => s.plus(l.valore), new Big(0));
    if (base.lte(0)) {
      errori.push(`Riga ${r.numero_linea} (${r.descrizione}): nessuna merce con valore nelle fatture collegate su cui fare l'abbuono.`);
      continue;
    }
    const parti = ripartisciAlCentesimo(bersaglio.map((l) => r.importo.times(l.valore).div(base)));
    bersaglio.forEach((l, i) => {
      if (parti[i].lte(0)) return;
      residuo.set(l.id, residuo.get(l.id)!.minus(parti[i]));
      quote.push({ rigaDocumentoId: l.id, fatturaId: l.fatturaId, rigaNotaId: r.id, importo: parti[i].toFixed(2) });
    });
  }
  if ([...residuo.values()].some((v) => v.lt(0))) {
    errori.push('L\'abbuono supera il valore della merce delle fatture collegate: controlla le fatture scelte.');
  }
  return { quote, destinazione, abbuoni, costoAParte, differenza: new Big(imponibile).abs().minus(abbuoni).minus(costoAParte), errori };
}

// ---------------------------------------------------------------------
// Fase 3f — nota di credito per merce resa abbinata al DDT di reso (decisioni del 27/10/2026)
// ---------------------------------------------------------------------

export interface ResoAperto {
  id: string;
  numero: number | null;
  anno: number | null;
  data: string;
}

/** Numeri con cui la nota può citare un reso: «2026/0012», «12», «0012». */
function numeriReso(r: ResoAperto): string[] {
  if (!r.numero) return [];
  const quattro = String(r.numero).padStart(4, '0');
  return [`${r.anno}/${quattro}`, String(r.numero), quattro].map(normalizzaNumeroDdt);
}

/** Numeri citati dalla nota: i DDT indicati nel file e quelli scritti nella causale dopo «DDT», «reso» o «bolla». */
export function numeriCitatiDallaNota(ddt: { numero: string; data: string | null }[], causale: string | null): { numero: string; data: string | null }[] {
  const out = ddt.map((d) => ({ numero: normalizzaNumeroDdt(d.numero), data: d.data }));
  for (const m of (causale ?? '').matchAll(/(?:DDT|RESO|BOLLA)[^0-9]{0,15}(\d{4}\/\d{1,6}|\d{1,6})/gi)) {
    out.push({ numero: normalizzaNumeroDdt(m[1]), data: null });
  }
  return out.filter((c) => c.numero);
}

/** Resi aperti dello stesso fornitore citati dalla nota (stesso numero; con più resi dello stesso numero, anche la data). */
export function resiCitati<T extends ResoAperto>(citati: { numero: string; data: string | null }[], aperti: T[]): T[] {
  const out = new Map<string, T>();
  for (const c of citati) {
    const stessi = aperti.filter((r) => numeriReso(r).includes(c.numero));
    const conData = stessi.filter((r) => r.data === c.data);
    for (const r of conData.length ? conData : stessi.length === 1 ? stessi : []) out.set(r.id, r);
  }
  return [...out.values()];
}

export interface RigaReso {
  id: string;
  /** valore attuale della riga: quello scritto nel reso, altrimenti il costo della merce uscita */
  valore: Big;
}

/**
 * Valore riconosciuto dalla nota sulle righe del reso: l'imponibile della nota diviso in proporzione al valore delle
 * righe, al centesimo (righe senza valore: in parti uguali). Differenza = nota − valore attuale del reso.
 */
export function pianoReso(righe: RigaReso[], imponibile: string): { quote: { id: string; valore: string }[]; totaleReso: Big; nota: Big; differenza: Big } {
  const nota = new Big(imponibile).abs();
  const totaleReso = righe.reduce((s, r) => s.plus(r.valore), new Big(0));
  if (righe.length === 0) return { quote: [], totaleReso, nota, differenza: nota };
  const esatti = totaleReso.gt(0)
    ? righe.map((r) => nota.times(r.valore).div(totaleReso))
    : righe.map(() => nota.div(righe.length));
  const parti = ripartisciAlCentesimo(esatti);
  return { quote: righe.map((r, i) => ({ id: r.id, valore: parti[i].toFixed(2) })), totaleReso, nota, differenza: nota.minus(totaleReso) };
}
