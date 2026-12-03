import { NUMERICI, comeBig, testoCella, type Colonna } from './tabella';
import { dataOra as fDataOra } from './formato';

// Esportazione delle tabelle in Excel (.xlsx) e PDF, sul dispositivo (funziona anche senza rete).
// Si esportano le righe filtrate nell'ordine visto a video.

export interface Esportazione<T> {
  titolo: string;
  /** Righe di intestazione: struttura, periodo, filtri, ordinamento. */
  intestazione: string[];
  utente: string;
  colonne: Colonna<T>[];
  righe: T[];
  /** Righe di totale, in grassetto in fondo. */
  piede?: T[];
}

const ESCLUSI = /[\\/:*?"<>|]+/g;

export function nomeFile(titolo: string, estensione: string): string {
  const adesso = fDataOra(new Date()); // GG/MM/AAAA hh:mm
  const quando = `${adesso.slice(6, 10)}-${adesso.slice(3, 5)}-${adesso.slice(0, 2)} ${adesso.slice(11, 13)}.${adesso.slice(14, 16)}`;
  return `${titolo.replace(ESCLUSI, '-').trim()} ${quando}.${estensione}`;
}

export function scarica(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function righeTesta<T>(e: Esportazione<T>): string[] {
  return [...e.intestazione, `Esportato il ${fDataOra(new Date())} da ${e.utente} · ${e.righe.length} righe`];
}

const FORMATI_EXCEL: Partial<Record<string, string>> = {
  euro: '#,##0.00 "€";-#,##0.00 "€"',
  quantita: '#,##0.###',
  data: 'dd/mm/yyyy',
  dataOra: 'dd/mm/yyyy hh:mm',
};

/** Valore della cella Excel: numeri veri (sommabili in Excel) e date vere. */
function cellaExcel<T>(c: Colonna<T>, r: T): string | number | Date | null {
  const tipo = c.tipo ?? 'testo';
  if (c.testo && !NUMERICI.includes(tipo)) return c.testo(r);
  if (NUMERICI.includes(tipo)) {
    const b = comeBig(c.valore(r));
    // conversione a number solo per la cella del foglio, mai per i calcoli
    if (b === null) return c.testo ? c.testo(r) || null : null;
    const dec = tipo === 'euro' ? 2 : tipo === 'quantita' ? 3 : (c.decimali ?? (tipo === 'percentuale' ? 1 : 0));
    return Number(b.toFixed(dec));
  }
  const v = c.valore(r);
  if (v === null || v === undefined || v === '') return null;
  if (tipo === 'data' || tipo === 'dataOra') {
    // ora "di parete" di Roma, scritta come UTC: Excel non conosce i fusi orari
    const t = testoCella(c, r); // GG/MM/AAAA [hh:mm]
    const [g, m, a] = [Number(t.slice(0, 2)), Number(t.slice(3, 5)), Number(t.slice(6, 10))];
    const [hh, mm] = tipo === 'dataOra' ? [Number(t.slice(11, 13)), Number(t.slice(14, 16))] : [0, 0];
    return new Date(Date.UTC(a, m - 1, g, hh, mm));
  }
  return String(v);
}

export async function esportaExcel<T>(e: Esportazione<T>): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  libro.creator = e.utente;
  const foglio = libro.addWorksheet(e.titolo.replace(ESCLUSI, '-').slice(0, 31) || 'Dati');
  const colonne = e.colonne.filter((c) => !c.soloVideo);

  foglio.addRow([e.titolo]).font = { bold: true, size: 14 };
  for (const t of righeTesta(e)) foglio.addRow([t]).font = { color: { argb: 'FF555555' } };
  foglio.addRow([]);

  const testa = foglio.addRow(colonne.map((c) => c.titolo));
  testa.font = { bold: true };
  testa.eachCell((cella) => {
    cella.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9ECEF' } };
    cella.border = { bottom: { style: 'thin' } };
  });
  const rigaTesta = testa.number;

  const aggiungi = (r: T, grassetto = false) => {
    const riga = foglio.addRow(colonne.map((c) => cellaExcel(c, r)));
    if (grassetto) riga.font = { bold: true };
  };
  e.righe.forEach((r) => aggiungi(r));
  (e.piede ?? []).forEach((r) => aggiungi(r, true));

  colonne.forEach((c, i) => {
    const col = foglio.getColumn(i + 1);
    const tipo = c.tipo ?? 'testo';
    const formato =
      tipo === 'numero' ? (c.decimali ? `#,##0.${'0'.repeat(c.decimali)}` : '#,##0')
      : tipo === 'percentuale' ? `0.${'0'.repeat(c.decimali ?? 1)}" %"`
      : FORMATI_EXCEL[tipo];
    if (formato) col.numFmt = formato;
    const lunghezze = [c.titolo, ...e.righe.slice(0, 500).map((r) => testoCella(c, r))].map((s) => s.length);
    col.width = Math.min(60, Math.max(8, ...lunghezze) + 2);
  });

  foglio.views = [{ state: 'frozen', ySplit: rigaTesta }];
  if (e.righe.length > 0) {
    foglio.autoFilter = { from: { row: rigaTesta, column: 1 }, to: { row: rigaTesta + e.righe.length, column: colonne.length } };
  }

  const buffer = await libro.xlsx.writeBuffer();
  scarica(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nomeFile(e.titolo, 'xlsx'));
}

/** I caratteri dei font standard del PDF sono quelli dell'Europa occidentale: si sostituiscono gli altri. */
export function perPdf(s: string): string {
  return s
    .replace(/−/g, '-')
    .replace(/→/g, '->')
    .replace(/[…]/g, '...')
    .replace(/[^\u0000-ÿ€‘’“”–—•Œœ]/g, '?');
}

export async function esportaPdf<T>(e: Esportazione<T>): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const colonne = e.colonne.filter((c) => !c.soloVideo);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(perPdf(e.titolo), 10, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80);
  let y = 18;
  for (const t of righeTesta(e)) {
    const linee = doc.splitTextToSize(perPdf(t), 277) as string[];
    doc.text(linee, 10, y);
    y += 4.2 * linee.length;
  }
  doc.setTextColor(0);

  const destra = Object.fromEntries(
    colonne.map((c, i) => [i, NUMERICI.includes(c.tipo ?? 'testo') ? { halign: 'right' as const } : {}]),
  );
  const totalePagine = '{totale}';
  autoTable(doc, {
    startY: y + 1,
    head: [colonne.map((c) => perPdf(c.titolo))],
    body: e.righe.map((r) => colonne.map((c) => perPdf(testoCella(c, r)))),
    foot: e.piede?.length ? e.piede.map((r) => colonne.map((c) => perPdf(testoCella(c, r)))) : undefined,
    showFoot: 'lastPage',
    theme: 'striped',
    styles: { fontSize: 8, cellPadding: 1.5, overflow: 'linebreak' },
    headStyles: { fillColor: [233, 236, 239], textColor: 0, fontStyle: 'bold' },
    footStyles: { fillColor: [255, 255, 255], textColor: 0, fontStyle: 'bold' },
    columnStyles: destra,
    // anche titoli e totali delle colonne numeriche a destra
    didParseCell: (d) => {
      if (d.section !== 'body' && NUMERICI.includes(colonne[d.column.index]?.tipo ?? 'testo')) d.cell.styles.halign = 'right';
    },
    margin: { left: 10, right: 10, bottom: 14 },
    didDrawPage: () => {
      const pagina = doc.getCurrentPageInfo().pageNumber;
      doc.setFontSize(8);
      doc.setTextColor(100);
      doc.text(perPdf(`${e.titolo} · pagina ${pagina} di ${totalePagine}`), 287, 203, { align: 'right' });
      doc.setTextColor(0);
    },
  });
  doc.putTotalPages(totalePagine);
  scarica(doc.output('blob'), nomeFile(e.titolo, 'pdf'));
}
