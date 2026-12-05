import { ALLERGENI, nomeAllergeneIn } from '../dominio';
import { altezzaPezzo, type Carattere, type Colori, type ImpostazioniCartellino, type Logo } from './impostazioni';

// Fase 5d — disegno di un cartellino come elenco di elementi in mm (rettangoli, testi, cerchi, logo, linee).
// Lo stesso elenco lo disegnano il PDF (src/lib/stampa/cartellini.ts) e l'anteprima a video
// (src/components/AnteprimaCartellino.tsx): quello che si vede è quello che si stampa.
// Contenuto (decisione del 03/12/2026): solo il nome del piatto e gli allergeni, mai lotti o scadenze.
// Allergeni (decisione del 05/12/2026): numero dell'Allegato II in un cerchio + nome; oppure solo numero o solo nome.

export type Stile = 'normal' | 'bold' | 'italic';

/** Larghezza in mm di un testo scritto con carattere, stile e corpo (in punti) indicati. */
export type Misura = (testo: string, carattere: Carattere, stile: Stile, pt: number) => number;

export type Elemento =
  | { tipo: 'rett'; x: number; y: number; w: number; h: number; riempi?: string; bordo?: string; spessore?: number }
  /** x, y = inizio della linea di base; angolo 180 = capovolto (lato dietro del cartellino a tenda) */
  | { tipo: 'testo'; x: number; y: number; testo: string; pt: number; stile: Stile; carattere: Carattere; colore: string; angolo?: 180 }
  | { tipo: 'cerchio'; cx: number; cy: number; r: number; riempi: string }
  | { tipo: 'immagine'; x: number; y: number; w: number; h: number; ruotata?: boolean }
  | { tipo: 'linea'; x1: number; y1: number; x2: number; y2: number; colore: string; spessore: number };

export interface DatiCartellino {
  /** nome in italiano */
  nome: string;
  /** nomi nelle altre lingue: {"en": "..."} */
  nomi: Record<string, string>;
  /** codici degli allergeni (ALLERGENI) */
  allergeni: string[];
}

/** 1 punto tipografico in mm */
export const PT = 25.4 / 72;

const FRASI: Record<string, { nessuno: string; piede: string }> = {
  it: { nessuno: 'Nessuno dei 14 allergeni', piede: 'Per informazioni sugli allergeni rivolgersi al personale' },
  en: { nessuno: 'None of the 14 allergens', piede: 'For allergen information please ask our staff' },
  de: { nessuno: 'Keines der 14 Allergene', piede: 'Informationen zu Allergenen erhalten Sie beim Personal' },
  fr: { nessuno: 'Aucun des 14 allergènes', piede: 'Pour toute information sur les allergènes, adressez-vous au personnel' },
  es: { nessuno: 'Ninguno de los 14 alérgenos', piede: 'Para información sobre alérgenos, pregunte al personal' },
};

/** Numero dell'allergene nell'Allegato II (1 = glutine … 14 = molluschi). */
export function numeroAllergene(codice: string): number {
  return ALLERGENI.findIndex((a) => a.codice === codice) + 1;
}

/** Testi da mostrare: italiano + lingue scelte (solo quelle scritte o tradotte), senza doppioni. */
function inLingue(lingue: string[], testo: (l: string) => string | null | undefined): string[] {
  return ['it', ...lingue].map(testo).filter((x): x is string => !!x && !!x.trim())
    .filter((x, i, a) => a.indexOf(x) === i);
}

/** Va a capo tra le parole perché ogni riga stia nella larghezza (una parola troppo lunga resta da sola). */
export function aCapo(testo: string, larghezza: number, misura: (t: string) => number): string[] {
  const parole = testo.trim().split(/\s+/).filter(Boolean);
  const righe: string[] = [];
  let riga = '';
  for (const p of parole) {
    const prova = riga ? `${riga} ${p}` : p;
    if (!riga || misura(prova) <= larghezza) riga = prova;
    else {
      righe.push(riga);
      riga = p;
    }
  }
  if (riga) righe.push(riga);
  return righe;
}

interface Area { x: number; y: number; w: number; h: number }

