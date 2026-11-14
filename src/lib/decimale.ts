import Big from 'big.js';

// Tutti i calcoli su importi e quantità passano da qui: mai numeri a virgola
// mobile. I valori viaggiano come stringhe ("1234.56") tra database e app.

Big.RM = Big.roundHalfUp; // arrotondamento commerciale: 0,005 → 0,01
Big.DP = 10;

export type Decimale = Big;

/**
 * Legge un valore che arriva dal database: il punto è SEMPRE il separatore
 * decimale ("2.500" = due virgola cinque, mai duemilacinquecento).
 */
export function daDatabase(testo: string | number | null | undefined): Big | null {
  if (testo === null || testo === undefined) return null;
  const t = String(testo).trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return new Big(t);
}

/**
 * Legge un numero scritto dall'utente all'italiana: "1.234,56", "5,5",
 * "1.000" (= mille). Da usare solo per ciò che si digita.
 */
export function leggiInput(testo: string | null | undefined): Big | null {
  if (testo === null || testo === undefined) return null;
  let t = testo.trim().replace(/\s|€/g, '');
  if (t === '') return null;
  if (t.includes(',')) {
    // formato italiano: il punto separa le migliaia, la virgola i decimali
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) {
    // "1.234" senza virgola: separatore delle migliaia
    t = t.replace(/\./g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return new Big(t);
}

/** Arrotonda al centesimo (importi). */
export function alCentesimo(v: Big): Big {
  return v.round(2, Big.roundHalfUp);
}

/** Stringa per il database, senza perdita di precisione. */
export function perDatabase(v: Big, decimali?: number): string {
  // toFixed: mai notazione esponenziale ("1e-7") verso il database
  return decimali === undefined ? v.toFixed() : v.toFixed(decimali);
}

export { Big };
