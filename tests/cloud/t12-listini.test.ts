// T12 esteso alla Fase 3c — listini (decisioni del 19/10/2026, migrazione 10):
// listini di tutte le strutture solo all'amministratore; di una o alcune strutture all'economo di
// quelle strutture; il magazziniere aggiunge solo prezzi dalla fattura, su listini della sua struttura;
// niente cancellazioni. Non lascia dati nuovi a ogni giro: id fissi, creati una volta sola.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
const credenziali = Boolean(env?.SUPABASE_URL && env?.SUPABASE_PUBLISHABLE_KEY && env?.PROVA_PASSWORD && env?.SUPABASE_SECRET_KEY);
const servizio = credenziali ? createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }) : null;
const migrazione10 = servizio ? !(await servizio.from('listini').select('id').limit(1)).error : false;

async function accedi(email: string): Promise<SupabaseClient> {
  const c = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: env!.PROVA_PASSWORD });
  if (error) throw new Error(`Accesso ${email}: ${error.message}`);
  return c;
}
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

// id fissi dei dati di prova dei listini
const FORNITORE = '0c1d7a4e-3c2b-5d8e-9f10-1a2b3c4d5e01';
const L_TUTTE = '0c1d7a4e-3c2b-5d8e-9f10-1a2b3c4d5e02';
const L_ALFA = '0c1d7a4e-3c2b-5d8e-9f10-1a2b3c4d5e03';
const LS_ALFA = '0c1d7a4e-3c2b-5d8e-9f10-1a2b3c4d5e04';
const P_ALFA = '0c1d7a4e-3c2b-5d8e-9f10-1a2b3c4d5e05';
const L_BETA = '0c1d7a4e-3c2b-5d8e-9f10-1a2b3c4d5e07';
const LS_BETA = '0c1d7a4e-3c2b-5d8e-9f10-1a2b3c4d5e08';
const P_FATTURA_ALFA = '0c1d7a4e-3c2b-5d8e-9f10-1a2b3c4d5e09';

async function esiste(tabella: string, id: string) {
  const { data } = await servizio!.from(tabella).select('id').eq('id', id);
  return Boolean(data?.length);
}

