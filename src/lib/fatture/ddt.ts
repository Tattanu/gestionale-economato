import { Big } from '../decimale';
import { ripartisciAlCentesimo } from './carico';

// Fase 3d — carico da DDT e abbinamento alla fattura (decisioni del 20/10/2026). Funzioni pure:
// riconoscere i DDT citati dalla fattura, assegnare le righe dei DDT alle righe della fattura
// (una riga per DDT oppure riepilogativa per articolo), quantità e valori della fattura sulle
// righe dei DDT (vale la fattura), anomalie di quantità e scadenza dei DDT senza fattura.

/** Numero di DDT confrontabile: maiuscole, solo lettere e cifre, senza zeri iniziali («DDT 00123» = «123»). */
export function normalizzaNumeroDdt(numero: string): string {
  return numero
    .toUpperCase()
    .replace(/^\s*(D\.?D\.?T\.?|BOLLA)\s*/, '')
    .replace(/^(NR?[.°º]|N\s)\s*/, '')
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^0+(?=.)/, '');
}

export interface DdtAperto {
  id: string;
  numero_ddt: string;
  data: string;
}

/** DDT aperti dello stesso fornitore citati dalla fattura (stesso numero; con più DDT dello stesso numero, anche la data). */
export function ddtCitati(citati: { numero: string; data: string }[], aperti: DdtAperto[]): string[] {
  const out = new Set<string>();
  for (const c of citati) {
    const n = normalizzaNumeroDdt(c.numero);
    if (!n) continue;
    const stessi = aperti.filter((d) => normalizzaNumeroDdt(d.numero_ddt) === n);
    const conData = stessi.filter((d) => d.data === c.data);
    for (const d of conData.length ? conData : stessi.length === 1 ? stessi : []) out.add(d.id);
  }
  return [...out];
}

/** Riga di merce della fattura già abbinata a un articolo, con quantità (in unità di uscita) e importo al centesimo. */
export interface RigaFatturaDdt {
  id: string;
  numero_linea: number;
  articoloId: string;
  quantita: Big;
  importo: Big;
  /** DDT indicato sulla riga dalla fattura (null = nessuno o tutta la fattura) */
  ddt_numero: string | null;
}

/** Riga di un DDT abbinato (quantità in unità di uscita). */
export interface RigaDdt {
  id: string;
  documentoId: string;
  numero_ddt: string;
  data: string;
  articoloId: string;
  quantita: Big;
}

export interface RigaDdtAggiornata {
  id: string;
  rigaFatturaId: string;
  /** quantità della fattura, in unità di uscita (zero = riga da annullare) */
  quantita: string;
  importo: string;
}

export interface CoperturaRiga {
  righe: RigaDdtAggiornata[];
  /** quantità dei DDT prima della fattura */
  quantitaDdt: Big;
  /** quantità della fattura diversa da quella dei DDT */
  anomalia: boolean;
}

export interface AbbinamentoDdt {
  /** righe della fattura coperte dai DDT (le altre si caricano come merce nuova) */
  coperte: Map<string, CoperturaRiga>;
  /** righe dei DDT abbinati che la fattura non riporta: restano a valore provvisorio */
  nonFatturate: RigaDdt[];
}

const perData = (a: RigaDdt, b: RigaDdt) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id);

/**
 * Assegna le righe dei DDT abbinati alle righe di merce della fattura.
 * - Riga della fattura che indica un DDT: le righe di quel DDT con lo stesso articolo.
 * - Riga senza DDT indicato: le righe dello stesso articolo in tutti i DDT abbinati, per data; se è l'ultima
 *   riga della fattura per quell'articolo prende tutte quelle rimaste (fattura riepilogativa, es. il pane del mese),
 *   altrimenti quante ne servono per la sua quantità (una riga per DDT senza riferimento).
 * - Vale la fattura: la differenza di quantità va sull'ultima consegna (all'indietro se toglie più di quella riga);
 *   l'importo della riga si divide sulle consegne in proporzione alla quantità, al centesimo.
 */
export function abbinaDdt(righeFattura: RigaFatturaDdt[], righeDdt: RigaDdt[]): AbbinamentoDdt {
  const usate = new Set<string>();
  const coperte = new Map<string, CoperturaRiga>();
  righeFattura.forEach((rf, i) => {
    const libere = righeDdt.filter((d) => !usate.has(d.id) && d.articoloId === rf.articoloId);
    let candidate: RigaDdt[];
    if (rf.ddt_numero && normalizzaNumeroDdt(rf.ddt_numero)) {
      const n = normalizzaNumeroDdt(rf.ddt_numero);
      candidate = libere.filter((d) => normalizzaNumeroDdt(d.numero_ddt) === n).sort(perData);
    } else {
      const ordinate = libere.sort(perData);
      const altre = righeFattura.slice(i + 1).some((x) => x.articoloId === rf.articoloId && !x.ddt_numero);
      if (!altre) candidate = ordinate;
      else {
        candidate = [];
        let somma = new Big(0);
        for (const d of ordinate) {
          if (candidate.length && somma.gte(rf.quantita)) break;
          candidate.push(d);
          somma = somma.plus(d.quantita);
        }
      }
    }
    if (candidate.length === 0) return;
    candidate.forEach((d) => usate.add(d.id));
    const quantitaDdt = candidate.reduce((s, d) => s.plus(d.quantita), new Big(0));
    const nuove = candidate.map((d) => d.quantita);
    let delta = rf.quantita.minus(quantitaDdt);
    if (delta.gt(0)) nuove[nuove.length - 1] = nuove[nuove.length - 1].plus(delta);
    for (let j = nuove.length - 1; delta.lt(0) && j >= 0; j--) {
      const tolta = delta.abs().gt(nuove[j]) ? nuove[j] : delta.abs();
      nuove[j] = nuove[j].minus(tolta);
      delta = delta.plus(tolta);
    }
    const importi = rf.quantita.gt(0)
      ? ripartisciAlCentesimo(nuove.map((q) => rf.importo.times(q).div(rf.quantita)))
      : nuove.map(() => new Big(0));
    coperte.set(rf.id, {
      righe: candidate.map((d, j) => ({ id: d.id, rigaFatturaId: rf.id, quantita: nuove[j].toFixed(), importo: importi[j].toFixed(2) })),
      quantitaDdt,
      anomalia: !quantitaDdt.eq(rf.quantita),
    });
  });
  return { coperte, nonFatturate: righeDdt.filter((d) => !usate.has(d.id)).sort(perData) };
}

/** Ultimo giorno entro cui la fattura di un DDT deve arrivare: la fine del mese successivo alla data del DDT. */
export function scadenzaFatturaDdt(dataDdt: string): string {
  const [a, m] = dataDdt.split('-').map(Number);
  return new Date(Date.UTC(a, m + 1, 0)).toISOString().slice(0, 10);
}

/** DDT senza fattura oltre la fine del mese successivo (decisione del 20/10/2026). */
export function ddtInRitardo<T extends { data: string }>(aperti: T[], oggi: string): T[] {
  return aperti.filter((d) => scadenzaFatturaDdt(d.data) < oggi);
}
