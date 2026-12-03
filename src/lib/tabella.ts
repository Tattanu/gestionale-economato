import { Big, daDatabase, leggiInput } from './decimale';
import { data as fData, dataOra as fDataOra, euro, numero, quantita } from './formato';

// Logica delle tabelle a video: formato delle celle, filtri per colonna, ordinamento.
// Separata dal componente per poterla provare con i test unitari.

export type TipoColonna = 'testo' | 'numero' | 'euro' | 'quantita' | 'percentuale' | 'data' | 'dataOra';
/** Valore grezzo di una cella: per i numeri Big, number o testo dal database (punto decimale). */
export type Valore = string | number | Big | null | undefined;

export interface Colonna<T> {
  chiave: string;
  titolo: string;
  tipo?: TipoColonna;
  /** Valore per ordinare, filtrare ed esportare. */
  valore: (r: T) => Valore;
  /** Testo della cella (se diverso dal formato standard del tipo). */
  testo?: (r: T) => string;
  /** Contenuto a video (se diverso dal testo). */
  mostra?: (r: T) => React.ReactNode;
  /** Decimali per i tipi numero e percentuale (default 0 e 1). */
  decimali?: number;
  /** Filtro: automatico se omesso (elenco per i testi con pochi valori, intervallo per numeri e date). */
  filtro?: 'testo' | 'elenco' | 'intervallo' | false;
  /** Colonna solo a video (pulsanti): niente ordinamento, filtro, esportazione. */
  soloVideo?: boolean;
  /** Non andare a capo nella cella. */
  nowrap?: boolean;
  /** Spiegazione della colonna (suggerimento approfondito sul titolo). */
  aiuto?: string;
  /** A parità di valore, ordina con questo (es. ora di creazione per la data del documento: l'ultimo creato sopra). */
  spareggio?: (r: T) => Valore;
  /** Nascosta finché l'utente non la mostra con «Colonne». */
  nascosta?: boolean;
  /** Sul telefono la scheda la mostra anche vuota (es. il campo dove scrivere la quantità contata). */
  sempre?: boolean;
}

export type Filtro =
  | { tipo: 'testo'; testo: string }
  | { tipo: 'elenco'; valori: string[] }
  | { tipo: 'intervallo'; da: string; a: string };

export interface Ordine {
  chiave: string;
  verso: 'asc' | 'desc';
}

export const NUMERICI: TipoColonna[] = ['numero', 'euro', 'quantita', 'percentuale'];
const MAX_ELENCO = 20;

export function comeBig(v: Valore): Big | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Big) return v;
  if (typeof v === 'number') return Number.isFinite(v) ? new Big(v) : null;
  return daDatabase(v);
}

/** Testo della cella come appare a video e nel PDF (formato italiano). */
export function testoCella<T>(c: Colonna<T>, r: T): string {
  if (c.testo) return c.testo(r);
  const v = c.valore(r);
  const tipo = c.tipo ?? 'testo';
  if (NUMERICI.includes(tipo)) {
    const b = comeBig(v);
    if (b === null) return '';
    if (tipo === 'euro') return euro(b);
    if (tipo === 'quantita') return quantita(b);
    if (tipo === 'percentuale') return `${numero(b, c.decimali ?? 1)} %`;
    return numero(b, c.decimali ?? 0);
  }
  if (v === null || v === undefined) return '';
  if (tipo === 'data') return fData(String(v));
  if (tipo === 'dataOra') return fDataOra(String(v));
  return String(v);
}

export function tipoFiltro<T>(c: Colonna<T>, righe: T[]): 'testo' | 'elenco' | 'intervallo' | false {
  if (c.soloVideo) return false;
  if (c.filtro !== undefined) return c.filtro;
  const tipo = c.tipo ?? 'testo';
  if (tipo !== 'testo') return 'intervallo';
  return valoriDistinti(c, righe).length <= MAX_ELENCO ? 'elenco' : 'testo';
}

export function valoriDistinti<T>(c: Colonna<T>, righe: T[]): string[] {
  const s = new Set<string>();
  for (const r of righe) s.add(testoCella(c, r));
  return [...s].sort((a, b) => a.localeCompare(b, 'it'));
}

export function filtroAttivo(f: Filtro | undefined): boolean {
  if (!f) return false;
  if (f.tipo === 'testo') return f.testo.trim() !== '';
  if (f.tipo === 'elenco') return f.valori.length > 0;
  return f.da.trim() !== '' || f.a.trim() !== '';
}

const normalizza = (s: string) => s.toLocaleLowerCase('it').normalize('NFD').replace(/[̀-ͯ]/g, '');

