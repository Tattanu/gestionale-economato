import { Big } from '../decimale';

// Sistemazione delle differenze d'inventario (scelte dell'utente del 06/12/2026). Funzioni pure, provate in tests/unit.
// - Eccedenza (c'è più merce del previsto): con «Conferma» cala l'ultimo spostamento dell'articolo verso un reparto
//   prima dell'ora dell'inventario; se non basta, quello prima, e così via fino all'inventario precedente. Quello che
//   avanza entra all'ultimo costo e riduce le perdite, come prima.
// - Ammanco (manca merce): voce per voce si sceglie se aggiungerlo a uno spostamento già fatto, a uno scarico nuovo
//   verso un reparto (alla stessa ora dell'inventario, un attimo prima) oppure lasciarlo su «Perdite e distruzioni».
// Chi lo fa: economo e magazziniere; la chiusura dell'inventario resta all'economo.

export interface RigaSpostamento {
  id: string;
  /** Quantità in unità di uscita. */
  quantita_uscita: Big;
}

export interface Riduzione {
  id: string;
  /** Quantità nuova in unità di uscita; null = la riga si annulla (tutta la sua merce era in più). */
  nuova: Big | null;
  tolta: Big;
}

/**
 * Riduzioni per togliere un'eccedenza dagli spostamenti, dall'ultimo al primo (le righe arrivano già in quest'ordine).
 * Restituisce anche la parte che non si è potuta togliere (resta come eccedenza).
 */
export function togliEccedenza(eccedenza: Big, righe: RigaSpostamento[]): { riduzioni: Riduzione[]; resto: Big } {
  let resto = eccedenza;
  const riduzioni: Riduzione[] = [];
  for (const r of righe) {
    if (resto.lte(0)) break;
    if (r.quantita_uscita.lte(0)) continue;
    const tolta = resto.lt(r.quantita_uscita) ? resto : r.quantita_uscita;
    const rimane = r.quantita_uscita.minus(tolta);
    riduzioni.push({ id: r.id, nuova: rimane.gt(0) ? rimane : null, tolta });
    resto = resto.minus(tolta);
  }
  return { riduzioni, resto };
}

/** Istante, un millesimo di secondo prima dell'ora dell'inventario, a cui si colloca lo scarico nuovo (ISO). */
export function istantePrima(oraRiferimento: string): string {
  return new Date(new Date(oraRiferimento).getTime() - 1).toISOString();
}

/**
 * Lo spostamento sta tra l'inventario precedente (escluso) e questo (incluso)? Stesso criterio della teorica:
 * giorno del documento, poi ora di riferimento o, se manca, ora di creazione.
 */
export function nellIntervallo(
  doc: { data: string; ora: string },
  inventario: { data: string; ora: string },
  precedente: { data: string; ora: string } | null,
): boolean {
  const t = (x: { data: string; ora: string }) => [x.data, new Date(x.ora).getTime()] as const;
  const [d, o] = t(doc);
  const [di, oi] = t(inventario);
  const prima = d < di || (d === di && o <= oi);
  if (!prima) return false;
  if (!precedente) return true;
  const [dp, op] = t(precedente);
  return d > dp || (d === dp && o > op);
}
