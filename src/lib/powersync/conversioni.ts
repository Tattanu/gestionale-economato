// Colonne booleane dello schema (vedi schema.ts).
export const COLONNE_BOOLEANE = new Set([
  'attivo',
  'tutte_le_strutture',
  'materiale_consumo',
  'fefo',
  'nel_costo_pasto',
  'annullato',
  'annullata',
  'fuori_soglia',
  'anomalia_vista',
  'anomalia_quantita',
  'da_ddt',
  // Fase 5b
  'scrive_ricette',
  'in_casa',
  // Fase 5c
  'solo_semilavorato',
]);

// Colonne calcolate dal server, per tabella: il dispositivo non le invia mai.
// (Solo per le tabelle indicate: il «numero» di una fattura, per esempio, viene dal file e va inviato.)
export const COLONNE_SOLO_SERVER: Record<string, Set<string>> = {
  documenti: new Set(['numero', 'anno']),
  righe_documento: new Set(['quantita_uscita']),
  // Fase 5b: le mette il server (chiusura del ricettario)
  ricettari: new Set(['chiuso_il', 'chiuso_da']),
  // Fase 5c-3: codice fisso del piatto
  ricette: new Set(['codice']),
};

// Converte una riga locale (SQLite) nel formato atteso da Supabase:
// i booleani in SQLite sono 1/0, in Postgres true/false.
export function versoSupabase(tabella: string, dati: Record<string, unknown>): Record<string, unknown> {
  const soloServer = COLONNE_SOLO_SERVER[tabella];
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(dati)) {
    if (soloServer?.has(k)) continue;
    out[k] = COLONNE_BOOLEANE.has(k) && v !== null && v !== undefined ? Boolean(Number(v)) : v;
  }
  return out;
}