function passa<T>(c: Colonna<T>, f: Filtro, r: T): boolean {
  if (f.tipo === 'testo') return normalizza(testoCella(c, r)).includes(normalizza(f.testo.trim()));
  if (f.tipo === 'elenco') return f.valori.includes(testoCella(c, r));
  const tipo = c.tipo ?? 'testo';
  if (tipo === 'data' || tipo === 'dataOra') {
    const v = c.valore(r);
    if (v === null || v === undefined || v === '') return false;
    const giorno = tipo === 'dataOra' ? soloGiorno(String(v)) : String(v).slice(0, 10);
    return (!f.da || giorno >= f.da) && (!f.a || giorno <= f.a);
  }
  const b = comeBig(c.valore(r));
  if (b === null) return false;
  const da = f.da.trim() ? leggiInput(f.da) : null;
  const a = f.a.trim() ? leggiInput(f.a) : null;
  return (!da || b.gte(da)) && (!a || b.lte(a));
}

/** Giorno di calendario a Roma di un istante del database. */
function soloGiorno(istante: string): string {
  const d = fData(istante); // GG/MM/AAAA, già nel fuso di Roma
  return d ? `${d.slice(6, 10)}-${d.slice(3, 5)}-${d.slice(0, 2)}` : '';
}

/** Applica ricerca libera e filtri per colonna. */
export function filtra<T>(righe: T[], colonne: Colonna<T>[], filtri: Record<string, Filtro>, cerca = ''): T[] {
  const attivi = colonne.filter((c) => !c.soloVideo && filtroAttivo(filtri[c.chiave]));
  const parole = normalizza(cerca.trim()).split(/\s+/).filter(Boolean);
  const visibili = colonne.filter((c) => !c.soloVideo);
  return righe.filter((r) => {
    if (!attivi.every((c) => passa(c, filtri[c.chiave], r))) return false;
    if (parole.length === 0) return true;
    const tutto = normalizza(visibili.map((c) => testoCella(c, r)).join(' '));
    return parole.every((p) => tutto.includes(p));
  });
}

function confronta<T>(c: Colonna<T>, a: T, b: T): number {
  const tipo = c.tipo ?? 'testo';
  if (NUMERICI.includes(tipo)) {
    const x = comeBig(c.valore(a));
    const y = comeBig(c.valore(b));
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return x.cmp(y);
  }
  const va = c.valore(a);
  const vb = c.valore(b);
  const x = va === null || va === undefined ? '' : String(va);
  const y = vb === null || vb === undefined ? '' : String(vb);
  if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1;
  // date e istanti ISO si ordinano già come testo
  if (tipo === 'data' || tipo === 'dataOra') return x < y ? -1 : x > y ? 1 : 0;
  return testoCella(c, a).localeCompare(testoCella(c, b), 'it', { numeric: true, sensitivity: 'base' });
}

/** Ordina senza modificare l'originale; le celle vuote vanno sempre in fondo. */
export function ordina<T>(righe: T[], colonne: Colonna<T>[], ordine: Ordine | null): T[] {
  const c = ordine && colonne.find((x) => x.chiave === ordine.chiave);
  if (!c || !ordine) return righe;
  const segno = ordine.verso === 'asc' ? 1 : -1;
  return righe
    .map((r, i) => ({ r, i }))
    .sort((p, q) => {
      const vuotoP = c.valore(p.r) === null || c.valore(p.r) === undefined || c.valore(p.r) === '';
      const vuotoQ = c.valore(q.r) === null || c.valore(q.r) === undefined || c.valore(q.r) === '';
      if (vuotoP !== vuotoQ) return vuotoP ? 1 : -1;
      return segno * (confronta(c, p.r, q.r) || spareggia(c, p.r, q.r)) || p.i - q.i;
    })
    .map((x) => x.r);
}

function spareggia<T>(c: Colonna<T>, a: T, b: T): number {
  if (!c.spareggio) return 0;
  // istanti: sul dispositivo «2026-10-16T09:30:00Z», dal server «2026-10-16 09:30:00Z»: si confrontano uguali
  const x = String(c.spareggio(a) ?? '').replace(' ', 'T');
  const y = String(c.spareggio(b) ?? '').replace(' ', 'T');
  return x < y ? -1 : x > y ? 1 : 0;
}

// ---------------------------------------------------------------------
// Disposizione personale delle colonne (decisione del 16/10/2026): ordine,
// colonne nascoste, larghezze e ordinamento, salvati sull'account dell'utente.
// ---------------------------------------------------------------------

