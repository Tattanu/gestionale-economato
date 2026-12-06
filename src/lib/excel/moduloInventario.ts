import { Big, leggiInput } from '../decimale';
import { dataOra as fDataOra } from '../formato';

// Rettifica inventariale da Excel (scelte dell'utente del 06/12/2026): si scarica un modulo con l'elenco degli articoli
// e la giacenza teorica, si compila solo la colonna gialla «Quantità contata» (vuota = non contato, 0 = finito) e lo si
// ricarica: le quantità vanno in un inventario, dove si vedono e si sistemano le differenze. Le funzioni che leggono
// le righe sono pure (provate in tests/unit); ExcelJS si carica solo quando serve.

export const COLONNA_CONTATA = 'Quantità contata';
export const COLONNA_ID = 'ID articolo (non toccare)';
const FOGLIO = 'Inventario';
const FOGLIO_DATI = 'Dati del modulo';

export type TipoModulo = 'magazzino' | 'reparto';

export interface DatiModulo {
  tipo: TipoModulo;
  struttura: { id: string; nome: string };
  /** Per il reparto: id e nome. */
  reparto?: { id: string; nome: string } | null;
  /** Inventario già aperto a cui il modulo si riferisce (null = se ne apre uno nuovo al caricamento). */
  documentoId?: string | null;
  /** Istante a cui si riferisce la teorica (ISO). */
  ora: string;
  titolo: string;
}

export interface RigaModulo {
  articoloId: string;
  codice: string;
  descrizione: string;
  categoria: string | null;
  um: string;
  /** Colonne informative (es. Teorica, Arrivati): numeri o testi, nell'ordine di `colonneInfo`. */
  info: (Big | string | null)[];
  /** Quantità già contata (inventario aperto): il modulo la propone. */
  contata?: Big | null;
}

export interface Letto {
  meta: Partial<Pick<DatiModulo, 'tipo' | 'documentoId' | 'ora'>> & { strutturaId?: string; repartoId?: string | null };
  righe: RigaLetta[];
  /** Problemi che impediscono di usare il file (colonne mancanti). */
  errore: string | null;
}

export interface RigaLetta {
  /** Numero della riga nel foglio, per i messaggi. */
  riga: number;
  articoloId: string | null;
  codice: string;
  descrizione: string;
  /** null = cella vuota (non contato). */
  quantita: Big | null;
  errore: string | null;
}

const pulisci = (v: unknown): unknown => {
  if (v && typeof v === 'object') {
    const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] };
    if ('result' in o) return o.result; // formula: vale il risultato
    if (Array.isArray(o.richText)) return o.richText.map((t) => t.text).join('');
    if (typeof o.text === 'string') return o.text;
  }
  return v;
};
const testo = (v: unknown) => {
  const x = pulisci(v);
  return x === null || x === undefined ? '' : String(x).trim();
};
const norma = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Quantità scritta in una cella: numero di Excel o testo in formato italiano. Zero o più, al massimo 3 decimali. */
export function leggiQuantita(v: unknown): { q: Big | null; errore: string | null } {
  const x = pulisci(v);
  if (x === null || x === undefined || (typeof x === 'string' && x.trim() === '')) return { q: null, errore: null };
  let q: Big | null;
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) return { q: null, errore: 'non è un numero' };
    // i numeri di Excel arrivano come double: 2,3 può essere 2,2999999999999998
    const tondo = Math.round(x * 1000) / 1000;
    if (Math.abs(x - tondo) > 1e-9) return { q: null, errore: 'al massimo 3 decimali' };
    q = new Big(tondo.toFixed(3));
  } else {
    q = leggiInput(String(x));
    if (!q) return { q: null, errore: `«${String(x).trim()}» non è una quantità` };
    if (q.c.length - q.e - 1 > 3) return { q: null, errore: 'al massimo 3 decimali' };
  }
  if (q.lt(0)) return { q: null, errore: 'non può essere negativa' };
  return { q: new Big(q.toFixed()), errore: null };
}

/**
 * Legge le righe del foglio: cerca l'intestazione con «Quantità contata», poi una riga per articolo. L'articolo si
 * riconosce dall'ID (colonna nascosta) o, se manca, dal codice.
 */
export function interpretaRighe(celle: unknown[][]): Pick<Letto, 'righe' | 'errore'> {
  const iTesta = celle.findIndex((r) => r.some((c) => norma(testo(c)) === norma(COLONNA_CONTATA)));
  if (iTesta < 0) return { righe: [], errore: `Nel file manca la colonna «${COLONNA_CONTATA}»: usa il modulo scaricato dal programma.` };
  const testa = celle[iTesta].map((c) => norma(testo(c)));
  const col = (nome: string) => testa.indexOf(norma(nome));
  const cQ = col(COLONNA_CONTATA);
  const cId = col(COLONNA_ID);
  const cCod = col('Codice');
  const cDesc = col('Descrizione');
  if (cId < 0 && cCod < 0) return { righe: [], errore: 'Nel file mancano sia la colonna dell\'ID sia quella del codice: usa il modulo scaricato dal programma.' };
  const righe: RigaLetta[] = [];
  for (let i = iTesta + 1; i < celle.length; i++) {
    const r = celle[i] ?? [];
    const id = cId >= 0 ? testo(r[cId]) : '';
    const codice = cCod >= 0 ? testo(r[cCod]) : '';
    if (!id && !codice) continue; // riga vuota o di totale
    const { q, errore } = leggiQuantita(r[cQ]);
    righe.push({ riga: i + 1, articoloId: id || null, codice, descrizione: cDesc >= 0 ? testo(r[cDesc]) : '', quantita: q, errore });
  }
  return { righe, errore: null };
}

