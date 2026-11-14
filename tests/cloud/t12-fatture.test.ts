// T12 esteso alla Fase 3a — fatture e fornitori: separazione tra strutture e regole del database
// (chi scrive, niente cancellazioni, dati del file immutabili, doppioni bloccati anche tra strutture).
// Gira sul database di PROVA; si salta da solo finché la migrazione 3 non è applicata.
// Non crea dati se non quando serve una fattura di prova in ALFA (poi annullata: resta nello storico).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';
import { idFornitore } from '../../src/lib/fatture/fornitori';

const env = leggiEnvProva() as Record<string, string> | null;
const credenziali = Boolean(env?.SUPABASE_URL && env?.SUPABASE_PUBLISHABLE_KEY && env?.PROVA_PASSWORD && env?.SUPABASE_SECRET_KEY);
const servizio = credenziali ? createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }) : null;
const migrazione3 = servizio ? !(await servizio.from('fatture').select('id').limit(1)).error : false;
const migrazione5 = servizio ? !(await servizio.from('codici_fornitore').select('id').limit(1)).error : false;

async function accedi(email: string): Promise<SupabaseClient> {
  const c = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: env!.PROVA_PASSWORD });
  if (error) throw new Error(`Accesso ${email}: ${error.message}`);
  return c;
}
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

// Fornitore di prova fisso (uguale per tutti i giri): «Ortofrutta di Prova S.r.l.»
const ID_FISCALE = 'IT01234567897';