export interface Layout {
  /** colonne nell'ordine scelto, con la visibilità */
  colonne?: { chiave: string; visibile: boolean }[];
  /** larghezze in pixel scelte trascinando il bordo del titolo */
  larghezze?: Record<string, number>;
  /** ordinamento ricordato; null = nessun ordinamento scelto dall'utente */
  ordine?: Ordine | null;
}

export const LARGHEZZA_MIN = 50;
export const LARGHEZZA_MAX = 800;

/** Tutte le colonne nell'ordine dell'utente, con la visibilità; le colonne nuove (non nel layout) vanno in fondo. */
export function disponiColonne<T>(colonne: Colonna<T>[], layout: Layout | null): { colonna: Colonna<T>; visibile: boolean }[] {
  const perChiave = new Map(colonne.map((c) => [c.chiave, c]));
  const fatte = new Set<string>();
  const out: { colonna: Colonna<T>; visibile: boolean }[] = [];
  for (const x of layout?.colonne ?? []) {
    const c = perChiave.get(x.chiave);
    if (!c || fatte.has(x.chiave)) continue;
    fatte.add(x.chiave);
    out.push({ colonna: c, visibile: x.visibile });
  }
  for (const c of colonne) if (!fatte.has(c.chiave)) out.push({ colonna: c, visibile: !c.nascosta });
  // almeno una colonna resta sempre visibile
  if (out.length && !out.some((x) => x.visibile)) out[0] = { ...out[0], visibile: true };
  return out;
}

export function colonneVisibili<T>(colonne: Colonna<T>[], layout: Layout | null): Colonna<T>[] {
  return disponiColonne(colonne, layout).filter((x) => x.visibile).map((x) => x.colonna);
}

/** Sposta una colonna di un posto (verso = -1 a sinistra, +1 a destra) e restituisce il nuovo layout. */
export function spostaColonna<T>(colonne: Colonna<T>[], layout: Layout | null, chiave: string, verso: -1 | 1): Layout {
  const lista = disponiColonne(colonne, layout).map((x) => ({ chiave: x.colonna.chiave, visibile: x.visibile }));
  const i = lista.findIndex((x) => x.chiave === chiave);
  const j = i + verso;
  if (i < 0 || j < 0 || j >= lista.length) return { ...layout, colonne: lista };
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return { ...layout, colonne: lista };
}

/** Mostra o nasconde una colonna; l'ultima visibile non si nasconde. */
export function mostraColonna<T>(colonne: Colonna<T>[], layout: Layout | null, chiave: string, visibile: boolean): Layout {
  const lista = disponiColonne(colonne, layout).map((x) => ({ chiave: x.colonna.chiave, visibile: x.colonna.chiave === chiave ? visibile : x.visibile }));
  if (!lista.some((x) => x.visibile)) return layout ?? {};
  return { ...layout, colonne: lista };
}

export function limitaLarghezza(px: number): number {
  return Math.round(Math.min(LARGHEZZA_MAX, Math.max(LARGHEZZA_MIN, px)));
}

/** Legge il layout salvato (testo JSON); se rovinato si riparte da quello standard. */
export function leggiLayout(json: string | null | undefined): Layout | null {
  if (!json) return null;
  try {
    const v = JSON.parse(json);
    return v && typeof v === 'object' ? (v as Layout) : null;
  } catch {
    return null;
  }
}

/** Descrizione a parole dei filtri e dell'ordinamento, per l'intestazione delle esportazioni. */
export function descriviFiltri<T>(colonne: Colonna<T>[], filtri: Record<string, Filtro>, cerca: string, ordine: Ordine | null): string[] {
  const parti: string[] = [];
  if (cerca.trim()) parti.push(`ricerca «${cerca.trim()}»`);
  for (const c of colonne) {
    const f = filtri[c.chiave];
    if (!filtroAttivo(f)) continue;
    if (f.tipo === 'testo') parti.push(`${c.titolo} contiene «${f.testo.trim()}»`);
    else if (f.tipo === 'elenco') parti.push(`${c.titolo}: ${f.valori.join(', ')}`);
    else {
      const data = c.tipo === 'data' || c.tipo === 'dataOra';
      const da = f.da.trim() ? (data ? fData(f.da) : f.da.trim()) : '';
      const a = f.a.trim() ? (data ? fData(f.a) : f.a.trim()) : '';
      parti.push(`${c.titolo} ${da && a ? `da ${da} a ${a}` : da ? `da ${da}` : `fino a ${a}`}`);
    }
  }
  const righe = parti.length ? [`Filtri: ${parti.join('; ')}`] : [];
  const c = ordine && colonne.find((x) => x.chiave === ordine.chiave);
  if (c) righe.push(`Ordinato per ${c.titolo} (${ordine!.verso === 'asc' ? 'crescente' : 'decrescente'})`);
  return righe;
}