/** Allergeni disposti a righe, centrate: il corpo scende finché tutto sta nell'altezza massima. */
function bloccoAllergeni(
  imp: ImpostazioniCartellino, colori: Colori, codici: string[], area: Area, hMax: number, misura: Misura, fattore: number,
): { elementi: (dy: number) => Elemento[]; altezza: number } {
  const car = imp.carattere;
  const ordinati = [...codici].filter((c) => numeroAllergene(c) > 0).sort((a, b) => numeroAllergene(a) - numeroAllergene(b));
  const nessuno = ordinati.length === 0;
  for (let pt = Math.max(4.5, 8.5 * fattore); ; pt -= 0.25) {
    const s = pt * PT;
    const altRiga = s * 1.45;
    const diametro = s * 1.3;
    const spazio = s * 0.9;
    type Voce = { larghezza: number; disegna: (x: number, base: number) => Elemento[] };
    const voci: Voce[] = [];
    if (nessuno) {
      const t = inLingue(imp.lingue, (l) => FRASI[l]?.nessuno).join(' / ');
      voci.push({ larghezza: misura(t, car, 'italic', pt), disegna: (x, b) => [{ tipo: 'testo', x, y: b, testo: t, pt, stile: 'italic', carattere: car, colore: colori.testo }] });
    } else {
      ordinati.forEach((c, i) => {
        const n = String(numeroAllergene(c));
        const nome = inLingue(imp.lingue, (l) => nomeAllergeneIn(c, l)).join(' / ');
        const conNumero = imp.allergeni !== 'nome';
        const conNome = imp.allergeni !== 'numero';
        const testoNome = conNome ? (conNumero ? nome : (i < ordinati.length - 1 ? `${nome} ·` : nome)) : '';
        const wNome = testoNome ? misura(testoNome, car, 'normal', pt) : 0;
        const wNumero = misura(n, car, 'bold', pt * 0.85);
        const larghezza = (conNumero ? diametro : 0) + (conNumero && conNome ? s * 0.35 : 0) + wNome;
        voci.push({
          larghezza,
          disegna: (x, base) => {
            const el: Elemento[] = [];
            let cx = x;
            if (conNumero) {
              const centroY = base - s * 0.35;
              el.push({ tipo: 'cerchio', cx: cx + diametro / 2, cy: centroY, r: diametro / 2, riempi: colori.accento });
              el.push({ tipo: 'testo', x: cx + diametro / 2 - wNumero / 2, y: centroY + pt * 0.85 * PT * 0.35, testo: n, pt: pt * 0.85, stile: 'bold', carattere: car, colore: '#ffffff' });
              cx += diametro + (conNome ? s * 0.35 : 0);
            }
            if (testoNome) el.push({ tipo: 'testo', x: cx, y: base, testo: testoNome, pt, stile: 'normal', carattere: car, colore: colori.testo });
            return el;
          },
        });
      });
    }
    // righe: si va a capo quando la voce non sta
    const righe: Voce[][] = [];
    let corrente: Voce[] = [];
    let w = 0;
    for (const v of voci) {
      const serve = corrente.length ? w + spazio + v.larghezza : v.larghezza;
      if (corrente.length && serve > area.w) {
        righe.push(corrente);
        corrente = [v];
        w = v.larghezza;
      } else {
        corrente.push(v);
        w = serve;
      }
    }
    if (corrente.length) righe.push(corrente);
    const altezza = righe.length * altRiga;
    const troppoLarga = righe.some((r) => r.length === 1 && r[0].larghezza > area.w);
    if ((altezza <= hMax && !troppoLarga) || pt <= 4.5) {
      return {
        altezza,
        elementi: (dy) => righe.flatMap((r, k) => {
          const totale = r.reduce((a, v) => a + v.larghezza, 0) + spazio * (r.length - 1);
          let x = area.x + (area.w - totale) / 2;
          const base = dy + k * altRiga + s * 1.05;
          return r.flatMap((v) => {
            const el = v.disegna(x, base);
            x += v.larghezza + spazio;
            return el;
          });
        }),
      };
    }
  }
}

