import { Big, daDatabase } from '../decimale';

// Consumo reale dei reparti (Fase 4c, decisioni del 03/12/2026). L'inventario di reparto è facoltativo e solo
// informativo: senza inventario tutto il trasferito è consumato. Fra due momenti:
//   consumo = merce contata all'inizio + trasferito − resi − merce contata alla fine
// dove la merce contata in un momento è quella dell'ultimo inventario di reparto chiuso fino a quel momento
// (nessun inventario, o articolo non contato = zero). Trasferito e resi al valore FIFO/FEFO del server (quello del
// budget); merce contata all'ultimo costo d'acquisto del momento in cui è stata scritta.

export interface ConteggioReparto {
  articolo_id: string;
  /** quantità contata in unità di uscita */
  quantita: string;
  /** valore calcolato dal server (null = non ancora sincronizzato) */
  importo: string | null;
  ultimo_costo: string | null;
}

export interface MovimentoReparto {
  articolo_id: string;
  tipo: string; // 'spostamento' | 'reso_reparto'
  /** quantità in unità di uscita, sempre positiva */
  quantita: string;
  /** valorizzazione del server (per il reso è negativa); null = non ancora calcolata */
  importo: string | null;
  ultimo_costo: string | null;
}

export interface Valore {
  q: Big;
  v: Big;
}

export interface ConsumoArticolo {
  iniziale: Valore;
  trasferito: Valore;
  resi: Valore;
  finale: Valore;
  /** iniziale + trasferito − resi − finale */
  consumo: Valore;
  /** qualche valore è stimato all'ultimo costo (dati non ancora calcolati dal server) */
  stima: boolean;
}

const zero = (): Valore => ({ q: new Big(0), v: new Big(0) });

/** Valore di una riga: quello del server se c'è, altrimenti quantità × ultimo costo (stima). */
function valoreRiga(quantita: string, importo: string | null, ultimoCosto: string | null): { q: Big; v: Big; stima: boolean } {
  const q = (daDatabase(quantita) ?? new Big(0)).abs();
  const imp = daDatabase(importo);
  if (imp) return { q, v: imp.abs(), stima: false };
  return { q, v: q.times(daDatabase(ultimoCosto) ?? 0).round(2, Big.roundHalfUp), stima: true };
}

export function consumoReparto(
  iniziale: ConteggioReparto[],
  movimenti: MovimentoReparto[],
  finale: ConteggioReparto[],
): Map<string, ConsumoArticolo> {
  const m = new Map<string, ConsumoArticolo & { _stima: boolean }>();
  const voce = (id: string) => {
    let x = m.get(id);
    if (!x) {
      x = { iniziale: zero(), trasferito: zero(), resi: zero(), finale: zero(), consumo: zero(), stima: false, _stima: false };
      m.set(id, x);
    }
    return x;
  };
  const somma = (dove: Valore, r: { q: Big; v: Big }) => {
    dove.q = dove.q.plus(r.q);
    dove.v = dove.v.plus(r.v);
  };
  for (const c of iniziale) {
    const r = valoreRiga(c.quantita, c.importo, c.ultimo_costo);
    const x = voce(c.articolo_id);
    somma(x.iniziale, r);
    x.stima ||= r.stima;
  }
  for (const c of finale) {
    const r = valoreRiga(c.quantita, c.importo, c.ultimo_costo);
    const x = voce(c.articolo_id);
    somma(x.finale, r);
    x.stima ||= r.stima;
  }
  for (const mv of movimenti) {
    const r = valoreRiga(mv.quantita, mv.importo, mv.ultimo_costo);
    const x = voce(mv.articolo_id);
    somma(mv.tipo === 'reso_reparto' ? x.resi : x.trasferito, r);
    x.stima ||= r.stima;
  }
  const out = new Map<string, ConsumoArticolo>();
  for (const [id, { _stima: _, ...x }] of m) {
    x.consumo = {
      q: x.iniziale.q.plus(x.trasferito.q).minus(x.resi.q).minus(x.finale.q),
      v: x.iniziale.v.plus(x.trasferito.v).minus(x.resi.v).minus(x.finale.v),
    };
    out.set(id, x);
  }
  return out;
}

export interface InventarioChiuso {
  id: string;
  reparto_id: string;
  data: string;
  ora_riferimento: string;
}

/**
 * Inventari che valgono per un periodo dal–al (date AAAA-MM-GG): per ogni reparto l'ultimo chiuso prima di «dal»
 * (inizio) e l'ultimo chiuso fino ad «al» compreso (fine; può essere lo stesso dell'inizio: niente inventari nel
 * periodo = tutto il trasferito è consumato).
 */
export function inventariDelPeriodo(inventari: InventarioChiuso[], dal: string, al: string) {
  const ordinati = [...inventari].sort((a, b) => (a.data + a.ora_riferimento).localeCompare(b.data + b.ora_riferimento));
  const out = new Map<string, { inizio: InventarioChiuso | null; fine: InventarioChiuso | null }>();
  for (const i of ordinati) {
    const x = out.get(i.reparto_id) ?? { inizio: null, fine: null };
    if (i.data < dal) x.inizio = i;
    if (i.data <= al) x.fine = i;
    out.set(i.reparto_id, x);
  }
  return out;
}
