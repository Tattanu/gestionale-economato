// Voci nuove dei menu a tendina create al volo (decisione del 16/10/2026):
// una voce uguale a una esistente (senza contare maiuscole, accenti, spazi e
// punteggiatura) è bloccata; una voce simile dà solo un avviso «forse cercavi…».

/** Forma di confronto: minuscole, senza accenti, solo lettere e cifre. */
export function normalizzaVoce(testo: string): string {
  return testo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Testo pulito da salvare: spazi doppi tolti; le unità di misura in maiuscolo. */
export function pulisciVoce(testo: string, maiuscolo = false): string {
  const t = testo.trim().replace(/\s+/g, ' ');
  return maiuscolo ? t.toUpperCase() : t;
}

function distanza(a: string, b: string): number {
  const riga = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = riga[0];
    riga[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const sopra = riga[j];
      riga[j] = Math.min(riga[j] + 1, riga[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = sopra;
    }
  }
  return riga[b.length];
}

/** Due voci diverse ma probabilmente la stessa cosa (singolare/plurale, una lettera sbagliata, una dentro l'altra). */
function simile(a: string, b: string): boolean {
  const corta = a.length <= b.length ? a : b;
  const lunga = corta === a ? b : a;
  if (corta.length >= 3 && lunga.includes(corta)) return true;
  if (corta.length >= 4 && corta.slice(0, -1) === lunga.slice(0, -1) && lunga.length === corta.length) return true;
  const soglia = corta.length >= 7 ? 2 : corta.length >= 4 ? 1 : 0;
  return soglia > 0 && distanza(a, b) <= soglia;
}

export type Confronto = { uguale: string | null; simili: string[] };

/** Confronta una voce nuova con quelle esistenti. */
export function confrontaVoce(nuova: string, esistenti: string[]): Confronto {
  const n = normalizzaVoce(nuova);
  if (!n) return { uguale: null, simili: [] };
  let uguale: string | null = null;
  const simili: string[] = [];
  for (const e of esistenti) {
    const x = normalizzaVoce(e);
    if (!x) continue;
    if (x === n) uguale ??= e;
    else if (simile(n, x)) simili.push(e);
  }
  return { uguale, simili };
}

/** Valore interno di un tipo di reparto nuovo (es. «Bar piscina» → bar_piscina), diverso da quelli esistenti. */
export function valoreDaEtichetta(etichetta: string, esistenti: string[]): string {
  const base =
    etichetta
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'tipo';
  const usati = new Set(esistenti);
  if (!usati.has(base)) return base;
  let i = 2;
  while (usati.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}
