// Parametri di collegamento, letti dal file .env.local (mai scritti nel codice).
// La chiave "publishable" di Supabase è pubblica per natura: la sicurezza
// sta nelle regole RLS del database, non nella chiave.

function richiesto(nome: string, valore: string | undefined): string {
  if (!valore) {
    throw new Error(`Manca ${nome} nel file .env.local (vedi README).`);
  }
  return valore;
}

export const config = {
  supabaseUrl: richiesto('VITE_SUPABASE_URL', import.meta.env.VITE_SUPABASE_URL),
  supabaseKey: richiesto(
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  ),
  powersyncUrl: richiesto('VITE_POWERSYNC_URL', import.meta.env.VITE_POWERSYNC_URL),
};
