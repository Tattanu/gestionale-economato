// Fase 5d — impostazioni dei cartellini stampati del buffet (decisioni del 05/12/2026, docs/piano-fase-5.md 4-quater).
// Modelli, logo e colori li decide l'amministratore, uguali per tutto il gruppo. Qui: tipi, preimpostazioni, lettura
// sicura del JSON salvato nel database e disposizione dei cartellini sul foglio A4.

export type Lati = 'uno' | 'tenda' | 'fronte_retro';
export type PosizioneLogo = 'sopra' | 'sinistra' | 'nessuno';
export type Carattere = 'helvetica' | 'times' | 'courier';
export type ModoAllergeni = 'numero_nome' | 'numero' | 'nome';

export interface ImpostazioniCartellino {
  /** misura del lato che si legge, in mm */
  larghezza: number;
  altezza: number;
  /** un lato; a tenda (alto il doppio, piegato a metà, il dietro capovolto); fronte e retro (seconda pagina a specchio) */
  lati: Lati;
  logo: PosizioneLogo;
  carattere: Carattere;
  bordo: boolean;
  /** lingue oltre all'italiano (nome del piatto se scritto nella ricetta, nome degli allergeni se tradotto) */
  lingue: string[];
  allergeni: ModoAllergeni;
  /** riga in fondo «Per informazioni sugli allergeni rivolgersi al personale» */
  piede: boolean;
  segniTaglio: boolean;
}

/** Colori del gruppo (uguali per tutti i modelli). */
export interface Colori {
  sfondo: string;
  testo: string;
  /** cerchi dei numeri degli allergeni e bordo */
  accento: string;
}

/** Logo del gruppo: immagine ridotta sul dispositivo (data URL) e misure in punti. */
export interface Logo {
  immagine: string;
  larghezza: number;
  altezza: number;
}

export const COLORI_BASE: Colori = { sfondo: '#ffffff', testo: '#1a1a1a', accento: '#1c7ed6' };

export const IMPOSTAZIONI_BASE: ImpostazioniCartellino = {
  larghezza: 100,
  altezza: 50,
  lati: 'uno',
  logo: 'sopra',
  carattere: 'helvetica',
  bordo: false,
  lingue: ['en'],
  allergeni: 'numero_nome',
  piede: false,
  segniTaglio: true,
};

/** Preimpostazioni da cui l'amministratore parte per un modello nuovo (decisione del 03/12/2026: 10×5 cm, 10 per A4). */
export const PREIMPOSTAZIONI: { nome: string; impostazioni: ImpostazioniCartellino }[] = [
  { nome: 'Cartellino 10×5 cm', impostazioni: { ...IMPOSTAZIONI_BASE } },
  { nome: 'A tenda 10×5 cm', impostazioni: { ...IMPOSTAZIONI_BASE, lati: 'tenda' } },
  { nome: 'Fronte e retro 10×5 cm', impostazioni: { ...IMPOSTAZIONI_BASE, lati: 'fronte_retro' } },
  { nome: 'Grande 15×10 cm', impostazioni: { ...IMPOSTAZIONI_BASE, larghezza: 150, altezza: 100, piede: true } },
];

/** Id fissi delle impostazioni di gruppo: due invii della stessa voce aggiornano la stessa riga. */
export const ID_LOGO = '5d000000-0000-4000-8000-000000000001';
export const ID_COLORI = '5d000000-0000-4000-8000-000000000002';
export const CHIAVE_LOGO = 'logo_cartellini';
export const CHIAVE_COLORI = 'colori_cartellini';

export const MISURE = { larghezzaMin: 30, larghezzaMax: 200, altezzaMin: 20, altezzaMax: 140 } as const;

const FOGLIO = { larghezza: 210, altezza: 297 } as const;
/** spazio minimo dal bordo del foglio (le stampanti non stampano fino al bordo) */
const MARGINE_MINIMO = 4;

const tra = (v: unknown, min: number, max: number, base: number) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : base;
};
const una = <T extends string>(v: unknown, ammessi: readonly T[], base: T): T => (ammessi.includes(v as T) ? (v as T) : base);
const COLORE = /^#[0-9a-f]{6}$/i;

/** Impostazioni lette dal database: ogni valore mancante o sbagliato torna a quello di base (mai un errore). */
export function leggiImpostazioni(testo: string | null | undefined): ImpostazioniCartellino {
  let o: Record<string, unknown> = {};
  try {
    const p = JSON.parse(testo ?? '{}');
    if (p && typeof p === 'object' && !Array.isArray(p)) o = p;
  } catch {
    // testo rovinato: impostazioni di base
  }
  const b = IMPOSTAZIONI_BASE;
  return {
    larghezza: tra(o.larghezza, MISURE.larghezzaMin, MISURE.larghezzaMax, b.larghezza),
    altezza: tra(o.altezza, MISURE.altezzaMin, MISURE.altezzaMax, b.altezza),
    lati: una(o.lati, ['uno', 'tenda', 'fronte_retro'] as const, b.lati),
    logo: una(o.logo, ['sopra', 'sinistra', 'nessuno'] as const, b.logo),
    carattere: una(o.carattere, ['helvetica', 'times', 'courier'] as const, b.carattere),
    bordo: typeof o.bordo === 'boolean' ? o.bordo : b.bordo,
    lingue: Array.isArray(o.lingue) ? o.lingue.filter((x): x is string => typeof x === 'string' && x !== 'it') : b.lingue,
    allergeni: una(o.allergeni, ['numero_nome', 'numero', 'nome'] as const, b.allergeni),
    piede: typeof o.piede === 'boolean' ? o.piede : b.piede,
    segniTaglio: typeof o.segniTaglio === 'boolean' ? o.segniTaglio : b.segniTaglio,
  };
}