/** Disegno di un lato (il cartellino che si legge), con l'angolo in alto a sinistra in 0, 0. */
export function disegnaLato(
  imp: ImpostazioniCartellino, colori: Colori, logo: Logo | null, piatto: DatiCartellino, misura: Misura,
): Elemento[] {
  const { larghezza: W, altezza: H, carattere: car } = imp;
  const el: Elemento[] = [];
  const fattore = Math.min(W / 100, H / 50);
  el.push({ tipo: 'rett', x: 0, y: 0, w: W, h: H, riempi: colori.sfondo });
  if (imp.bordo) {
    const d = Math.max(1.2, Math.min(W, H) * 0.03);
    el.push({ tipo: 'rett', x: d, y: d, w: W - 2 * d, h: H - 2 * d, bordo: colori.accento, spessore: 0.5 });
  }
  const p = Math.min(6, Math.max(2.5, Math.min(W, H) * 0.08));
  const area: Area = { x: p, y: p, w: W - 2 * p, h: H - 2 * p };

  // logo
  if (logo && imp.logo !== 'nessuno') {
    const rapporto = logo.larghezza / logo.altezza;
    if (imp.logo === 'sopra') {
      let lh = Math.min(area.h * 0.24, 16 * fattore);
      let lw = lh * rapporto;
      if (lw > area.w * 0.6) {
        lw = area.w * 0.6;
        lh = lw / rapporto;
      }
      el.push({ tipo: 'immagine', x: area.x + (area.w - lw) / 2, y: area.y, w: lw, h: lh });
      const g = lh + Math.max(1, 1.5 * fattore);
      area.y += g;
      area.h -= g;
    } else {
      let lw = area.w * 0.25;
      let lh = lw / rapporto;
      if (lh > area.h * 0.8) {
        lh = area.h * 0.8;
        lw = lh * rapporto;
      }
      el.push({ tipo: 'immagine', x: area.x, y: area.y + (area.h - lh) / 2, w: lw, h: lh });
      const g = lw + 2.5;
      area.x += g;
      area.w -= g;
    }
  }

  // riga in fondo
  if (imp.piede) {
    const testo = inLingue(imp.lingue, (l) => FRASI[l]?.piede).join(' · ');
    let pt = Math.max(4, 5.5 * Math.min(fattore, 1.4));
    let righe = aCapo(testo, area.w, (t) => misura(t, car, 'italic', pt));
    while (righe.length > 2 && pt > 4) {
      pt -= 0.25;
      righe = aCapo(testo, area.w, (t) => misura(t, car, 'italic', pt));
    }
    const alt = pt * PT * 1.25;
    const inizio = area.y + area.h - righe.length * alt;
    righe.forEach((r, k) => el.push({
      tipo: 'testo', x: area.x + (area.w - misura(r, car, 'italic', pt)) / 2, y: inizio + (k + 0.8) * alt,
      testo: r, pt, stile: 'italic', carattere: car, colore: colori.testo,
    }));
    area.h -= righe.length * alt + 1;
  }

  // allergeni in basso
  const blocco = bloccoAllergeni(imp, colori, piatto.allergeni, area, area.h * 0.5, misura, fattore);
  el.push(...blocco.elementi(area.y + area.h - blocco.altezza));
  const spazioNome = area.h - blocco.altezza - Math.max(1.5, 2 * fattore);

  // nome del piatto: italiano in grassetto, le altre lingue in corsivo più piccolo; il corpo scende finché sta
  const nomi = inLingue(imp.lingue, (l) => (l === 'it' ? piatto.nome : piatto.nomi[l]));
  const massimo = Math.max(7, Math.min(22 * fattore, (spazioNome / PT) / 1.25));
  let scelta: { pt: number; righe: { testo: string; pt: number; stile: Stile }[]; altezza: number } | null = null;
  for (let pt = massimo; pt >= 5; pt -= 0.25) {
    const righe = nomi.flatMap((n, i) => {
      const corpo = i === 0 ? pt : pt * 0.68;
      const stile: Stile = i === 0 ? 'bold' : 'italic';
      return aCapo(n, area.w, (t) => misura(t, car, stile, corpo)).map((testo) => ({ testo, pt: corpo, stile }));
    });
    const altezza = righe.reduce((a, r) => a + r.pt * PT * 1.2, 0);
    const larga = righe.some((r) => misura(r.testo, car, r.stile, r.pt) > area.w + 0.01);
    const italiano = righe.filter((r) => r.stile === 'bold').length;
    scelta = { pt, righe, altezza };
    if (altezza <= spazioNome && !larga && italiano <= 3) break;
  }
  if (scelta) {
    let y = area.y + Math.max(0, (spazioNome - scelta.altezza) / 2);
    for (const r of scelta.righe) {
      const s = r.pt * PT;
      el.push({
        tipo: 'testo', x: area.x + (area.w - misura(r.testo, car, r.stile, r.pt)) / 2, y: y + s * 0.95,
        testo: r.testo, pt: r.pt, stile: r.stile, carattere: car, colore: colori.testo,
      });
      y += s * 1.2;
    }
  }
  return el;
}