/** Riassunto prima della conferma: righe contate, da ignorare, con errori, doppie. */
export function riassumiLettura(righe: RigaLetta[]) {
  const contate = righe.filter((r) => r.quantita !== null && !r.errore);
  const errori = righe.filter((r) => r.errore);
  const chiavi = new Map<string, number>();
  for (const r of contate) {
    const k = r.articoloId ?? `codice:${r.codice}`;
    chiavi.set(k, (chiavi.get(k) ?? 0) + 1);
  }
  const doppie = [...chiavi.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  return { contate, errori, vuote: righe.length - contate.length - errori.length, doppie };
}

/** Crea il file Excel del modulo (si scarica sul dispositivo, anche senza rete). */
export async function creaModulo(dati: DatiModulo, colonneInfo: string[], righe: RigaModulo[], utente: string): Promise<Blob> {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Gestionale economato';
  const f = libro.addWorksheet(FOGLIO, { views: [{ state: 'frozen', ySplit: 6 }] });
  const nCol = 4 + colonneInfo.length + 2;
  f.getCell('A1').value = dati.titolo;
  f.getCell('A1').font = { bold: true, size: 14 };
  f.getCell('A2').value = `Struttura: ${dati.struttura.nome}${dati.reparto ? ` · Reparto: ${dati.reparto.nome}` : ''}`;
  f.getCell('A3').value = `Teorica riferita al ${fDataOra(dati.ora)} · scaricato da ${utente}`;
  f.getCell('A4').value = `Scrivi solo nella colonna gialla «${COLONNA_CONTATA}»: vuota = non contato, 0 = finito. Le altre colonne non cambiano nulla. Poi ricarica il file con «Carica Excel compilato».`;
  f.getCell('A4').font = { italic: true, color: { argb: 'FF9C5700' } };
  const intest = ['Codice', 'Descrizione', 'Categoria', 'Unità', ...colonneInfo, COLONNA_CONTATA, COLONNA_ID];
  const testa = f.getRow(6);
  intest.forEach((t, i) => {
    const c = testa.getCell(i + 1);
    c.value = t;
    c.font = { bold: true };
    c.border = { bottom: { style: 'thin' } };
  });
  const giallo = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFFFF2CC' } };
  testa.getCell(nCol - 1).fill = giallo;
  righe.forEach((r, i) => {
    const riga = f.getRow(7 + i);
    const valori: (string | number | null)[] = [
      r.codice, r.descrizione, r.categoria, r.um,
      // conversione a number solo per la cella del foglio, mai per i calcoli
      ...r.info.map((v) => (v instanceof Big ? Number(v.toFixed(3)) : v)),
      r.contata ? Number(r.contata.toFixed(3)) : null,
      r.articoloId,
    ];
    valori.forEach((v, j) => { riga.getCell(j + 1).value = v; });
    for (let j = 0; j < colonneInfo.length; j++) riga.getCell(5 + j).numFmt = '#,##0.###';
    const q = riga.getCell(nCol - 1);
    q.numFmt = '#,##0.###';
    q.fill = giallo;
    q.protection = { locked: false };
  });
  f.getColumn(1).width = 14;
  f.getColumn(2).width = 42;
  f.getColumn(3).width = 20;
  f.getColumn(4).width = 9;
  for (let j = 0; j < colonneInfo.length; j++) f.getColumn(5 + j).width = 14;
  f.getColumn(nCol - 1).width = 18;
  f.getColumn(nCol).hidden = true;
  // foglio protetto senza password: si scrive solo nella colonna gialla (ordinare e filtrare restano possibili)
  await f.protect('', { selectLockedCells: true, selectUnlockedCells: true, sort: true, autoFilter: true, formatColumns: true });
  f.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6 + righe.length, column: nCol - 1 } };

  const d = libro.addWorksheet(FOGLIO_DATI, { state: 'veryHidden' });
  const meta: [string, string][] = [
    ['tipo', dati.tipo], ['struttura', dati.struttura.id], ['reparto', dati.reparto?.id ?? ''],
    ['documento', dati.documentoId ?? ''], ['ora', dati.ora],
  ];
  meta.forEach(([k, v], i) => { d.getCell(i + 1, 1).value = k; d.getCell(i + 1, 2).value = v; });

  const buffer = await libro.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Legge un modulo compilato (.xlsx). */
export async function leggiModulo(file: File): Promise<Letto> {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(await file.arrayBuffer());
  } catch {
    return { meta: {}, righe: [], errore: 'Il file non è un Excel (.xlsx) leggibile.' };
  }
  const f = libro.getWorksheet(FOGLIO) ?? libro.worksheets.find((w) => w.state === 'visible');
  if (!f) return { meta: {}, righe: [], errore: 'Il file non contiene fogli.' };
  const celle: unknown[][] = [];
  f.eachRow({ includeEmpty: true }, (row, n) => {
    const valori = row.values as unknown[]; // indice 0 vuoto in ExcelJS
    celle[n - 1] = valori.slice(1);
  });
  for (let i = 0; i < celle.length; i++) celle[i] ??= [];
  const meta: Letto['meta'] = {};
  const d = libro.getWorksheet(FOGLIO_DATI);
  if (d) {
    const v = (r: number) => testo(d.getCell(r, 2).value);
    const tipo = v(1);
    if (tipo === 'magazzino' || tipo === 'reparto') meta.tipo = tipo;
    meta.strutturaId = v(2) || undefined;
    meta.repartoId = v(3) || null;
    meta.documentoId = v(4) || null;
    meta.ora = v(5) || undefined;
  }
  return { meta, ...interpretaRighe(celle) };
}
