// T12 esteso alle voci dei menu a tendina create al volo (16/10/2026, migrazione 6):
// categorie e unità di misura le creano amministratore, economo e magazziniere;
// tipi di reparto solo amministratore ed economo; doppioni bloccati senza contare
// maiuscole e spazi; niente cancellazioni; le modifica solo l'amministratore.
// Non lascia dati nuovi: le voci di prova fisse si creano una volta sola; i permessi
// si provano tentando un doppione (permesso = «esiste già», 23505; vietato = 42501).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
const credenziali = Boolean(env?.SUPABASE_URL && env?.SUPABASE_PUBLISHABLE_KEY && env?.PROVA_PASSWORD && env?.SUPABASE_SECRET_KEY);
const servizio = credenziali ? createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }) : null;
const migrazione6 = servizio ? !(await servizio.from('unita_misura').select('id').limit(1)).error : false;

async function accedi(email: string): Promise<SupabaseClient> {
  const c = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: env!.PROVA_PASSWORD });
  if (error) throw new Error(`Accesso ${email}: ${error.message}`);
  return c;
}
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

const CATEGORIA = 'Categoria dei test';
const SIGLA = 'TST';
const TIPO = { valore: 'tipo_dei_test', etichetta: 'Tipo dei test' };

async function assicura(tabella: string, campo: string, valore: string, dati: Record<string, unknown>): Promise<string> {
  const { data } = await servizio!.from(tabella).select('id, attivo').eq(campo, valore);
  if (data?.length) {
    if (data[0].attivo) await servizio!.from(tabella).update({ attivo: false }).eq('id', data[0].id);
    return data[0].id;
  }
  // disattivate: non compaiono nei menu, ma contano per il blocco dei doppioni
  const { data: nuova, error } = await servizio!.from(tabella).insert({ ...dati, attivo: false }).select('id');
  if (error) throw new Error(`${tabella}: ${error.message}`);
  return nuova![0].id;
}

describe.skipIf(!migrazione6)('T12 — voci dei menu create al volo (database di prova, migrazione 6)', () => {
  let economoA: SupabaseClient;
  let magazziniereA: SupabaseClient;
  let controlloreA: SupabaseClient;
  let direzione: SupabaseClient;
  let idCategoria: string;
  let idUnita: string;

  beforeAll(async () => {
    [economoA, magazziniereA, controlloreA, direzione] = await Promise.all(
      ['economoAlfa', 'magazziniereAlfa', 'controlloreAlfa', 'direzione'].map((k) => accedi(email(k))),
    );
    idCategoria = await assicura('categorie', 'nome', CATEGORIA, { nome: CATEGORIA });
    idUnita = await assicura('unita_misura', 'sigla', SIGLA, { sigla: SIGLA });
    await assicura('tipi_reparto', 'valore', TIPO.valore, TIPO);
  });

  it('categorie: economo e magazziniere possono crearle, il doppione (maiuscole e spazi diversi) è bloccato', async () => {
    for (const c of [economoA, magazziniereA]) {
      const r = await c.from('categorie').insert({ id: crypto.randomUUID(), nome: '  categoria DEI TEST ' });
      expect(r.error?.code).toBe('23505');
    }
  });

  it('categorie: controllore e direzione non le creano', async () => {
    for (const c of [controlloreA, direzione]) {
      const r = await c.from('categorie').insert({ id: crypto.randomUUID(), nome: `Vietata ${Date.now()}` });
      expect(r.error?.code).toBe('42501');
    }
  });

  it('unità di misura: le vedono tutti; economo e magazziniere le creano; doppione bloccato; sempre in maiuscolo', async () => {
    const { data } = await controlloreA.from('unita_misura').select('sigla').eq('sigla', 'KG');
    expect(data).toHaveLength(1);
    for (const c of [economoA, magazziniereA]) {
      expect((await c.from('unita_misura').insert({ id: crypto.randomUUID(), sigla: SIGLA })).error?.code).toBe('23505');
    }
    expect((await economoA.from('unita_misura').insert({ id: crypto.randomUUID(), sigla: 'tst' })).error?.code).toBe('23514');
    expect((await controlloreA.from('unita_misura').insert({ id: crypto.randomUUID(), sigla: 'ZZQ' })).error?.code).toBe('42501');
  });

  it('tipi di reparto: l\'economo li crea (doppione bloccato), il magazziniere no', async () => {
    expect((await economoA.from('tipi_reparto').insert({ id: crypto.randomUUID(), valore: 'altro_valore_test', etichetta: 'TIPO DEI TEST' })).error?.code).toBe('23505');
    expect((await magazziniereA.from('tipi_reparto').insert({ id: crypto.randomUUID(), valore: `vietato_${Date.now()}`, etichetta: `Vietato ${Date.now()}` })).error?.code).toBe('42501');
  });

  it('le voci non si cancellano e solo l\'amministratore le modifica', async () => {
    await economoA.from('categorie').delete().eq('id', idCategoria);
    await economoA.from('unita_misura').delete().eq('id', idUnita);
    const { data: c } = await servizio!.from('categorie').select('id').eq('id', idCategoria);
    const { data: u } = await servizio!.from('unita_misura').select('id').eq('id', idUnita);
    expect(c).toHaveLength(1);
    expect(u).toHaveLength(1);
    // l'aggiornamento di chi non è amministratore non tocca nessuna riga
    const { data: mod } = await economoA.from('unita_misura').update({ attivo: false }).eq('id', idUnita).select('id');
    expect(mod ?? []).toHaveLength(0);
  });
});
