import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { perPdf } from '../esporta';
import { dataOra } from '../formato';
import type { ModelloStampa, Tabella } from './modello';

// Disegno del documento: A4 verticale, testata (emittente, titolo, estremi) ripetuta su ogni
// pagina, «pag. N di M», scritta ANNULLATO se serve. Funziona sul dispositivo, anche senza rete.

const L = 210; // larghezza A4 (mm)
const A = 297; // altezza A4
const M = 12; // margini
const RIGA = 4.2; // interlinea del testo piccolo

type Doc = jsPDF & { lastAutoTable?: { finalY: number } };

function testo(doc: jsPDF, s: string, x: number, y: number, opz: { dim?: number; grassetto?: boolean; grigio?: boolean; destra?: boolean; larghezza?: number } = {}): number {
  doc.setFont('helvetica', opz.grassetto ? 'bold' : 'normal');
  doc.setFontSize(opz.dim ?? 9);
  doc.setTextColor(opz.grigio ? 90 : 0);
  const linee = doc.splitTextToSize(perPdf(s), opz.larghezza ?? L - 2 * M) as string[];
  doc.text(linee, x, y, opz.destra ? { align: 'right' } : undefined);
  doc.setTextColor(0);
  return linee.length * (opz.dim ?? 9) * 0.42;
}

/** Altezza della testata (uguale su tutte le pagine). */
function altezzaTestata(doc: jsPDF, m: ModelloStampa): number {
  doc.setFontSize(9);
  const sinistra = 5 + m.emittente.righe.reduce((h, r) => h + (doc.splitTextToSize(perPdf(r), 108) as string[]).length * RIGA, 0);
  return Math.max(sinistra, 22) + 4;
}

function disegnaTestata(doc: jsPDF, m: ModelloStampa) {
  let y = M + 3;
  testo(doc, m.emittente.titolo.toUpperCase(), M, y, { dim: 7, grigio: true });
  y += 4;
  m.emittente.righe.forEach((r, i) => {
    y += testo(doc, r, M, y, { dim: i === 0 ? 10 : 8.5, grassetto: i === 0, larghezza: 108 }) + (i === 0 ? 0.6 : 0.2);
  });
  testo(doc, m.titolo, L - M, M + 5, { dim: 14, grassetto: true, destra: true, larghezza: 80 });
  testo(doc, m.estremi, L - M, M + 11.5, { dim: 10.5, destra: true, larghezza: 80 });
  const fine = M + altezzaTestata(doc, m) - 2;
  doc.setDrawColor(160);
  doc.setLineWidth(0.3);
  doc.line(M, fine, L - M, fine);
}

function disegnaPiede(doc: jsPDF, m: ModelloStampa, pagina: number, totale: number, utente: string) {
  doc.setDrawColor(200);
  doc.line(M, A - 11, L - M, A - 11);
  testo(doc, `${m.titolo} ${m.estremi} · stampato il ${dataOra(new Date())}${utente ? ` da ${utente}` : ''}`, M, A - 7, { dim: 7.5, grigio: true, larghezza: 150 });
  testo(doc, `pag. ${pagina} di ${totale}`, L - M, A - 7, { dim: 8, destra: true, larghezza: 30 });
}

