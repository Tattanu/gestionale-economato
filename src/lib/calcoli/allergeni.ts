import { ALLERGENI } from '../dominio';

// Fase 5a — allergeni dei prodotti e degli ingredienti (decisioni del 03/12/2026, docs/piano-fase-5.md).
// Un prodotto senza verifica è «da verificare»: non vuol dire «senza allergeni».

export interface ProdottoAllergeni {
  allergeni: string | null;
  allergeni_verificati_il: string | null;
}

/** Codici degli allergeni di un prodotto, nell'ordine dell'Allegato II. */
export function leggiAllergeni(testo: string | null | undefined): string[] {
  const presenti = new Set((testo ?? '').split(',').map((x) => x.trim()).filter(Boolean));
  return ALLERGENI.map((a) => a.codice).filter((c) => presenti.has(c));
}

/** Testo da salvare: codici nell'ordine dell'Allegato II, '' se nessuno. */
export function scriviAllergeni(codici: Iterable<string>): string {
  return leggiAllergeni([...codici].join(',')).join(',');
}

export function verificato(p: ProdottoAllergeni): boolean {
  return !!p.allergeni_verificati_il && p.allergeni !== null;
}

export interface AllergeniInsieme {
  /** allergeni dei prodotti verificati, uniti */
  allergeni: string[];
  /** quanti prodotti non sono ancora verificati (i loro allergeni non sono noti) */
  daVerificare: number;
  prodotti: number;
}

/**
 * Allergeni di un ingrediente (o di un piatto) dai suoi prodotti: l'unione degli allergeni dei prodotti verificati.
 * Se anche un solo prodotto è da verificare, l'insieme è da verificare.
 */
export function unisciAllergeni(prodotti: ProdottoAllergeni[]): AllergeniInsieme {
  const tutti = new Set<string>();
  let daVerificare = 0;
  for (const p of prodotti) {
    if (!verificato(p)) {
      daVerificare++;
      continue;
    }
    for (const c of leggiAllergeni(p.allergeni)) tutti.add(c);
  }
  return { allergeni: leggiAllergeni([...tutti].join(',')), daVerificare, prodotti: prodotti.length };
}