export function leggiColori(testo: string | null | undefined): Colori {
  try {
    const o = JSON.parse(testo ?? '{}') as Record<string, unknown>;
    const c = (k: keyof Colori) => (typeof o?.[k] === 'string' && COLORE.test(o[k] as string) ? (o[k] as string) : COLORI_BASE[k]);
    return { sfondo: c('sfondo'), testo: c('testo'), accento: c('accento') };
  } catch {
    return { ...COLORI_BASE };
  }
}

export function leggiLogo(testo: string | null | undefined): Logo | null {
  try {
    const o = JSON.parse(testo ?? 'null') as Partial<Logo> | null;
    if (!o || typeof o.immagine !== 'string' || !o.immagine.startsWith('data:image/')) return null;
    const l = Number(o.larghezza);
    const a = Number(o.altezza);
    if (!(l > 0) || !(a > 0)) return null;
    return { immagine: o.immagine, larghezza: l, altezza: a };
  } catch {
    return null;
  }
}

/** Altezza del pezzo di carta: a tenda è il doppio (si piega a metà). */
export function altezzaPezzo(imp: ImpostazioniCartellino): number {
  return imp.lati === 'tenda' ? imp.altezza * 2 : imp.altezza;
}

export interface Griglia {
  colonne: number;
  righe: number;
  perFoglio: number;
  /** angolo in alto a sinistra della griglia sul foglio, in mm */
  x0: number;
  y0: number;
  larghezza: number;
  altezza: number;
}

/** Quanti cartellini stanno su un A4 verticale, uno accanto all'altro, con la griglia al centro del foglio. */
export function griglia(imp: ImpostazioniCartellino): Griglia {
  const larghezza = imp.larghezza;
  const altezza = altezzaPezzo(imp);
  const colonne = Math.max(1, Math.floor((FOGLIO.larghezza - 2 * MARGINE_MINIMO) / larghezza));
  const righe = Math.max(1, Math.floor((FOGLIO.altezza - 2 * MARGINE_MINIMO) / altezza));
  return {
    colonne,
    righe,
    perFoglio: colonne * righe,
    x0: (FOGLIO.larghezza - colonne * larghezza) / 2,
    y0: (FOGLIO.altezza - righe * altezza) / 2,
    larghezza,
    altezza,
  };
}

export interface Posto {
  /** indice del cartellino nell'elenco da stampare */
  indice: number;
  x: number;
  y: number;
}

export interface Pagina {
  /** retro di un fronte e retro: colonne a specchio (si gira il foglio sul lato lungo) */
  retro: boolean;
  posti: Posto[];
}

/**
 * Pagine da stampare per `quanti` cartellini, riga per riga. Nel fronte e retro ogni foglio ha due pagine: il davanti
 * e il dietro con le colonne a specchio, così ogni retro cade dietro il suo davanti.
 */
export function impagina(quanti: number, imp: ImpostazioniCartellino): Pagina[] {
  const g = griglia(imp);
  const pagine: Pagina[] = [];
  for (let inizio = 0; inizio < quanti; inizio += g.perFoglio) {
    const davanti: Posto[] = [];
    const dietro: Posto[] = [];
    for (let k = 0; k < g.perFoglio && inizio + k < quanti; k++) {
      const riga = Math.floor(k / g.colonne);
      const colonna = k % g.colonne;
      const y = g.y0 + riga * g.altezza;
      davanti.push({ indice: inizio + k, x: g.x0 + colonna * g.larghezza, y });
      dietro.push({ indice: inizio + k, x: g.x0 + (g.colonne - 1 - colonna) * g.larghezza, y });
    }
    pagine.push({ retro: false, posti: davanti });
    if (imp.lati === 'fronte_retro') pagine.push({ retro: true, posti: dietro });
  }
  return pagine;
}

export const FOGLIO_A4 = FOGLIO;

export const ETICHETTE_LATI = { uno: 'Un lato', tenda: 'A tenda (da piegare)', fronte_retro: 'Fronte e retro' } as const;

/** es. «100×50 mm · un lato · 10 per foglio A4» */
export function descriviModello(i: ImpostazioniCartellino): string {
  return `${i.larghezza}×${i.altezza} mm · ${ETICHETTE_LATI[i.lati].toLowerCase()} · ${griglia(i).perFoglio} per foglio A4`;
}
