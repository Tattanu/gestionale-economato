import type { Libro, PiattoLibro } from '../calcoli/libro';
import { ALLERGENI, nomeAllergeneIn } from '../dominio';
import { nomeFile, perPdf, scarica } from '../esporta';
import { dataOra } from '../formato';

// Fase 5c-1 — libro allergeni in PDF (A4 orizzontale) ed Excel (decisioni del 03/12/2026).
// Una riga per piatto, una colonna per ognuno dei 14 allergeni (● = contiene, anche in tracce), raggruppato per
// categoria. Le lingue le sceglie chi stampa: l'italiano c'è sempre; per le altre si mostrano il nome del piatto (se
// scritto nella ricetta) e il nome degli allergeni (se tradotto). I piatti «da verificare» sono in rosso.

export interface OpzioniLibro {
  /** es. «Libro allergeni» o «Libro allergeni del giorno» */
  titolo: string;
  /** es. «Villaggio Alfa 2027» oppure «Villaggio Alfa · Cena di sabato 06/06/2027» */
  sottotitolo: string;
  /** lingue in più, nell'ordine scelto (es. ['en']) */
  lingue: string[];
  utente: string;
}

const ROSSO: [number, number, number] = [201, 42, 42];

/** Testi fissi del libro, in italiano e (se scelto) in inglese. */
function testi(lingue: string[]) {
  const en = lingue.includes('en');
  const due = (it: string, inglese: string) => (en ? `${it} / ${inglese}` : it);
  return {
    piatto: due('Piatto', 'Dish'),
    aggiornato: due('Aggiornato al', 'Updated'),
    legenda: `• = ${due('contiene l\'allergene, anche in tracce', 'contains the allergen, including traces')}`,
    fonte: 'Reg. (UE) n. 1169/2011, Allegato II',
    daVerificare: due('DA VERIFICARE', 'TO BE CHECKED'),
    categoria: due('Categoria', 'Category'),
    chiedere: due(
      'Per informazioni sugli allergeni rivolgersi al personale',
      'For allergen information please ask our staff',
    ),
  };
}

function nomiAllergene(codice: string, lingue: string[]): string[] {
  return ['it', ...lingue].map((l) => nomeAllergeneIn(codice, l)).filter((x): x is string => !!x)
    .filter((x, i, a) => a.indexOf(x) === i);
}

function nomiPiatto(p: PiattoLibro, lingue: string[]): string[] {
  return [p.nome, ...lingue.map((l) => p.nomi[l]).filter((x): x is string => !!x)];
}

export async function stampaLibroPdf(libro: Libro, o: OpzioniLibro): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const t = testi(o.lingue);
  const aggiornato = libro.aggiornatoAl ? dataOra(libro.aggiornatoAl) : '—';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(perPdf(`${o.titolo} · ${o.sottotitolo}`), 10, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70);
  doc.text(perPdf(`${t.aggiornato} ${aggiornato} · ${t.legenda} · ${t.fonte}`), 10, 17.5);
  let y = 21.5;
  if (libro.daVerificare) {
    doc.setTextColor(...ROSSO);
    doc.text(perPdf(`${libro.daVerificare === 1 ? '1 piatto' : `${libro.daVerificare} piatti`} con allergeni da verificare: in rosso, con gli allergeni noti finora.`), 10, y);
    y += 4;
  }
  doc.setTextColor(0);

  const colonneAllergeni = ALLERGENI.length;
  const larghezzaAllergene = 12.6;
  const larghezzaPiatto = 277 - colonneAllergeni * larghezzaAllergene;
  type Cella = { content: string; colSpan?: number; styles?: Record<string, unknown> };
  const corpo: Cella[][] = [];
  const piattoDiRiga: (PiattoLibro | null)[] = [];
  let sezione: string | undefined;
  for (const g of libro.gruppi) {
    // libro di tutto il giorno: una fascia scura per ogni servizio
    if (g.sezione && g.sezione !== sezione) {
      sezione = g.sezione;
      corpo.push([{ content: perPdf(g.sezione.toUpperCase()), colSpan: colonneAllergeni + 1, styles: { fillColor: [52, 58, 64], textColor: 255, fontStyle: 'bold', fontSize: 10 } }]);
      piattoDiRiga.push(null);
    }
    corpo.push([{ content: perPdf(g.categoria), colSpan: colonneAllergeni + 1, styles: { fillColor: [222, 226, 230], fontStyle: 'bold' } }]);
    piattoDiRiga.push(null);
    for (const p of g.piatti) {
      const righe = nomiPiatto(p, o.lingue);
      if (p.daVerificare) righe.push(t.daVerificare);
      corpo.push([
        { content: perPdf(righe.join('\n')), styles: p.daVerificare ? { textColor: ROSSO } : {} },
        ...ALLERGENI.map(() => ({ content: '' })),
      ]);
      piattoDiRiga.push(p);
    }
  }

  const totalePagine = '{totale}';
  autoTable(doc, {
    startY: y,
    head: [[{ content: perPdf(t.piatto) }, ...ALLERGENI.map(() => ({ content: '' }))]],
    body: corpo,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 1.4, lineColor: [173, 181, 189], lineWidth: 0.15, valign: 'middle', overflow: 'linebreak' },
    headStyles: { fillColor: [248, 249, 250], textColor: 0, fontStyle: 'bold', minCellHeight: 30, valign: 'bottom' },
    columnStyles: Object.fromEntries([
      [0, { cellWidth: larghezzaPiatto }],
      ...ALLERGENI.map((_, i) => [i + 1, { cellWidth: larghezzaAllergene, halign: 'center' as const }]),
    ]),
    margin: { left: 10, right: 10, bottom: 14, top: 10 },
    showHead: 'everyPage',
    didDrawCell: (d) => {
      const i = d.column.index;
      if (i === 0) return;
      const codice = ALLERGENI[i - 1].codice;
      if (d.section === 'head') {
        // nomi degli allergeni in verticale, una riga per lingua
        const nomi = nomiAllergene(codice, o.lingue);
        doc.setFontSize(7.5);
        nomi.forEach((n, k) => {
          doc.setFont('helvetica', k === 0 ? 'bold' : 'italic');
          const x = d.cell.x + d.cell.width / 2 + (k - (nomi.length - 1) / 2) * 3.2 + 1.1;
          doc.text(perPdf(n), x, d.cell.y + d.cell.height - 1.5, { angle: 90 });
        });
        doc.setFont('helvetica', 'normal');
        return;
      }
      const p = piattoDiRiga[d.row.index];
      if (d.section === 'body' && p?.allergeni.includes(codice)) {
        if (p.daVerificare) doc.setFillColor(...ROSSO);
        else doc.setFillColor(0, 0, 0);
        doc.circle(d.cell.x + d.cell.width / 2, d.cell.y + d.cell.height / 2, 1.5, 'F');
      }
    },
    didDrawPage: () => {
      const pagina = doc.getCurrentPageInfo().pageNumber;
      doc.setFontSize(8);
      doc.setTextColor(100);
      doc.text(perPdf(`${o.sottotitolo} · ${t.aggiornato} ${aggiornato} · ${t.chiedere}`), 10, 203);
      doc.text(perPdf(`pagina ${pagina} di ${totalePagine}`), 287, 203, { align: 'right' });
      doc.setTextColor(0);
    },
  });
  doc.putTotalPages(totalePagine);
  scarica(doc.output('blob'), nomeFile(`${o.titolo} ${o.sottotitolo}`, 'pdf'));
}

