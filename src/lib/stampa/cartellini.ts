import type { jsPDF as JsPdf } from 'jspdf';
import { disegnaPezzo, segniTaglio, type DatiCartellino, type Elemento, type Misura } from '../cartellini/disegno';
import { griglia, impagina, type Colori, type ImpostazioniCartellino, type Logo } from '../cartellini/impostazioni';
import { nomeFile, perPdf, scarica } from '../esporta';

// Fase 5d — stampa dei cartellini del buffet in PDF, A4 verticale, uno accanto all'altro con i segni di taglio
// (decisioni del 03/12/2026 e del 05/12/2026). Il disegno di ogni cartellino viene da src/lib/cartellini/disegno.ts.

export interface VoceStampa {
  piatto: DatiCartellino;
  copie: number;
}

/** Larghezze dei testi misurate da jsPDF: le stesse per il PDF e per l'anteprima. */
export function misuraDa(doc: JsPdf): Misura {
  return (testo, carattere, stile, pt) => {
    doc.setFont(carattere, stile);
    doc.setFontSize(pt);
    return doc.getTextWidth(perPdf(testo));
  };
}

/** Disegna gli elementi sul PDF. `ruotata` = il logo capovolto (preparato prima, i PDF non ruotano le immagini qui). */
export function disegnaSuPdf(doc: JsPdf, elementi: Elemento[], logo: { dritta: string; ruotata: string } | null): void {
  for (const e of elementi) {
    switch (e.tipo) {
      case 'rett':
        if (e.riempi) {
          doc.setFillColor(e.riempi);
          doc.rect(e.x, e.y, e.w, e.h, 'F');
        }
        if (e.bordo) {
          doc.setDrawColor(e.bordo);
          doc.setLineWidth(e.spessore ?? 0.3);
          doc.rect(e.x, e.y, e.w, e.h, 'S');
        }
        break;
      case 'testo':
        doc.setFont(e.carattere, e.stile);
        doc.setFontSize(e.pt);
        doc.setTextColor(e.colore);
        doc.text(perPdf(e.testo), e.x, e.y, e.angolo ? { angle: e.angolo } : undefined);
        break;
      case 'cerchio':
        doc.setFillColor(e.riempi);
        doc.circle(e.cx, e.cy, e.r, 'F');
        break;
      case 'immagine':
        if (logo) {
          const dati = e.ruotata ? logo.ruotata : logo.dritta;
          const formato = /^data:image\/jpe?g/i.test(dati) ? 'JPEG' : 'PNG';
          doc.addImage(dati, formato, e.x, e.y, e.w, e.h, undefined, 'FAST');
        }
        break;
      case 'linea':
        doc.setDrawColor(e.colore);
        doc.setLineWidth(e.spessore);
        doc.line(e.x1, e.y1, e.x2, e.y2);
        break;
    }
  }
}

/** Logo capovolto di 180° (lato dietro del cartellino a tenda), preparato sul dispositivo. */
export async function capovolgiImmagine(dati: string): Promise<string> {
  const img = new Image();
  img.src = dati;
  await img.decode();
  const tela = document.createElement('canvas');
  tela.width = img.naturalWidth;
  tela.height = img.naturalHeight;
  const ctx = tela.getContext('2d');
  if (!ctx) return dati;
  ctx.translate(tela.width, tela.height);
  ctx.rotate(Math.PI);
  ctx.drawImage(img, 0, 0);
  return tela.toDataURL('image/png');
}

/** Elenco dei cartellini da stampare: ogni piatto ripetuto per le sue copie, nell'ordine dato. */
export function espandi(voci: VoceStampa[]): DatiCartellino[] {
  return voci.flatMap((v) => Array.from({ length: Math.max(0, Math.floor(v.copie)) }, () => v.piatto));
}

/** Crea il PDF (senza scaricarlo): usato anche dalle prove. */
export async function creaPdfCartellini(
  voci: VoceStampa[], imp: ImpostazioniCartellino, colori: Colori, logo: Logo | null, logoRuotato: string | null,
): Promise<JsPdf> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const misura = misuraDa(doc);
  const cartellini = espandi(voci);
  const g = griglia(imp);
  const immagini = logo ? { dritta: logo.immagine, ruotata: logoRuotato ?? logo.immagine } : null;
  const pagine = impagina(cartellini.length, imp);
  pagine.forEach((pag, n) => {
    if (n > 0) doc.addPage();
    const fronte = imp.lati === 'fronte_retro' ? (pag.retro ? 'retro' : 'fronte') : null;
    for (const posto of pag.posti) {
      disegnaSuPdf(doc, disegnaPezzo(imp, colori, logo, cartellini[posto.indice], misura, posto.x, posto.y), immagini);
    }
    if (imp.segniTaglio && !pag.retro) {
      const righe = Math.ceil(pag.posti.length / g.colonne);
      disegnaSuPdf(doc, segniTaglio(imp, g.colonne, righe, g.x0, g.y0), null);
    }
    if (fronte) {
      // promemoria per chi stampa, piccolo in basso: non finisce sui cartellini
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor('#868e96');
      doc.text(perPdf(fronte === 'fronte' ? 'Fronte · stampa fronte e retro girando sul lato lungo' : 'Retro'), 105, 290, { align: 'center' });
    }
  });
  return doc;
}

export async function stampaCartelliniPdf(
  voci: VoceStampa[], imp: ImpostazioniCartellino, colori: Colori, logo: Logo | null, titolo: string,
): Promise<void> {
  const ruotato = logo && imp.lati === 'tenda' && imp.logo !== 'nessuno' ? await capovolgiImmagine(logo.immagine) : null;
  const doc = await creaPdfCartellini(voci, imp, colori, logo, ruotato);
  scarica(doc.output('blob'), nomeFile(titolo, 'pdf'));
}
