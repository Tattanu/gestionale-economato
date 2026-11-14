// Conta le righe delle tabelle principali del database di PROVA.
// Uso:  node scripts/verifica-db.mjs
import { createClient } from '@supabase/supabase-js';
import { leggiEnvProva, richiedi } from './env-prova.mjs';

const env = leggiEnvProva();
const s = createClient(richiedi(env, 'SUPABASE_URL'), richiedi(env, 'SUPABASE_SECRET_KEY'), {
  auth: { persistSession: false },
});
const TABELLE = [
  'strutture', 'utenti', 'reparti', 'categorie', 'articoli', 'tipi_budget', 'stagioni', 'importi_budget',
  'presenze', 'documenti', 'righe_documento', 'valorizzazioni', 'giacenze', 'registro_modifiche',
];
for (const t of TABELLE) {
  const { count, error } = await s.from(t).select('*', { count: 'exact', head: true });
  console.log(t.padEnd(20), error ? `ERRORE ${error.message}` : count);
}
