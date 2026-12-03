import { Big, daDatabase } from '../decimale';

// Storia di un articolo in una struttura: ogni riga di documento che lo muove, in ordine di data,
// con la giacenza progressiva dopo ogni movimento. Calcolata sul dispositivo con i dati sincronizzati.

export interface RigaStoriaDb {
  riga_id: string;
  documento_id: string;
  tipo: string;
  numero: number | null;
  anno: number | null;
  data: string;
  documento_annullato: number;
  riga_annullata: number;
  reparto: string | null;
  ricevuto_da: string | null;
  destinazione: string | null;
  quantita: string;
  unita: string;
  quantita_uscita: string | null;
  /** carichi: importo della riga */
  importo: string | null;
  /** uscite: valore calcolato dal server */
  valore_server: string | null;
  /** inventario (Fase 4b): quantità della rettifica dal server, positiva = ammanco */
  q_rettifica?: string | null;
  provvisorio: number | null;
  lotto: string | null;
  scadenza: string | null;
  creato_il: string;
}

export interface Movimento extends RigaStoriaDb {
  annullato: boolean;
  entrata: boolean;
  /** quantità in unità di uscita, positiva */
  q: Big;
  /** valore del movimento (null se non ancora calcolato) */
  valore: Big | null;
  /** giacenza dopo il movimento (null per i movimenti annullati, che non contano) */
  saldo: Big | null;
}

export const TIPI_ENTRATA = new Set(['carico_manuale', 'giacenza_iniziale', 'carico_fattura', 'carico_ddt', 'reso_reparto']);

export function costruisciStoria(righe: RigaStoriaDb[]): Movimento[] {
  const ordinate = [...righe].sort((a, b) =>
    a.data !== b.data ? (a.data < b.data ? -1 : 1) : a.creato_il < b.creato_il ? -1 : a.creato_il > b.creato_il ? 1 : 0,
  );
  let saldo = new Big(0);
  return ordinate.map((r) => {
    // inventario (Fase 4b): conta la rettifica (eccedenza = entrata, ammanco = uscita), non la quantità contata
    const inventario = r.tipo === 'inventario';
    const rettifica = inventario ? (daDatabase(r.q_rettifica ?? null) ?? new Big(0)) : null;
    const entrata = rettifica ? rettifica.lt(0) : TIPI_ENTRATA.has(r.tipo);
    const annullato = Boolean(r.documento_annullato || r.riga_annullata);
    const q = rettifica ? rettifica.abs() : (daDatabase(r.quantita_uscita) ?? daDatabase(r.quantita) ?? new Big(0)).abs();
    // reso dal reparto (Fase 4a): il valore che rientra, calcolato dal server (lì è speso negativo)
    const valore = r.tipo === 'reso_reparto' || inventario ? (daDatabase(r.valore_server)?.abs() ?? null) : daDatabase(entrata ? r.importo : r.valore_server);
    if (!annullato) saldo = entrata ? saldo.plus(q) : saldo.minus(q);
    return { ...r, annullato, entrata, q, valore, saldo: annullato ? null : saldo };
  });
}

export interface Riepilogo {
  chiave: string;
  volte: number;
  quantita: Big;
  valore: Big;
}

/** Somma i movimenti validi per una chiave (es. reparto o destinazione). */
export function riepiloga(movimenti: Movimento[], chiave: (m: Movimento) => string): Riepilogo[] {
  const m = new Map<string, Riepilogo>();
  for (const x of movimenti) {
    if (x.annullato) continue;
    const k = chiave(x);
    const r = m.get(k) ?? { chiave: k, volte: 0, quantita: new Big(0), valore: new Big(0) };
    r.volte++;
    r.quantita = r.quantita.plus(x.q);
    r.valore = r.valore.plus(x.valore ?? 0);
    m.set(k, r);
  }
  return [...m.values()];
}
