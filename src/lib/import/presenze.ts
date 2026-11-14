// Import delle presenze dal file esportato dal gestionale alberghiero
// (CSV o Excel). La prima volta si associano le colonne; l'associazione si
// ricorda per la struttura. Funzioni pure tranne leggiFile.

export type CampoPresenze = 'data' | 'colazione' | 'pranzo' | 'cena' | 'ai' | 'bb' | 'hb' | 'fb';

/** Campo del file: uno fisso oppure «altra:<id>» per un tipo di presenza nuovo (es. Infant, 19/10/2026). */
export interface Campo {
  campo: CampoPresenze | `altra:${string}`;
  etichetta: string;
  obbligatorio: boolean;
  parole: string[];
}

/** Tipo di presenza nuovo da leggere dal file (solo quelli usati da un budget). */
export interface TipoAltro {
  id: string;
  nome: string;
}

export const CAMPI: (Campo & { campo: CampoPresenze })[] = [
  { campo: 'data', etichetta: 'Data', obbligatorio: true, parole: ['data', 'giorno', 'date'] },
  { campo: 'colazione', etichetta: 'Colazione', obbligatorio: true, parole: ['colaz', 'breakfast', 'prima colazione'] },
  { campo: 'pranzo', etichetta: 'Pranzo', obbligatorio: true, parole: ['pranz', 'lunch'] },
  { campo: 'cena', etichetta: 'Cena', obbligatorio: true, parole: ['cena', 'cene', 'dinner'] },
  { campo: 'ai', etichetta: 'All Inclusive (presenze AI)', obbligatorio: true, parole: ['all incl', 'allinclusive', ' ai', 'ai '] },
  { campo: 'bb', etichetta: 'BB (facoltativo)', obbligatorio: false, parole: ['bb', 'b&b', 'pernottamento'] },
  { campo: 'hb', etichetta: 'HB (facoltativo)', obbligatorio: false, parole: ['hb', 'mezza'] },
  { campo: 'fb', etichetta: 'FB (facoltativo)', obbligatorio: false, parole: ['fb', 'completa'] },
];

/** Campi fissi più una colonna facoltativa per ogni tipo nuovo, riconosciuta dal suo nome. */
export function campiPresenze(altri: TipoAltro[] = []): Campo[] {
  return [
    ...CAMPI,
    ...altri.map((t) => ({ campo: `altra:${t.id}` as const, etichetta: `${t.nome} (tipo nuovo, facoltativo)`, obbligatorio: false, parole: [t.nome.toLowerCase().trim()] })),
  ];
}

/** indice di colonna per ogni campo (null = non presente) */
export type Mappatura = Partial<Record<Campo['campo'], number | null>>;

export interface GiornoPresenze {
  data: string; // AAAA-MM-GG
  colazione: number;
  pranzo: number;
  cena: number;
  ai: number;
  bb: number | null;
  hb: number | null;
  fb: number | null;
  /** tipi nuovi presenti nel file: numero per id del tipo (le colonne non associate non ci sono) */
  altre: Record<string, number>;
}

