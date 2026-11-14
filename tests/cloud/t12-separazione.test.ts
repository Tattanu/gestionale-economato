// T12 — Separazione tra strutture.
// Un economo della struttura A non può leggere né modificare dati della
// struttura B, nemmeno chiamando direttamente il database.
// Gira sul database di PROVA (serve .env.prova e `npm run prepara-prova`).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
const attivo = Boolean(env?.SUPABASE_URL && env?.SUPABASE_PUBLISHABLE_KEY && env?.PROVA_PASSWORD);

async function accedi(email: string): Promise<SupabaseClient> {
  const c = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await c.auth.signInWithPassword({ email, password: env!.PROVA_PASSWORD });
  if (error) throw new Error(`Accesso ${email}: ${error.message}`);
  return c;
}

const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

describe.skipIf(!attivo)('T12 — separazione tra strutture (database di prova)', () => {
  let economoA: SupabaseClient;
  let magazziniereA: SupabaseClient;
  let controlloreA: SupabaseClient;
  let direzione: SupabaseClient;
  let anonimo: SupabaseClient;
  let idAlfa: string;
  let idBeta: string;
  let repartoBeta: string;

  beforeAll(async () => {
    economoA = await accedi(email('economoAlfa'));
    magazziniereA = await accedi(email('magazziniereAlfa'));
    controlloreA = await accedi(email('controlloreAlfa'));
    direzione = await accedi(email('direzione'));
    anonimo = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
    const { data: s } = await direzione.from('strutture').select('id, codice');
    idAlfa = s!.find((x) => x.codice === 'ALFA')!.id;
    idBeta = s!.find((x) => x.codice === 'BETA')!.id;
    const { data: r } = await direzione.from('reparti').select('id').eq('struttura_id', idBeta).limit(1);
    repartoBeta = r![0].id;
  });

  it('l\'economo A vede solo la struttura A', async () => {
    const { data } = await economoA.from('strutture').select('codice');
    expect(data!.map((x) => x.codice)).toEqual(['ALFA']);
  });

  it('l\'economo A non legge i reparti di B, nemmeno chiedendoli per id', async () => {
    const tutti = await economoA.from('reparti').select('struttura_id');
    expect(tutti.data!.length).toBeGreaterThan(0);
    expect(tutti.data!.every((x) => x.struttura_id === idAlfa)).toBe(true);
    const diretto = await economoA.from('reparti').select('*').eq('id', repartoBeta);
    expect(diretto.data).toEqual([]);
  });

  it('l\'economo A non crea reparti in B', async () => {
    const { error } = await economoA
      .from('reparti')
      .insert({ id: crypto.randomUUID(), struttura_id: idBeta, nome: `Intruso ${Date.now()}`, tipo: 'altro' });
    expect(error?.code).toBe('42501');
  });

  it('l\'economo A non modifica i reparti di B (nessuna riga toccata)', async () => {
    const { data } = await economoA.from('reparti').update({ nome: 'Modificato da A' }).eq('id', repartoBeta).select();
    expect(data).toEqual([]);
    const { data: controllo } = await direzione.from('reparti').select('nome').eq('id', repartoBeta).single();
    expect(controllo!.nome).not.toBe('Modificato da A');
  });

  it('l\'economo A non può spostare la propria struttura in B né assegnarsi B', async () => {
    const { error } = await economoA
      .from('utenti_strutture')
      .insert({ utente_id: (await economoA.auth.getUser()).data.user!.id, struttura_id: idBeta });
    expect(error?.code).toBe('42501');
  });

  it('nessuno può cancellare: nemmeno l\'economo sulla propria struttura', async () => {
    const { data: r } = await economoA.from('reparti').select('id').limit(1);
    const { error } = await economoA.from('reparti').delete().eq('id', r![0].id);
    expect(error).not.toBeNull();
    const { data: ancora } = await economoA.from('reparti').select('id').eq('id', r![0].id);
    expect(ancora!.length).toBe(1);
  });

  // Dal 19/10/2026 (migrazione 12) la scheda articolo la modifica anche l'economo. Si riscrive lo stesso valore:
  // il permesso si vede dalla riga restituita, senza cambiare i dati.
  it('l\'economo modifica la scheda articolo', async () => {
    const { data: art } = await direzione.from('articoli').select('id, descrizione').limit(1);
    const { data, error } = await economoA.from('articoli').update({ descrizione: art![0].descrizione }).eq('id', art![0].id).select('id');
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  // Dalla Fase 3b il magazziniere CREA articoli (dalle fatture, decisione 14/10/2026: provato in t12-fatture);
  // l'anagrafica esistente la modificano amministratore ed economo.
  it('il magazziniere non modifica l\'anagrafica articoli e non crea reparti', async () => {
    const { data: art } = await direzione.from('articoli').select('id, descrizione').limit(1);
    await magazziniereA.from('articoli').update({ descrizione: 'Modificato dal magazziniere' }).eq('id', art![0].id);
    const { data: dopo } = await direzione.from('articoli').select('descrizione').eq('id', art![0].id).single();
    expect(dopo!.descrizione).toBe(art![0].descrizione);
    const r = await magazziniereA
      .from('reparti')
      .insert({ id: crypto.randomUUID(), struttura_id: idAlfa, nome: `Mag ${Date.now()}`, tipo: 'altro' });
    expect(r.error?.code).toBe('42501');
  });

  it('il controllore vede solo le strutture assegnate e non scrive', async () => {
    const { data } = await controlloreA.from('strutture').select('codice');
    expect(data!.map((x) => x.codice)).toEqual(['ALFA']);
    const { data: mod } = await controlloreA.from('strutture').update({ nome: 'X' }).eq('id', idAlfa).select();
    expect(mod).toEqual([]);
  });

  it('la direzione vede tutte le strutture', async () => {
    const { data } = await direzione.from('strutture').select('codice').order('codice');
    expect(data!.map((x) => x.codice)).toEqual(expect.arrayContaining(['ALFA', 'BETA']));
  });

  it('senza accesso non si legge nulla', async () => {
    const { data } = await anonimo.from('articoli').select('id').limit(1);
    expect(data ?? []).toEqual([]);
  });
});
