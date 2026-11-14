// T12 esteso alla Fase 3d — carico da DDT (decisioni del 20/10/2026, migrazione 14): lo registrano magazziniere ed
// economo della struttura, non il controllore né l'economo di un'altra struttura; fornitore e numero obbligatori;
// l'abbinamento alla fattura si fa una volta sola e solo con una fattura dello stesso fornitore; l'articolo creato
// dal DDT lo completa anche il magazziniere finché è segnato «da DDT». I DDT dei test sono del 2020 e alla fine si
// annullano (non compaiono tra i DDT aperti né negli avvisi); l'articolo dei test ha un id fisso ed è disattivato.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
const credenziali = Boolean(env?.SUPABASE_URL && env?.SUPABASE_PUBLISHABLE_KEY && env?.PROVA_PASSWORD && env?.SUPABASE_SECRET_KEY);
const servizio = credenziali ? createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }) : null;
const migrazione14 = servizio ? !(await servizio.from('documenti').select('numero_ddt').limit(1)).error : false;

async function accedi(email: string): Promise<SupabaseClient> {
  const c = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: env!.PROVA_PASSWORD });
  if (error) throw new Error(`Accesso ${email}: ${error.message}`);
  return c;
}
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

const ARTICOLO = '6c8f3d2b-0e4a-4f7b-9c21-4d5e6f7a8b01';

describe.skipIf(!migrazione14)('T12 — carico da DDT (database di prova, migrazione 14)', () => {
  let magazziniereA: SupabaseClient;
  let economoB: SupabaseClient;
  let controlloreA: SupabaseClient;
  let alfa: string;
  let fattura: { id: string; fornitore_id: string };
  let altraFattura: { id: string } | null;
  const creati: string[] = [];
  const ddt = (extra: Record<string, unknown> = {}) => ({
    id: crypto.randomUUID(), struttura_id: alfa, tipo: 'carico_ddt', data: '2020-01-10',
    fornitore_id: fattura.fornitore_id, numero_ddt: `T${Date.now() % 100000}`, ...extra,
  });

  beforeAll(async () => {
    [magazziniereA, economoB, controlloreA] = await Promise.all(['magazziniereAlfa', 'economoBeta', 'controlloreAlfa'].map((k) => accedi(email(k))));
    const { data: s } = await servizio!.from('strutture').select('id').eq('codice', 'ALFA').single();
    alfa = s!.id;
    const { data: f } = await servizio!.from('fatture').select('id, fornitore_id').eq('struttura_id', alfa).limit(1).single();
    fattura = f!;
    const { data: a } = await servizio!.from('fatture').select('id').eq('struttura_id', alfa).neq('fornitore_id', fattura.fornitore_id).limit(1);
    altraFattura = a?.[0] ?? null;
    const art = await servizio!.from('articoli').upsert({
      id: ARTICOLO, codice: 'T-DDT-ARTICOLO', descrizione: 'Articolo dei test DDT', um_acquisto: 'KG', um_uscita: 'KG', da_ddt: true, attivo: false,
    });
    if (art.error) throw new Error(art.error.message);
  });

  it('il magazziniere registra il DDT; il controllore e l\'economo di un\'altra struttura no', async () => {
    const d = ddt();
    const r = await magazziniereA.from('documenti').insert(d);
    expect(r.error).toBeNull();
    creati.push(d.id);
    expect((await controlloreA.from('documenti').insert(ddt())).error?.code).toBe('42501');
    expect((await economoB.from('documenti').insert(ddt())).error?.code).toBe('42501');
  });

  it('fornitore e numero del DDT obbligatori; riga senza prezzo ammessa solo nel DDT', async () => {
    expect((await magazziniereA.from('documenti').insert(ddt({ numero_ddt: ' ' }))).error?.code).toBe('23514');
    expect((await magazziniereA.from('documenti').insert(ddt({ fornitore_id: null }))).error?.code).toBe('23514');
    const riga = await magazziniereA.from('righe_documento').insert({
      id: crypto.randomUUID(), documento_id: creati[0], struttura_id: alfa, articolo_id: ARTICOLO, quantita: 3, unita: 'KG', importo: null,
    });
    expect(riga.error).toBeNull();
  });

  it('abbinamento alla fattura: solo dello stesso fornitore, una volta sola', async () => {
    if (altraFattura) {
      const sbagliata = await magazziniereA.from('documenti').update({ fattura_id: altraFattura.id }).eq('id', creati[0]);
      expect(sbagliata.error?.code).toBe('23514');
    }
    expect((await magazziniereA.from('documenti').update({ fattura_id: fattura.id }).eq('id', creati[0])).error).toBeNull();
    if (altraFattura) await magazziniereA.from('documenti').update({ fattura_id: altraFattura.id }).eq('id', creati[0]);
    const { data } = await servizio!.from('documenti').select('fattura_id').eq('id', creati[0]).single();
    expect(data!.fattura_id).toBe(fattura.id);
  });

  it('articolo creato dal DDT: il magazziniere lo completa finché è «da DDT», poi no', async () => {
    const ok = await magazziniereA.from('articoli').update({ descrizione: 'Articolo dei test DDT (dalla fattura)', da_ddt: false }).eq('id', ARTICOLO).select('id');
    expect(ok.data).toHaveLength(1);
    const dopo = await magazziniereA.from('articoli').update({ descrizione: 'Non più' }).eq('id', ARTICOLO).select('id');
    expect(dopo.data ?? []).toEqual([]);
  });

  it('alla fine i DDT dei test si annullano (niente cancellazioni)', async () => {
    for (const id of creati) {
      expect((await magazziniereA.from('documenti').update({ annullato: true, motivo_annullo: 'Test automatico' }).eq('id', id)).error).toBeNull();
    }
    await magazziniereA.from('documenti').delete().eq('id', creati[0]);
    expect((await servizio!.from('documenti').select('id').eq('id', creati[0])).data).toHaveLength(1);
  });
});