function disegnaAnnullato(doc: jsPDF, motivo: string) {
  const d = doc as jsPDF & { GState: new (o: { opacity: number }) => unknown; setGState: (g: unknown) => void };
  d.setGState(new d.GState({ opacity: 0.18 }));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(72);
  doc.setTextColor(200, 0, 0);
  doc.text('ANNULLATO', L / 2, A / 2, { align: 'center', angle: 35 });
  d.setGState(new d.GState({ opacity: 1 }));
  doc.setTextColor(0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const linee = doc.splitTextToSize(perPdf(`DOCUMENTO ANNULLATO${motivo ? ` - motivo: ${motivo}` : ''}`), L - 2 * M) as string[];
  doc.text(linee, L / 2, A - 14 - (linee.length - 1) * 3.6, { align: 'center' });
}

function stiliColonne(t: Tabella) {
  return Object.fromEntries(
    t.colonne.map((c, i) => [i, { halign: c.destra ? ('right' as const) : ('left' as const), ...(c.larghezza ? { cellWidth: c.larghezza } : {}) }]),
  );
}

/** Crea il PDF del documento e lo restituisce (per scaricarlo o, nei test, per controllarlo). */
export function creaPdf(m: ModelloStampa, utente: string): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as Doc;
  const alto = M + altezzaTestata(doc, m) + 2;
  const basso = 16;
  let y = alto;

  // destinatario e dati del documento (solo prima pagina)
  if (m.destinatario) {
    testo(doc, m.destinatario.titolo.toUpperCase(), M, y + 3, { dim: 7, grigio: true });
    y += 7;
    m.destinatario.righe.forEach((r, i) => {
      y += testo(doc, r, M, y, { dim: i === 0 ? 9.5 : 8.5, grassetto: i === 0, larghezza: L - 2 * M }) + 0.2;
    });
    y += 2;
  }
  if (m.campi.length) {
    autoTable(doc, {
      startY: y,
      body: m.campi.map((c) => [perPdf(c.etichetta), perPdf(c.valore)]),
      theme: 'plain',
      styles: { fontSize: 9, cellPadding: { top: 0.6, bottom: 0.6, left: 0, right: 2 } },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 38 } },
      margin: { left: M, right: M, top: alto, bottom: basso },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  }

  // corpo
  autoTable(doc, {
    startY: y,
    head: [m.corpo.colonne.map((c) => perPdf(c.titolo))],
    body: m.corpo.righe.map((r) => r.map(perPdf)),
    theme: 'striped',
    styles: { fontSize: 8.5, cellPadding: 1.4, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: [233, 236, 239], textColor: 0, fontStyle: 'bold' },
    columnStyles: stiliColonne(m.corpo),
    didParseCell: (d) => {
      if (d.section === 'head' && m.corpo.colonne[d.column.index]?.destra) d.cell.styles.halign = 'right';
    },
    margin: { left: M, right: M, top: alto, bottom: basso },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 4;

  // totali, a destra
  if (m.totali.length) {
    autoTable(doc, {
      startY: y,
      body: m.totali.map((t) => [perPdf(t.etichetta), perPdf(t.valore)]),
      theme: 'plain',
      styles: { fontSize: 10, cellPadding: 0.8 },
      columnStyles: { 0: { halign: 'right', cellWidth: 45 }, 1: { halign: 'right', cellWidth: 35 } },
      didParseCell: (d) => {
        if (m.totali[d.row.index]?.forte) {
          d.cell.styles.fontStyle = 'bold';
          d.cell.styles.fontSize = 11;
        }
      },
      tableWidth: 80,
      margin: { left: L - M - 80, right: M, top: alto, bottom: basso },
      rowPageBreak: 'avoid',
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  }

  // riepiloghi (IVA, destinazioni)
  for (const r of m.riepiloghi) {
    if (y > A - basso - 20) {
      doc.addPage();
      y = alto;
    }
    if (r.titolo) {
      testo(doc, r.titolo, M, y + 3, { dim: 9.5, grassetto: true });
      y += 5;
    }
    autoTable(doc, {
      startY: y,
      head: [r.colonne.map((c) => perPdf(c.titolo))],
      body: r.righe.map((x) => x.map(perPdf)),
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 1.2 },
      headStyles: { fillColor: [233, 236, 239], textColor: 0, fontStyle: 'bold' },
      columnStyles: stiliColonne(r),
      didParseCell: (d) => {
        if (d.section === 'head' && r.colonne[d.column.index]?.destra) d.cell.styles.halign = 'right';
      },
      tableWidth: 120,
      margin: { left: M, right: M, top: alto, bottom: basso },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  }

  // note
  for (const n of m.note) {
    doc.setFontSize(8);
    const h = (doc.splitTextToSize(perPdf(n), L - 2 * M) as string[]).length * 3.4;
    if (y + h > A - basso) {
      doc.addPage();
      y = alto;
    }
    y += testo(doc, n, M, y + 2.5, { dim: 8, grigio: true }) + 1;
  }

  // firme, affiancate in fondo all'ultima pagina
  if (m.firme.length) {
    if (y + 26 > A - basso) {
      doc.addPage();
      y = alto;
    }
    const yf = Math.max(y + 12, A - basso - 16);
    const larg = (L - 2 * M - 10 * (m.firme.length - 1)) / m.firme.length;
    m.firme.forEach((f, i) => {
      const x = M + i * (larg + 10);
      testo(doc, f, x, yf, { dim: 8.5, larghezza: larg });
      doc.setDrawColor(0);
      doc.line(x, yf + 12, x + larg, yf + 12);
      testo(doc, 'Firma', x, yf + 15.5, { dim: 7, grigio: true, larghezza: larg });
    });
  }

  // testata, piede e scritta ANNULLATO su ogni pagina
  const pagine = doc.getNumberOfPages();
  for (let p = 1; p <= pagine; p++) {
    doc.setPage(p);
    disegnaTestata(doc, m);
    disegnaPiede(doc, m, p, pagine, utente);
    if (m.annullato !== null) disegnaAnnullato(doc, m.annullato);
  }
  return doc;
}

export function scaricaPdf(m: ModelloStampa, utente: string) {
  const blob = creaPdf(m, utente).output('blob');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = m.nomeFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