describe.skipIf(!migrazione10)('T12 — listini (database di prova, migrazione 10)', () => {
  let economoA: SupabaseClient;
  let magazziniereA: SupabaseClient;
  let economoB: SupabaseClient;
  let controlloreA: SupabaseClient;
  let alfa: string;
  let beta: string;
  let rigaFatturaAlfa: string | null;

  beforeAll(async () => {
    [economoA, magazziniereA, economoB, controlloreA] = await Promise.all(
      ['economoAlfa', 'magazziniereAlfa', 'economoBeta', 'controlloreAlfa'].map((k) => accedi(email(k))),
    );
    const { data: s } = await servizio!.from('strutture').select('id, codice').in('codice', ['ALFA', 'BETA']);
    alfa = s!.find((x) => x.codice === 'ALFA')!.id;
    beta = s!.find((x) => x.codice === 'BETA')!.id;
    const { data: rf } = await servizio!.from('righe_fattura').select('id').eq('struttura_id', alfa).limit(1);
    rigaFatturaAlfa = rf?.[0]?.id ?? null;
    if (!(await esiste('fornitori', FORNITORE))) {
      const { error } = await servizio!.from('fornitori').insert({ id: FORNITORE, id_fiscale: 'IT00000000017', ragione_sociale: 'Fornitore dei test dei listini', sigla: 'TLI' });
      if (error) throw new Error(error.message);
    }
    if (!(await esiste('listini', L_TUTTE))) {
      await servizio!.from('listini').insert({ id: L_TUTTE, fornitore_id: FORNITORE, nome: 'Listino nazionale dei test', anno: 2026, tutte_le_strutture: true });
    }
    if (!(await esiste('listini', L_BETA))) {
      await servizio!.from('listini').insert({ id: L_BETA, fornitore_id: FORNITORE, nome: 'Listino BETA dei test', anno: 2026 });
      await servizio!.from('listini_strutture').insert({ id: LS_BETA, listino_id: L_BETA, struttura_id: beta });
    }
  });

  it('l\'economo non crea listini per tutte le strutture e non tocca quello nazionale', async () => {
    const r = await economoA.from('listini').insert({ id: crypto.randomUUID(), fornitore_id: FORNITORE, nome: 'Vietato', anno: 2026, tutte_le_strutture: true });
    expect(r.error?.code).toBe('42501');
    const { data } = await economoA.from('listini').update({ note: 'tentativo' }).eq('id', L_TUTTE).select('id');
    expect(data ?? []).toHaveLength(0);
    const p = await economoA.from('prezzi_listino').insert({ id: crypto.randomUUID(), listino_id: L_TUTTE, fornitore_id: FORNITORE, codice: 'X1', prezzo: 1, valido_dal: '2026-01-01' });
    expect(p.error?.code).toBe('42501');
  });

  it('l\'economo crea e aggiorna il listino della sua struttura, non vi aggiunge strutture altrui', async () => {
    const l = await economoA.from('listini').upsert({ id: L_ALFA, fornitore_id: FORNITORE, nome: 'Listino ALFA dei test', anno: 2026 });
    expect(l.error).toBeNull();
    const s = await economoA.from('listini_strutture').upsert({ id: LS_ALFA, listino_id: L_ALFA, struttura_id: alfa });
    expect(s.error).toBeNull();
    const b = await economoA.from('listini_strutture').insert({ id: crypto.randomUUID(), listino_id: L_ALFA, struttura_id: beta });
    expect(b.error?.code).toBe('42501');
    const p = await economoA.from('prezzi_listino').upsert({ id: P_ALFA, listino_id: L_ALFA, fornitore_id: FORNITORE, codice: ' abc1 ', unita: 'kg', prezzo: 4, valido_dal: '2026-01-01' });
    expect(p.error).toBeNull();
    const { data } = await servizio!.from('prezzi_listino').select('codice, unita, fornitore_id').eq('id', P_ALFA).single();
    expect(data).toEqual({ codice: 'ABC1', unita: 'KG', fornitore_id: FORNITORE });
  });

  it('l\'economo di un\'altra struttura non tocca il listino di ALFA', async () => {
    const { data } = await economoB.from('prezzi_listino').update({ prezzo: 9 }).eq('id', P_ALFA).select('id');
    expect(data ?? []).toHaveLength(0);
    const p = await economoB.from('prezzi_listino').insert({ id: crypto.randomUUID(), listino_id: L_ALFA, fornitore_id: FORNITORE, codice: 'X2', prezzo: 1, valido_dal: '2026-01-01' });
    expect(p.error?.code).toBe('42501');
  });

  it('il magazziniere: niente import a mano; prezzo dalla fattura sì, ma solo su listini delle sue strutture (non di tutte)', async () => {
    const mano = await magazziniereA.from('prezzi_listino').insert({ id: crypto.randomUUID(), listino_id: L_ALFA, fornitore_id: FORNITORE, codice: 'X3', prezzo: 1, valido_dal: '2026-01-01', origine: 'mano' });
    expect(mano.error?.code).toBe('42501');
    if (!rigaFatturaAlfa) return;
    const altrui = await magazziniereA.from('prezzi_listino').insert({ id: crypto.randomUUID(), listino_id: L_BETA, fornitore_id: FORNITORE, codice: 'X4', prezzo: 1, valido_dal: '2026-01-01', origine: 'fattura', riga_fattura_id: rigaFatturaAlfa });
    expect(altrui.error?.code).toBe('42501');
    // 19/10/2026: niente aggiunte ai listini di tutte le strutture (le fa l'economo)
    const nazionale = await magazziniereA.from('prezzi_listino').insert({ id: crypto.randomUUID(), listino_id: L_TUTTE, fornitore_id: FORNITORE, codice: 'X5', prezzo: 1, valido_dal: '2026-01-01', origine: 'fattura', riga_fattura_id: rigaFatturaAlfa });
    expect(nazionale.error?.code).toBe('42501');
    if (!(await esiste('prezzi_listino', P_FATTURA_ALFA))) {
      const da = await magazziniereA.from('prezzi_listino').insert({ id: P_FATTURA_ALFA, listino_id: L_ALFA, fornitore_id: FORNITORE, codice: 'DAFATTURA', prezzo: 2.5, valido_dal: '2026-01-01', origine: 'fattura', riga_fattura_id: rigaFatturaAlfa });
      expect(da.error).toBeNull();
    }
    const { data: economo } = await economoA.from('listini').select('id').eq('id', L_TUTTE);
    expect(economo).toHaveLength(1);
    // ma non lo corregge dopo
    const { data } = await magazziniereA.from('prezzi_listino').update({ prezzo: 3 }).eq('id', P_FATTURA_ALFA).select('id');
    expect(data ?? []).toHaveLength(0);
  });

  it('il controllore legge i listini ma non scrive; nessuno cancella', async () => {
    const { data } = await controlloreA.from('listini').select('id').in('id', [L_TUTTE, L_ALFA]);
    expect(data).toHaveLength(2);
    expect((await controlloreA.from('listini').insert({ id: crypto.randomUUID(), fornitore_id: FORNITORE, nome: 'X', anno: 2026 })).error?.code).toBe('42501');
    await economoA.from('prezzi_listino').delete().eq('id', P_ALFA);
    expect(await esiste('prezzi_listino', P_ALFA)).toBe(true);
    const cancella = await servizio!.from('prezzi_listino').delete().eq('id', P_ALFA);
    expect(cancella.error).not.toBeNull();
  });
});
