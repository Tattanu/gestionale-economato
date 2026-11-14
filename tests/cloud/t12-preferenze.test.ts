// T12 esteso alle preferenze dell'interfaccia (16/10/2026, migrazione 7): ognuno legge e scrive
// solo la propria disposizione delle colonne; utente e tabella non cambiano; niente cancellazioni.
// Una sola riga fissa per utente di prova (riscritta a ogni giro): nessun dato nuovo.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
const credenziali = Boolean(env?.SUPABASE_URL && env?.SUPABASE_PUBLISHABLE_KEY && env?.PROVA_PASSWORD && env?.SUPABASE_SECRET_KEY);
const servizio = credenziali ? createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }) : null;
const migrazione7 = servizio ? !(await servizio.from('preferenze_utente').select('id').limit(1)).error : false;

async function accedi(email: string): Promise<{ c: SupabaseClient; id: string }> {
  const c = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password: env!.PROVA_PASSWORD });
  if (error) throw new Error(`Accesso ${email}: ${error.message}`);
  return { c, id: data.user.id };
}
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const TABELLA = 'Test preferenze';

describe.skipIf(!migrazione7)('T12 — preferenze dell\'interfaccia per utente (database di prova, migrazione 7)', () => {
  let a: { c: SupabaseClient; id: string };
  let b: { c: SupabaseClient; id: string };

  beforeAll(async () => {
    [a, b] = await Promise.all([accedi(email('economoAlfa')), accedi(email('magazziniereAlfa'))]);
  });

  it('ognuno salva la propria disposizione e la ritrova', async () => {
    const valore = JSON.stringify({ ordine: { chiave: 'data', verso: 'desc' }, giro: Date.now() });
    for (const u of [a, b]) {
      const { error } = await u.c.from('preferenze_utente').upsert({ id: `${u.id}:${TABELLA}`, utente_id: u.id, tabella: TABELLA, valore });
      expect(error).toBeNull();
    }
    const { data } = await a.c.from('preferenze_utente').select('valore').eq('id', `${a.id}:${TABELLA}`);
    expect(data?.[0]?.valore).toBe(valore);
  });

  it('nessuno vede le preferenze degli altri', async () => {
    const { data } = await a.c.from('preferenze_utente').select('utente_id');
    expect((data ?? []).every((r) => r.utente_id === a.id)).toBe(true);
    const { data: altrui } = await a.c.from('preferenze_utente').select('id').eq('utente_id', b.id);
    expect(altrui ?? []).toHaveLength(0);
  });

  it('nessuno scrive le preferenze di un altro', async () => {
    const r = await a.c.from('preferenze_utente').insert({ id: `${b.id}:Altra`, utente_id: b.id, tabella: 'Altra', valore: '{}' });
    expect(r.error?.code).toBe('42501');
    const { data: mod } = await a.c.from('preferenze_utente').update({ valore: '{"rovinato":true}' }).eq('id', `${b.id}:${TABELLA}`).select('id');
    expect(mod ?? []).toHaveLength(0);
  });

  it('id coerente con utente e tabella; utente non modificabile; niente cancellazioni', async () => {
    const r = await a.c.from('preferenze_utente').insert({ id: `${a.id}:Sbagliata`, utente_id: a.id, tabella: 'Altra', valore: '{}' });
    expect(r.error?.code).toBe('23514');
    await a.c.from('preferenze_utente').update({ utente_id: b.id }).eq('id', `${a.id}:${TABELLA}`);
    await a.c.from('preferenze_utente').delete().eq('id', `${a.id}:${TABELLA}`);
    const { data } = await servizio!.from('preferenze_utente').select('utente_id').eq('id', `${a.id}:${TABELLA}`);
    expect(data?.[0]?.utente_id).toBe(a.id);
  });
});
