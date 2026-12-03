// T12 esteso all'autonomia del magazziniere (16/10/2026, migrazioni 8 e 9): presenze e giacenza iniziale
// sì, carico manuale no; il controllore resta in sola lettura. Nomi dei colleghi: niente email.
// Dati: la giacenza iniziale di prova nasce già annullata (resta nello storico, non conta);
// le presenze si riscrivono con gli stessi valori.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
const credenziali = Boolean(env?.SUPABASE_URL && env?.SUPABASE_PUBLISHABLE_KEY && env?.PROVA_PASSWORD && env?.SUPABASE_SECRET_KEY);
const servizio = credenziali ? createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }) : null;
const migrazione9 = servizio
  ? ((await servizio.rpc('scrivo_documento', { s: '00000000-0000-0000-0000-000000000000', t: 'giacenza_iniziale' })).error === null)
  : false;

async function accedi(email: string): Promise<SupabaseClient> {
  const c = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: env!.PROVA_PASSWORD });
  if (error) throw new Error(`Accesso ${email}: ${error.message}`);
  return c;
}
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

describe.skipIf(!migrazione9)('T12 — autonomia del magazziniere (database di prova, migrazioni 8 e 9)', () => {
  let magazziniere: SupabaseClient;
  let controllore: SupabaseClient;
  let idAlfa: string;

  beforeAll(async () => {
    [magazziniere, controllore] = await Promise.all([accedi(email('magazziniereAlfa')), accedi(email('controlloreAlfa'))]);
    const { data } = await servizio!.from('strutture').select('id').eq('codice', 'ALFA');
    idAlfa = data![0].id;
  });

  it('il magazziniere corregge le presenze della sua struttura; il controllore no', async () => {
    const { data } = await servizio!.from('presenze').select('id, colazione').eq('struttura_id', idAlfa).order('data', { ascending: false }).limit(1);
    const p = data![0];
    const { data: mod, error } = await magazziniere.from('presenze').update({ colazione: p.colazione }).eq('id', p.id).select('id');
    expect(error).toBeNull();
    expect(mod).toHaveLength(1);
    const { data: niente } = await controllore.from('presenze').update({ colazione: p.colazione }).eq('id', p.id).select('id');
    expect(niente ?? []).toHaveLength(0);
  });

  it('il magazziniere crea una giacenza iniziale, non un carico manuale', async () => {
    const doc = (tipo: string) => ({
      id: crypto.randomUUID(), struttura_id: idAlfa, tipo, data: '2026-10-16', annullato: true,
      motivo_annullo: 'Prova automatica dei permessi (T12): non conta', note: 'T12 autonomia',
    });
    expect((await magazziniere.from('documenti').insert(doc('giacenza_iniziale'))).error).toBeNull();
    expect((await magazziniere.from('documenti').insert(doc('carico_manuale'))).error?.code).toBe('42501');
    expect((await controllore.from('documenti').insert(doc('giacenza_iniziale'))).error?.code).toBe('42501');
  });

  it('inventario: il magazziniere lo apre e lo conta, ma non lo chiude né lo riapre (Fase 4b)', async () => {
    const economo = await accedi(email('economoAlfa'));
    const doc = { id: crypto.randomUUID(), struttura_id: idAlfa, tipo: 'inventario', ora_riferimento: '2026-10-16T08:00:00Z',
      annullato: true, motivo_annullo: 'Prova automatica dei permessi (T12): non conta', note: 'T12 inventario' };
    if ((await servizio!.from('documenti').select('stato').limit(1)).error) return; // migrazione 18 non applicata
    expect((await magazziniere.from('documenti').insert({ ...doc, id: crypto.randomUUID(), stato: 'chiuso' })).error?.code).toBe('42501');
    expect((await magazziniere.from('documenti').insert(doc)).error).toBeNull();
    expect((await magazziniere.from('documenti').update({ stato: 'chiuso' }).eq('id', doc.id)).error?.code).toBe('42501');
    expect((await economo.from('documenti').update({ stato: 'chiuso' }).eq('id', doc.id)).error).toBeNull();
    expect((await magazziniere.from('documenti').update({ stato: 'aperto' }).eq('id', doc.id)).error?.code).toBe('42501');
    expect((await servizio!.from('documenti').select('stato').eq('id', doc.id).single()).data!.stato).toBe('chiuso');
  });

  it('inventario di reparto: il magazziniere lo apre e lo chiude da solo (Fase 4c)', async () => {
    if ((await servizio!.from('documenti').select('stato').limit(1)).error) return;
    const { data: reparto } = await servizio!.from('reparti').select('id').eq('struttura_id', idAlfa).limit(1).single();
    const doc = { id: crypto.randomUUID(), struttura_id: idAlfa, tipo: 'inventario_reparto', reparto_id: reparto!.id,
      ora_riferimento: '2026-10-16T08:00:00Z', annullato: true, motivo_annullo: 'Prova automatica dei permessi (T12): non conta', note: 'T12 inventario reparto' };
    const r = await magazziniere.from('documenti').insert(doc);
    if (r.error?.message.includes('documenti_tipo_check')) return; // migrazione 20 non applicata
    expect(r.error).toBeNull();
    expect((await magazziniere.from('documenti').update({ stato: 'chiuso' }).eq('id', doc.id)).error).toBeNull();
    expect((await magazziniere.from('documenti').update({ stato: 'aperto' }).eq('id', doc.id)).error).toBeNull();
    expect((await controllore.from('documenti').insert({ ...doc, id: crypto.randomUUID() })).error?.code).toBe('42501');
  });

  it('i colleghi si vedono solo con nome e ruolo (l\'email non scende sui dispositivi)', async () => {
    const regole = await import('node:fs').then((fs) => fs.readFileSync('powersync/sync-streams.yaml', 'utf8'));
    const riga = regole.split('\n').find((r) => r.includes('AS colleghi'))!;
    expect(riga).toContain('SELECT id, nome, ruolo, attivo FROM utenti AS colleghi');
    expect(riga).not.toContain('email');
  });
});
