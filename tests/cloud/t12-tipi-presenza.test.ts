// T12 esteso ai tipi di presenza dinamici (decisioni del 19/10/2026, migrazione 13): tipi di presenza
// creati, rinominati e disattivati solo dall'amministratore; numeri del giorno scritti da economo e
// magazziniere della struttura; budget su un tipo nuovo mai nel costo pasto e sempre con l'avviso scelto;
// niente cancellazioni. Non lascia dati nuovi a ogni giro: id fissi, il tipo dei test è disattivato
// (nessuna colonna e nessun budget compaiono nelle pagine di prova).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
const credenziali = Boolean(env?.SUPABASE_URL && env?.SUPABASE_PUBLISHABLE_KEY && env?.PROVA_PASSWORD && env?.SUPABASE_SECRET_KEY);
const servizio = credenziali ? createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }) : null;
const migrazione13 = servizio ? !(await servizio.from('tipi_presenza').select('id').limit(1)).error : false;

async function accedi(email: string): Promise<SupabaseClient> {
  const c = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: env!.PROVA_PASSWORD });
  if (error) throw new Error(`Accesso ${email}: ${error.message}`);
  return c;
}
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

// tipo di presenza dei test: id fisso, disattivato
const TIPO = '5b7e2c1a-9d3f-4e6a-8b10-3c4d5e6f7a01';
const GIORNO = '2020-01-15'; // fuori da ogni stagione di prova

describe.skipIf(!migrazione13)('T12 — tipi di presenza (database di prova, migrazione 13)', () => {
  let economoA: SupabaseClient;
  let magazziniereA: SupabaseClient;
  let economoB: SupabaseClient;
  let controlloreA: SupabaseClient;
  let alfa: string;
  const idRiga = () => `${alfa}:${GIORNO}:${TIPO}`;

  beforeAll(async () => {
    [economoA, magazziniereA, economoB, controlloreA] = await Promise.all(
      ['economoAlfa', 'magazziniereAlfa', 'economoBeta', 'controlloreAlfa'].map((k) => accedi(email(k))),
    );
    const { data: s } = await servizio!.from('strutture').select('id').eq('codice', 'ALFA').single();
    alfa = s!.id;
    const { data: t } = await servizio!.from('tipi_presenza').select('id').eq('id', TIPO);
    if (!t?.length) {
      const { error } = await servizio!.from('tipi_presenza').insert({ id: TIPO, codice: 'infant_dei_test', nome: 'Infant dei test', attivo: false });
      if (error) throw new Error(error.message);
    }
  });

  it('solo l\'amministratore crea e rinomina i tipi di presenza (non l\'economo, non il magazziniere)', async () => {
    for (const c of [economoA, magazziniereA]) {
      const r = await c.from('tipi_presenza').insert({ id: crypto.randomUUID(), codice: 'vietato', nome: 'Vietato', attivo: true });
      expect(r.error?.code).toBe('42501');
      const u = await c.from('tipi_presenza').update({ nome: 'Rinominato' }).eq('id', TIPO).select();
      expect(u.data ?? []).toEqual([]);
    }
    const { data } = await servizio!.from('tipi_presenza').select('nome').eq('id', TIPO).single();
    expect(data!.nome).toBe('Infant dei test');
  });

  it('nomi delle colonne fisse rifiutati come codice di un tipo nuovo', async () => {
    const r = await servizio!.from('tipi_presenza').insert({ id: crypto.randomUUID(), codice: 'colazione', nome: 'Colazione bis' });
    expect(r.error?.code).toBe('23514');
  });

  it('numeri del giorno: li scrivono economo e magazziniere della struttura, non altri', async () => {
    const riga = { id: idRiga(), struttura_id: alfa, data: GIORNO, tipo_presenza_id: TIPO, numero: 7, origine: 'manuale', attivo: true };
    const e = await economoA.from('presenze_altre').upsert(riga);
    expect(e.error).toBeNull();
    const m = await magazziniereA.from('presenze_altre').update({ numero: 8 }).eq('id', idRiga()).select('numero');
    expect(m.data).toEqual([{ numero: 8 }]);
    const b = await economoB.from('presenze_altre').update({ numero: 99 }).eq('id', idRiga()).select();
    expect(b.data ?? []).toEqual([]);
    const c = await controlloreA.from('presenze_altre').update({ numero: 99 }).eq('id', idRiga()).select();
    expect(c.data ?? []).toEqual([]);
    expect((await controlloreA.from('presenze_altre').select('numero').eq('id', idRiga())).data).toEqual([{ numero: 8 }]);
    expect((await economoB.from('presenze_altre').select('numero').eq('id', idRiga())).data).toEqual([]);
    const altra = await economoB.from('presenze_altre').insert({ ...riga, id: `${alfa}:2020-01-16:${TIPO}`, data: '2020-01-16' });
    expect(altra.error?.code).toBe('42501');
  });

  it('id della riga legato a struttura, giorno e tipo; numero mai negativo; niente cancellazioni', async () => {
    const sbagliato = await economoA.from('presenze_altre').insert({ id: `${alfa}:2020-01-17:x`, struttura_id: alfa, data: '2020-01-17', tipo_presenza_id: TIPO, numero: 1 });
    expect(sbagliato.error?.code).toBe('23514');
    const negativo = await economoA.from('presenze_altre').update({ numero: -1 }).eq('id', idRiga());
    expect(negativo.error?.code).toBe('23514');
    await economoA.from('presenze_altre').delete().eq('id', idRiga());
    expect((await servizio!.from('presenze_altre').select('id').eq('id', idRiga())).data).toHaveLength(1);
  });

  it('budget su un tipo nuovo: mai nel costo pasto, avviso obbligatorio, tipo obbligatorio', async () => {
    const base = { id: crypto.randomUUID(), codice: 'biberoneria_dei_test', nome: 'Biberoneria dei test', base: 'presenza', ordine: 999, attivo: false };
    const senzaAvviso = await servizio!.from('tipi_budget').insert({ ...base, tipo_presenza_id: TIPO });
    expect(senzaAvviso.error?.code).toBe('23514');
    const nelPasto = await servizio!.from('tipi_budget').insert({ ...base, tipo_presenza_id: TIPO, avviso_presenze: 'ogni_giorno', nel_costo_pasto: true });
    expect(nelPasto.error?.code).toBe('23514');
    const senzaTipo = await servizio!.from('tipi_budget').insert({ ...base, avviso_presenze: 'se_speso' });
    expect(senzaTipo.error?.code).toBe('23514');
    const tipoSuAltraBase = await servizio!.from('tipi_budget').insert({ ...base, base: 'totali', tipo_presenza_id: TIPO });
    expect(tipoSuAltraBase.error?.code).toBe('23514');
    const avvisoStrano = await servizio!.from('tipi_budget').insert({ ...base, tipo_presenza_id: TIPO, avviso_presenze: 'a_volte' });
    expect(avvisoStrano.error?.code).toBe('23514');
  });

  it('l\'economo non crea budget, neppure sui tipi nuovi', async () => {
    const r = await economoA.from('tipi_budget').insert({
      id: crypto.randomUUID(), codice: 'vietato_test', nome: 'Vietato', base: 'presenza', tipo_presenza_id: TIPO, avviso_presenze: 'nessuno', attivo: false,
    });
    expect(r.error?.code).toBe('42501');
  });
});