export async function esportaLibroExcel(libro: Libro, o: OpzioniLibro): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const t = testi(o.lingue);
  const file = new ExcelJS.Workbook();
  file.creator = o.utente;
  const foglio = file.addWorksheet('Libro allergeni', { pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const lingue = o.lingue;
  const servizio = !!libro.perServizio;
  const intestazioni = [
    ...(servizio ? ['Servizio'] : []),
    t.categoria,
    'Piatto',
    ...lingue.map((l) => `Piatto (${l})`),
    ...ALLERGENI.map((a) => nomiAllergene(a.codice, lingue).join(' / ')),
    'Da verificare',
    'Perché',
    'Ultimo cambio',
  ];
  foglio.addRow([`${o.titolo} · ${o.sottotitolo}`]).font = { bold: true, size: 14 };
  foglio.addRow([`${t.aggiornato} ${libro.aggiornatoAl ? dataOra(libro.aggiornatoAl) : '—'} · ${t.legenda} · ${t.fonte}`]).font = { color: { argb: 'FF555555' } };
  foglio.addRow([`Esportato il ${dataOra(new Date())} da ${o.utente} · ${libro.piatti.length} piatti${libro.daVerificare ? ` · ${libro.daVerificare} da verificare (in rosso)` : ''}`]).font = { color: { argb: 'FF555555' } };
  foglio.addRow([]);
  const testa = foglio.addRow(intestazioni);
  const primoAllergene = 3 + lingue.length + (servizio ? 1 : 0);
  testa.font = { bold: true };
  testa.height = 110;
  testa.eachCell((cella, n) => {
    cella.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9ECEF' } };
    cella.border = { bottom: { style: 'thin' } };
    const allergene = n >= primoAllergene && n < primoAllergene + ALLERGENI.length;
    cella.alignment = allergene ? { textRotation: 90, horizontal: 'center', vertical: 'bottom', wrapText: true } : { vertical: 'bottom', wrapText: true };
  });
  const rigaTesta = testa.number;
  for (const p of libro.piatti) {
    const riga = foglio.addRow([
      ...(servizio ? [p.servizio ?? ''] : []),
      p.categoria,
      p.nome,
      ...lingue.map((l) => p.nomi[l] ?? ''),
      ...ALLERGENI.map((a) => (p.allergeni.includes(a.codice) ? '●' : '')),
      p.daVerificare ? 'Sì' : '',
      p.motivi.join('; '),
      p.ultimoCambio ? dataOra(p.ultimoCambio) : '',
    ]);
    if (p.daVerificare) riga.font = { color: { argb: 'FFC92A2A' } };
    for (let k = 0; k < ALLERGENI.length; k++) riga.getCell(primoAllergene + k).alignment = { horizontal: 'center' };
  }
  const s = servizio ? 1 : 0;
  if (servizio) foglio.getColumn(1).width = 16;
  foglio.getColumn(1 + s).width = 18;
  foglio.getColumn(2 + s).width = 34;
  lingue.forEach((_, k) => (foglio.getColumn(3 + s + k).width = 30));
  ALLERGENI.forEach((_, k) => (foglio.getColumn(primoAllergene + k).width = 5.5));
  foglio.getColumn(primoAllergene + ALLERGENI.length).width = 12;
  foglio.getColumn(primoAllergene + ALLERGENI.length + 1).width = 50;
  foglio.getColumn(primoAllergene + ALLERGENI.length + 2).width = 17;
  foglio.views = [{ state: 'frozen', ySplit: rigaTesta, xSplit: 2 + s }];
  if (libro.piatti.length) {
    foglio.autoFilter = { from: { row: rigaTesta, column: 1 }, to: { row: rigaTesta + libro.piatti.length, column: intestazioni.length } };
  }
  const buffer = await file.xlsx.writeBuffer();
  scarica(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nomeFile(`${o.titolo} ${o.sottotitolo}`, 'xlsx'));
}