/** Ruota di 180° un elemento dentro un rettangolo largo W e alto H (lato dietro del cartellino a tenda). */
function capovolgi(e: Elemento, W: number, H: number): Elemento {
  switch (e.tipo) {
    case 'rett':
      return { ...e, x: W - e.x - e.w, y: H - e.y - e.h };
    case 'immagine':
      return { ...e, x: W - e.x - e.w, y: H - e.y - e.h, ruotata: !e.ruotata };
    case 'testo':
      return { ...e, x: W - e.x, y: H - e.y, angolo: e.angolo ? undefined : 180 };
    case 'cerchio':
      return { ...e, cx: W - e.cx, cy: H - e.cy };
    case 'linea':
      return { ...e, x1: W - e.x1, y1: H - e.y1, x2: W - e.x2, y2: H - e.y2 };
  }
}

function sposta(e: Elemento, dx: number, dy: number): Elemento {
  switch (e.tipo) {
    case 'rett':
    case 'immagine':
    case 'testo':
      return { ...e, x: e.x + dx, y: e.y + dy };
    case 'cerchio':
      return { ...e, cx: e.cx + dx, cy: e.cy + dy };
    case 'linea':
      return { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy };
  }
}

/**
 * Il pezzo di carta da ritagliare, con l'angolo in alto a sinistra in (x, y). A tenda: in basso il lato davanti, in alto
 * lo stesso lato capovolto (piegato a metà si legge dai due lati), con due segnetti grigi sulla piega.
 */
export function disegnaPezzo(
  imp: ImpostazioniCartellino, colori: Colori, logo: Logo | null, piatto: DatiCartellino, misura: Misura, x = 0, y = 0,
): Elemento[] {
  const lato = disegnaLato(imp, colori, logo, piatto, misura);
  if (imp.lati !== 'tenda') return lato.map((e) => sposta(e, x, y));
  const W = imp.larghezza;
  const H = imp.altezza;
  const piega = 3;
  return [
    ...lato.map((e) => sposta(capovolgi(e, W, H), x, y)),
    ...lato.map((e) => sposta(e, x, y + H)),
    { tipo: 'linea', x1: x, y1: y + H, x2: x + piega, y2: y + H, colore: '#adb5bd', spessore: 0.2 },
    { tipo: 'linea', x1: x + W - piega, y1: y + H, x2: x + W, y2: y + H, colore: '#adb5bd', spessore: 0.2 },
  ];
}

/** Segni di taglio fuori dalla griglia, sul prolungamento di ogni linea di taglio. */
export function segniTaglio(imp: ImpostazioniCartellino, colonne: number, righe: number, x0: number, y0: number): Elemento[] {
  const W = imp.larghezza;
  const H = altezzaPezzo(imp);
  const el: Elemento[] = [];
  const stacco = 1;
  const lungo = 5;
  const linea = (x1: number, y1: number, x2: number, y2: number): Elemento => ({ tipo: 'linea', x1, y1, x2, y2, colore: '#000000', spessore: 0.2 });
  const basso = y0 + righe * H;
  const destra = x0 + colonne * W;
  for (let i = 0; i <= colonne; i++) {
    const x = x0 + i * W;
    if (y0 - stacco > 1) el.push(linea(x, Math.max(0.5, y0 - stacco - lungo), x, y0 - stacco));
    if (297 - basso - stacco > 1) el.push(linea(x, basso + stacco, x, Math.min(296.5, basso + stacco + lungo)));
  }
  for (let j = 0; j <= righe; j++) {
    const yy = y0 + j * H;
    if (x0 - stacco > 1) el.push(linea(Math.max(0.5, x0 - stacco - lungo), yy, x0 - stacco, yy));
    if (210 - destra - stacco > 1) el.push(linea(destra + stacco, yy, Math.min(209.5, destra + stacco + lungo), yy));
  }
  return el;
}

/** Piatto di esempio per l'anteprima dell'editor. */
export const PIATTO_ESEMPIO: DatiCartellino = {
  nome: 'Lasagne alla bolognese',
  nomi: { en: 'Bolognese lasagna', de: 'Lasagne Bolognese', fr: 'Lasagnes à la bolognaise', es: 'Lasaña boloñesa' },
  allergeni: ['glutine', 'uova', 'latte', 'sedano'],
};