/** Legge un CSV riconoscendo il separatore (; , tab) e le virgolette. */
export function leggiCsv(testo: string): string[][] {
  const pulito = testo.replace(/^﻿/, '');
  const prima = pulito.split(/\r?\n/, 1)[0] ?? '';
  const sep = [';', '\t', ','].reduce((m, s) => (prima.split(s).length > prima.split(m).length ? s : m), ';');
  const righe: string[][] = [];
  let riga: string[] = [];
  let campo = '';
  let virgolette = false;
  for (let i = 0; i < pulito.length; i++) {
    const c = pulito[i];
    if (virgolette) {
      if (c === '"' && pulito[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') virgolette = false;
      else campo += c;
    } else if (c === '"') virgolette = true;
    else if (c === sep) {
      riga.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && pulito[i + 1] === '\n') i++;
      riga.push(campo);
      righe.push(riga);
      riga = [];
      campo = '';
    } else campo += c;
  }
  if (campo !== '' || riga.length) {
    riga.push(campo);
    righe.push(riga);
  }
  return righe.filter((r) => r.some((x) => x.trim() !== ''));
}

/** Data in AAAA-MM-GG da "13/10/2026", "13-10-26", "13.10.2026" o "2026-10-13". */
export function interpretaData(testo: string): string | null {
  const t = testo.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/);
  let a: number, mese: number, g: number;
  if (m) {
    a = +m[1];
    mese = +m[2];
    g = +m[3];
  } else {
    m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s.*)?$/);
    if (!m) return null;
    g = +m[1];
    mese = +m[2];
    a = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  }
  const d = new Date(Date.UTC(a, mese - 1, g));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mese - 1 || d.getUTCDate() !== g) return null;
  return `${a}-${String(mese).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
}

/** Numero intero di ospiti: "1.234", "12", "12,0". Vuoto = 0. */
export function interpretaIntero(testo: string | undefined): number | null {
  const t = (testo ?? '').trim();
  if (t === '' || t === '-') return 0;
  const n = t.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!/^\d+(\.0+)?$/.test(n)) return null;
  return Math.round(Number(n));
}

/** Prova a riconoscere le colonne dai nomi delle intestazioni. */
export function indovinaMappatura(intestazioni: string[], altri: TipoAltro[] = []): Mappatura {
  const m: Mappatura = {};
  const norm = intestazioni.map((h) => ` ${h.toLowerCase().trim()} `);
  const campi = campiPresenze(altri);
  // prima i titoli identici (così «Infant dei test» non finisce al tipo «Infant»), poi quelli che contengono la parola
  for (const c of campi) {
    const i = norm.findIndex((h, idx) => !Object.values(m).includes(idx) && c.parole.some((p) => h.trim() === p));
    if (i >= 0) m[c.campo] = i;
  }
  for (const c of campi) {
    if (m[c.campo] != null) continue;
    const i = norm.findIndex((h, idx) => !Object.values(m).includes(idx) && c.parole.some((p) => h.includes(p)));
    m[c.campo] = i >= 0 ? i : null;
  }
  return m;
}

export function applicaMappatura(righe: string[][], m: Mappatura, altri: TipoAltro[] = []) {
  const campi = campiPresenze(altri);
  const validi: GiornoPresenze[] = [];
  const errori: { riga: number; messaggio: string }[] = [];
  const viste = new Set<string>();
  righe.forEach((r, i) => {
    const n = i + 2; // riga del file (1 = intestazioni)
    const data = m.data != null ? interpretaData(r[m.data] ?? '') : null;
    if (!data) {
      errori.push({ riga: n, messaggio: `data non riconosciuta: «${m.data != null ? r[m.data] : ''}»` });
      return;
    }
    if (viste.has(data)) {
      errori.push({ riga: n, messaggio: `il giorno ${data} compare più volte` });
      return;
    }
    const valori: Partial<Record<Campo['campo'], number | null>> = {};
    for (const c of campi) {
      if (c.campo === 'data') continue;
      const idx = m[c.campo];
      if (idx == null) {
        valori[c.campo] = c.obbligatorio ? 0 : null;
        continue;
      }
      const v = interpretaIntero(r[idx]);
      if (v === null) {
        errori.push({ riga: n, messaggio: `${c.etichetta}: valore non valido «${r[idx]}»` });
        return;
      }
      valori[c.campo] = v;
    }
    viste.add(data);
    validi.push({
      data,
      colazione: valori.colazione ?? 0,
      pranzo: valori.pranzo ?? 0,
      cena: valori.cena ?? 0,
      ai: valori.ai ?? 0,
      bb: valori.bb ?? null,
      hb: valori.hb ?? null,
      fb: valori.fb ?? null,
      altre: Object.fromEntries(
        altri.filter((t) => m[`altra:${t.id}`] != null).map((t) => [t.id, valori[`altra:${t.id}`] ?? 0]),
      ),
    });
  });
  validi.sort((a, b) => a.data.localeCompare(b.data));
  return { validi, errori };
}

/** Legge un file CSV o Excel (.xlsx) e restituisce le righe come testo. */
export async function leggiFile(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets[0];
    const righe: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const valori: string[] = [];
      for (let c = 1; c <= ws.columnCount; c++) {
        const v = row.getCell(c).value as unknown;
        valori.push(cellaInTesto(v));
      }
      righe.push(valori);
    });
    return righe.filter((r) => r.some((x) => x.trim() !== ''));
  }
  if (/\.xls$/i.test(file.name)) {
    throw new Error('Formato .xls (Excel 97-2003) non supportato: salvalo come .xlsx o .csv.');
  }
  return leggiCsv(await file.text());
}

function cellaInTesto(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    // Excel salva le date senza fuso: si leggono i componenti UTC
    return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, '0')}-${String(v.getUTCDate()).padStart(2, '0')}`;
  }
  if (typeof v === 'object') {
    const o = v as { result?: unknown; text?: string; richText?: { text: string }[] };
    if (o.result !== undefined) return cellaInTesto(o.result);
    if (o.richText) return o.richText.map((x) => x.text).join('');
    if (o.text) return o.text;
  }
  return String(v);
}