describe.skipIf(!migrazione3)('T12 — fatture e fornitori (database di prova, migrazione 3)', () => {
  let economoA: SupabaseClient;
  let magazziniereA: SupabaseClient;
  let controlloreA: SupabaseClient;
  let economoB: SupabaseClient;
  let idAlfa: string;
  let idBeta: string;
  let fornitore: string;

  const fattura = (struttura: string, numero: string) => ({
    id: crypto.randomUUID(), struttura_id: struttura, fornitore_id: fornitore, tipo_documento: 'TD01', numero, data: '2026-09-21',
    imponibile: '10.00', imposta: '1.00', totale: '11.00', impronta: crypto.randomUUID().replace(/-/g, '').padEnd(64, '0'),
    nome_file: 'prova.xml', file_id: crypto.randomUUID(), stato: 'da_caricare',
  });

  beforeAll(async () => {
    economoA = await accedi(email('economoAlfa'));
    magazziniereA = await accedi(email('magazziniereAlfa'));
    controlloreA = await accedi(email('controlloreAlfa'));
    economoB = await accedi(email('economoBeta'));
    const { data: s } = await servizio!.from('strutture').select('id, codice');
    idAlfa = s!.find((x) => x.codice === 'ALFA')!.id;
    idBeta = s!.find((x) => x.codice === 'BETA')!.id;
    fornitore = await idFornitore(ID_FISCALE);
    // il fornitore di prova esiste (creato dall'import nel browser o qui, una volta sola)
    const { data: c } = await servizio!.from('fornitori').select('id').eq('id', fornitore);
    if (!c?.length) {
      const { error } = await servizio!.from('fornitori').insert({ id: fornitore, id_fiscale: ID_FISCALE, ragione_sociale: 'Ortofrutta di Prova S.r.l.', sigla: 'ORT' });
      if (error) throw new Error(error.message);
    }
  });

  it('l\'economo A non crea fatture nella struttura B (e il controllore nemmeno in A)', async () => {
    expect((await economoA.from('fatture').insert(fattura(idBeta, `T12-${Date.now()}`))).error?.code).toBe('42501');
    expect((await controlloreA.from('fatture').insert(fattura(idAlfa, `T12-${Date.now()}`))).error?.code).toBe('42501');
  });

  it('l\'economo A legge solo fatture e righe della propria struttura', async () => {
    const f = await economoA.from('fatture').select('struttura_id');
    expect(f.data!.every((x) => x.struttura_id === idAlfa)).toBe(true);
    const r = await economoA.from('righe_fattura').select('struttura_id').limit(200);
    expect(r.data!.every((x) => x.struttura_id === idAlfa)).toBe(true);
    const b = await economoB.from('fatture').select('struttura_id');
    expect(b.data!.every((x) => x.struttura_id === idBeta)).toBe(true);
  });

  it('il controllore non crea fornitori; il magazziniere non cambia la sigla di un fornitore', async () => {
    const id = await idFornitore(`IT9${Date.now().toString().slice(-10)}`);
    expect((await controlloreA.from('fornitori').insert({ id, id_fiscale: 'IT99999999999', ragione_sociale: 'X', sigla: 'XXQ' })).error?.code).toBe('42501');
    await magazziniereA.from('fornitori').update({ sigla: 'ZZZ' }).eq('id', fornitore);
    const { data } = await servizio!.from('fornitori').select('sigla').eq('id', fornitore).single();
    expect(data!.sigla).not.toBe('ZZZ');
  });

  it('il magazziniere importa in A; i dati del file non cambiano; la doppia è bloccata anche da B; l\'annullo è definitivo', async () => {
    const numero = `T12-${Date.now()}`;
    const f = fattura(idAlfa, numero);
    const crea = await magazziniereA.from('fatture').insert(f);
    expect(crea.error).toBeNull();
    // stessa fattura (stessi dati, file diverso) importata da B: il database la rifiuta
    const doppia = await economoB.from('fatture').insert({ ...fattura(idBeta, numero), totale: f.totale });
    expect(doppia.error?.code).toBe('23505');
    // numero e totale vengono dal file: un aggiornamento non li cambia
    await economoA.from('fatture').update({ numero: 'CAMBIATO', totale: '999.00', note: 'nota ammessa' }).eq('id', f.id);
    const { data: dopo } = await servizio!.from('fatture').select('numero, totale, note').eq('id', f.id).single();
    expect([dopo!.numero, Number(dopo!.totale), dopo!.note]).toEqual([numero, 11, 'nota ammessa']);
    // niente cancellazioni
    await economoA.from('fatture').delete().eq('id', f.id);
    expect((await servizio!.from('fatture').select('id').eq('id', f.id)).data).toHaveLength(1);
    // annullo (con motivo) definitivo: non torna «da caricare»
    expect((await economoA.from('fatture').update({ stato: 'annullata', motivo_annullo: 'test T12' }).eq('id', f.id)).error).toBeNull();
    await economoA.from('fatture').update({ stato: 'da_caricare' }).eq('id', f.id);
    const { data: fine } = await servizio!.from('fatture').select('stato').eq('id', f.id).single();
    expect(fine!.stato).toBe('annullata');
  });

  it.skipIf(!migrazione5)('3b: articoli dalle fatture li crea anche il magazziniere, non il controllore; abbinamenti solo a chi lavora le fatture', async () => {
    const codice = `T12-${Date.now()}`;
    const art = { id: crypto.randomUUID(), codice, descrizione: 'Prova T12 (non usare)', um_acquisto: 'PZ', um_uscita: 'PZ', attivo: false };
    expect((await controlloreA.from('articoli').insert({ ...art, id: crypto.randomUUID(), codice: `${codice}-C` })).error?.code).toBe('42501');
    expect((await magazziniereA.from('articoli').insert(art)).error).toBeNull();
    const corr = { id: crypto.randomUUID(), fornitore_id: fornitore, chiave: `C:${codice}`, articolo_id: art.id, fattore: '1' };
    expect((await controlloreA.from('codici_fornitore').insert(corr)).error?.code).toBe('42501');
    expect((await magazziniereA.from('codici_fornitore').insert(corr)).error).toBeNull();
    // la modifica dell'anagrafica articoli resta all'amministratore
    await magazziniereA.from('articoli').update({ descrizione: 'cambiata' }).eq('id', art.id);
    expect((await servizio!.from('articoli').select('descrizione').eq('id', art.id).single()).data!.descrizione).toBe('Prova T12 (non usare)');
  });

  it.skipIf(!migrazione5)('3b: il carico da fattura deve avere la sua fattura, della stessa struttura', async () => {
    const senza = await magazziniereA.from('documenti').insert({ id: crypto.randomUUID(), struttura_id: idAlfa, tipo: 'carico_fattura', data: '2026-09-21' });
    expect(senza.error?.code).toBe('23514');
    const { data: diB } = await servizio!.from('fatture').select('id').eq('struttura_id', idBeta).limit(1);
    if (diB?.length) {
      const altra = await economoA.from('documenti').insert({ id: crypto.randomUUID(), struttura_id: idAlfa, tipo: 'carico_fattura', data: '2026-09-21', fattura_id: diB[0].id });
      expect(altra.error).not.toBeNull();
    }
  });
});
