// FIFO/FEFO calcolato dal SERVER (funzione ricalcola_articolo): stessi casi
// dei test unitari, sul database di prova. Usa due strutture tecniche
// (TSTA: materiale di consumo al carico; TSTB: all'uscita) e articoli nuovi
// a ogni esecuzione, così non tocca i dati di prova ALFA e BETA.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error modulo JavaScript degli script
import { leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
const attivo = Boolean(env?.SUPABASE_URL && env?.SUPABASE_SECRET_KEY);
const giro = Date.now().toString().slice(-7);

let db: SupabaseClient;
const strutture: Record<string, string> = {};
const reparti: Record<string, string> = {};

async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

async function articolo(suffisso: string, extra: Record<string, unknown> = {}) {
  const [a] = await ok(
    db
      .from('articoli')
      .insert({ codice: `T${giro}-${suffisso}`, descrizione: `Test server ${suffisso}`, um_acquisto: 'KG', um_uscita: 'KG', ...extra })
      .select('id'),
  );
  return a.id as string;
}

async function documento(struttura: string, tipo: string, data: string, righe: Record<string, unknown>[], testata: Record<string, unknown> = {}) {
  const [d] = await ok(
    db
      .from('documenti')
      .insert({ struttura_id: strutture[struttura], tipo, data, reparto_id: tipo === 'spostamento' ? reparti[struttura] : null, ...testata })
      .select('id, numero, anno'),
  );
  const ids: string[] = [];
  for (const r of righe) {
    // una riga alla volta, nell'ordine: conta l'ora di registrazione
    const [x] = await ok(db.from('righe_documento').insert({ documento_id: d.id, struttura_id: strutture[struttura], ...r }).select('id'));
    ids.push(x.id);
  }
  return { ...d, righe: ids };
}

const valore = async (rigaId: string) =>
  ok(db.from('valorizzazioni').select('importo, provvisorio, effetto, destinazione').eq('id', rigaId).single());
const giacenza = async (struttura: string, art: string) =>
  ok(db.from('giacenze').select('quantita, valore').eq('id', `${strutture[struttura]}:${art}`).single());

describe.skipIf(!attivo)('FIFO/FEFO sul server (database di prova)', () => {
  beforeAll(async () => {
    db = createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
    await ok(
      db.from('strutture').upsert(
        [
          { codice: 'TSTA', nome: 'Test automatici A (non usare)', scarico_materiale_consumo: 'al_carico' },
          { codice: 'TSTB', nome: 'Test automatici B (non usare)', scarico_materiale_consumo: 'all_uscita' },
        ],
        { onConflict: 'codice', ignoreDuplicates: true },
      ),
    );
    for (const s of await ok(db.from('strutture').select('id, codice').in('codice', ['TSTA', 'TSTB']))) {
      strutture[s.codice] = s.id;
      await ok(
        db.from('reparti').upsert({ struttura_id: s.id, nome: 'Cucina test', tipo: 'cucina' }, { onConflict: 'struttura_id,nome', ignoreDuplicates: true }),
      );
      reparti[s.codice] = (await ok(db.from('reparti').select('id').eq('struttura_id', s.id).eq('nome', 'Cucina test').single())).id;
    }
  });

  it('T5: 10 kg a 5,00 + 10 kg a 5,50, trasferiti 12 kg = 61,00 €; restano 8 kg = 44,00 €', async () => {
    const a = await articolo('T5');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50 }]);
    await documento('TSTB', 'carico_manuale', '2026-06-02', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 55 }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-03', [{ articolo_id: a, quantita: 12, unita: 'KG', destinazione: 'pranzo' }]);
    expect(await valore(s.righe[0])).toEqual({ importo: 61, provvisorio: false, effetto: 'scarico', destinazione: 'pranzo' });
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 8, valore: 44 });
  });

  it('FEFO: esce prima il lotto che scade prima', async () => {
    const a = await articolo('FEFO', { fefo: true });
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50, scadenza: '2026-07-01' }]);
    await documento('TSTB', 'carico_manuale', '2026-06-02', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 55, scadenza: '2026-06-10' }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-03', [{ articolo_id: a, quantita: 12, unita: 'KG', destinazione: 'cena' }]);
    expect((await valore(s.righe[0])).importo).toBe(65);
  });

  it('quadratura al centesimo: 10,00 € per 3 kg usciti a 1 kg per volta = 3,33 + 3,33 + 3,34', async () => {
    const a = await articolo('CENT');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 3, unita: 'KG', importo: 10 }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-02', [
      { articolo_id: a, quantita: 1, unita: 'KG', destinazione: 'pranzo' },
      { articolo_id: a, quantita: 1, unita: 'KG', destinazione: 'pranzo' },
      { articolo_id: a, quantita: 1, unita: 'KG', destinazione: 'pranzo' },
    ]);
    const v = await Promise.all(s.righe.map(valore));
    expect(v.map((x) => x.importo)).toEqual([3.33, 3.33, 3.34]);
  });

  it('D1: scarico oltre la giacenza provvisorio, poi saldato dal carico successivo', async () => {
    const a = await articolo('D1');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 5, unita: 'KG', importo: 25 }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-02', [{ articolo_id: a, quantita: 8, unita: 'KG' }]);
    expect(await valore(s.righe[0])).toMatchObject({ importo: 40, provvisorio: true, destinazione: null });
    await documento('TSTB', 'carico_manuale', '2026-06-03', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 60 }]);
    expect(await valore(s.righe[0])).toMatchObject({ importo: 43, provvisorio: false });
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 7, valore: 42 });
  });

  it('conversione: 2 cartoni da 12 pezzi = 24 pezzi in uscita', async () => {
    const a = await articolo('CT', { um_acquisto: 'CT', um_uscita: 'PZ', fattore_conversione: 12 });
    const c = await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 2, unita: 'CT', importo: 48 }]);
    const r = await ok(db.from('righe_documento').select('quantita_uscita').eq('id', c.righe[0]).single());
    expect(r.quantita_uscita).toBe(24);
    const s = await documento('TSTB', 'spostamento', '2026-06-02', [{ articolo_id: a, quantita: 6, unita: 'PZ', destinazione: 'colazione' }]);
    expect((await valore(s.righe[0])).importo).toBe(12);
  });

  it('T9 (a) al carico: 15,00 € sul materiale di consumo del giorno di carico, giacenza 0', async () => {
    const a = await articolo('T9A', { materiale_consumo: true, um_acquisto: 'CT', um_uscita: 'CT' });
    const c = await documento('TSTA', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 1, unita: 'CT', importo: 15 }]);
    expect(await valore(c.righe[0])).toEqual({ importo: 15, provvisorio: false, effetto: 'consumo_al_carico', destinazione: 'materiale_consumo' });
    expect(await giacenza('TSTA', a)).toEqual({ quantita: 0, valore: 0 });
  });

  it('T9 (b) all\'uscita: resta in giacenza e va sul budget del giorno di uscita', async () => {
    const a = await articolo('T9B', { materiale_consumo: true, um_acquisto: 'CT', um_uscita: 'CT' });
    const c = await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 1, unita: 'CT', importo: 15 }]);
    expect((await ok(db.from('valorizzazioni').select('id').eq('id', c.righe[0]))).length).toBe(0);
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 1, valore: 15 });
    const u = await documento('TSTB', 'scarico_consumo', '2026-06-05', [{ articolo_id: a, quantita: 1, unita: 'CT' }]);
    expect(await valore(u.righe[0])).toMatchObject({ importo: 15, destinazione: 'materiale_consumo' });
  });

  it('annullare un documento ricalcola i valori (niente cancellazioni)', async () => {
    const a = await articolo('ANN');
    const c1 = await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50 }]);
    await documento('TSTB', 'carico_manuale', '2026-06-02', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 70 }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-03', [{ articolo_id: a, quantita: 5, unita: 'KG', destinazione: 'pranzo' }]);
    expect((await valore(s.righe[0])).importo).toBe(25);
    await ok(db.from('documenti').update({ annullato: true, motivo_annullo: 'prova' }).eq('id', c1.id));
    expect((await valore(s.righe[0])).importo).toBe(35);
    const { error } = await db.from('documenti').delete().eq('id', c1.id);
    expect(error).not.toBeNull();
  });

  // Fase 3d (20/10/2026): DDT senza prezzo = lotto all'ultimo costo noto, PROVVISORIO, e provvisorie le uscite che lo
  // consumano; quando la fattura dà il prezzo (e la quantità: vale la fattura) lo speso dei giorni passati si ricalcola (D2)
  it('carico da DDT senza prezzo: valore provvisorio all’ultimo costo, poi il prezzo della fattura ricalcola lo speso', async () => {
    const a = await articolo('DDT');
    const { data: forn } = await db.from('fornitori').select('id').limit(1).single();
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 2, unita: 'KG', importo: 10 }]);
    const ddt = await documento('TSTB', 'carico_ddt', '2026-06-02', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: null }],
      { fornitore_id: forn!.id, numero_ddt: `T${giro}` });
    const s = await documento('TSTB', 'spostamento', '2026-06-03', [{ articolo_id: a, quantita: 6, unita: 'KG', destinazione: 'pranzo' }]);
    // 2 kg a 5,00 (veri) + 4 kg del DDT all'ultimo costo 5,00 (provvisori)
    expect(await valore(s.righe[0])).toMatchObject({ importo: 30, provvisorio: true });
    // la fattura: 12 kg (non 10) per 72,00 € → 6,00 €/kg; la riga del DDT prende quantità e valore della fattura
    await ok(db.from('righe_documento').update({ quantita: 12, importo: 72 }).eq('id', ddt.righe[0]));
    expect(await valore(s.righe[0])).toMatchObject({ importo: 34, provvisorio: false });
    expect(await giacenza('TSTB', a)).toMatchObject({ quantita: 8, valore: 48 });
  });

  // Fase 3e (20/10/2026): la nota di credito di prezzo abbassa il valore del lotto della fattura collegata;
  // le uscite già fatte si ricalcolano; annullando la nota il lotto torna al valore della fattura
  it('nota di credito di prezzo: abbuono sul lotto, speso ricalcolato, annullo che lo toglie', async () => {
    if ((await db.from('abbuoni').select('id').limit(1)).error) return; // migrazione 15 non applicata
    const a = await articolo('NC');
    const { data: forn } = await db.from('fornitori').select('id').limit(1).single();
    const fattura = async (tipo: string, stato: string) => {
      const imp = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const [f] = await ok(db.from('fatture').insert({
        struttura_id: strutture.TSTB, fornitore_id: forn!.id, tipo_documento: tipo, numero: `T${giro}-${tipo}`, data: '2026-06-01',
        imponibile: 50, imposta: 0, totale: 50, impronta: imp, nome_file: 'test.xml', file_id: crypto.randomUUID(), stato,
      }).select('id'));
      return f.id as string;
    };
    const f = await fattura('TD01', 'caricata');
    const c = await documento('TSTB', 'carico_fattura', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50 }], { fattura_id: f });
    const s = await documento('TSTB', 'spostamento', '2026-06-02', [{ articolo_id: a, quantita: 4, unita: 'KG', destinazione: 'pranzo' }]);
    expect((await valore(s.righe[0])).importo).toBe(20);
    const nc = await fattura('TD04', 'da_caricare');
    const abbuono = { struttura_id: strutture.TSTB, nota_id: nc, fattura_id: f, riga_documento_id: c.righe[0] };
    await ok(db.from('abbuoni').insert({ id: crypto.randomUUID(), ...abbuono, importo: 10 }));
    expect((await valore(s.righe[0])).importo).toBe(16); // 4 kg a 4,00 invece di 5,00
    expect(await giacenza('TSTB', a)).toMatchObject({ quantita: 6, valore: 24 });
    const troppo = await db.from('abbuoni').insert({ id: crypto.randomUUID(), ...abbuono, importo: 45 });
    expect(troppo.error?.code).toBe('23514');
    await ok(db.from('fatture').update({ stato: 'annullata', motivo_annullo: 'prova' }).eq('id', nc));
    expect((await valore(s.righe[0])).importo).toBe(20);
  });

  // Fase 3f (27/10/2026): il reso prende prima i lotti della fattura indicata; differenza tra costo uscito e valore
  // riconosciuto (valore scritto, poi quello della nota di credito) = perdita, anche negativa
  it('reso al fornitore: lotti della fattura, perdita dal valore del reso e poi dalla nota di credito', async () => {
    const a = await articolo('RESO');
    const { data: forn } = await db.from('fornitori').select('id').limit(1).single();
    const fattura = async (tipo: string, stato: string) => {
      const imp = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const [f] = await ok(db.from('fatture').insert({
        struttura_id: strutture.TSTB, fornitore_id: forn!.id, tipo_documento: tipo, numero: `T${giro}-R${tipo}`, data: '2026-06-01',
        imponibile: 60, imposta: 0, totale: 60, impronta: imp, nome_file: 'test.xml', file_id: crypto.randomUUID(), stato,
      }).select('id'));
      return f.id as string;
    };
    // lotto vecchio a 5,00 (carico manuale) e lotto della fattura a 6,00: il FIFO prenderebbe il vecchio, il reso no
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50 }]);
    const f = await fattura('TD01', 'caricata');
    await documento('TSTB', 'carico_fattura', '2026-06-02', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 60 }], { fattura_id: f });
    const reso = await documento('TSTB', 'reso_fornitore', '2026-06-03', [{ articolo_id: a, quantita: 4, unita: 'KG', importo: 20 }],
      { fornitore_id: forn!.id, fattura_id: f, trasportatore: 'Vettore prova', colli: 1 });
    // escono 4 kg a 6,00 = 24,00; il fornitore riconosce 20,00 → perdita 4,00; il reso non è speso di nessun budget
    expect(await valore(reso.righe[0])).toMatchObject({ importo: 24, effetto: 'reso', destinazione: null });
    expect((await ok(db.from('valorizzazioni').select('perdita').eq('id', reso.righe[0]).single())).perdita).toBe(4);
    expect(await giacenza('TSTB', a)).toMatchObject({ quantita: 16, valore: 86 }); // 10 a 5,00 + 6 a 6,00
    // la nota di credito per merce resa riconosce 25,00: la perdita diventa negativa (riduce le perdite)
    const nc = await fattura('TD04', 'caricata');
    await ok(db.from('documenti').update({ nota_id: nc }).eq('id', reso.id));
    await ok(db.from('righe_documento').update({ valore_nota: 25 }).eq('id', reso.righe[0]));
    expect((await ok(db.from('valorizzazioni').select('perdita').eq('id', reso.righe[0]).single())).perdita).toBe(-1);
    // annullando la nota il reso torna al valore scritto
    await ok(db.from('fatture').update({ stato: 'annullata', motivo_annullo: 'prova' }).eq('id', nc));
    expect((await ok(db.from('valorizzazioni').select('perdita').eq('id', reso.righe[0]).single())).perdita).toBe(4);
    expect((await ok(db.from('documenti').select('nota_id').eq('id', reso.id).single())).nota_id).toBeNull();
    // senza fattura il reso esce in FIFO (lotto vecchio a 5,00) e, senza valore, non dà perdita
    const reso2 = await documento('TSTB', 'reso_fornitore', '2026-06-04', [{ articolo_id: a, quantita: 2, unita: 'KG' }], { fornitore_id: forn!.id });
    expect((await ok(db.from('valorizzazioni').select('importo, perdita').eq('id', reso2.righe[0]).single())))
      .toMatchObject({ importo: 10, perdita: 0 });
    // senza fornitore il reso non si salva
    const senza = await db.from('documenti').insert({ struttura_id: strutture.TSTB, tipo: 'reso_fornitore', data: '2026-06-04' });
    expect(senza.error?.code).toBe('23514');
  });

  it('distruzione: esce in FIFO sulle perdite (o sulla destinazione scelta), con il motivo', async () => {
    const a = await articolo('DISTR');
    const { data: motivo } = await db.from('motivi_distruzione').select('id').eq('nome', 'Scaduto').single();
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50 }]);
    const d = await documento('TSTB', 'distruzione', '2026-06-02',
      [{ articolo_id: a, quantita: 1, unita: 'KG' }, { articolo_id: a, quantita: 2, unita: 'KG', destinazione: 'cena' }],
      { motivo_id: motivo!.id });
    expect(await valore(d.righe[0])).toMatchObject({ importo: 5, effetto: 'scarico', destinazione: 'perdite' });
    expect(await valore(d.righe[1])).toMatchObject({ importo: 10, destinazione: 'cena' });
    expect(await giacenza('TSTB', a)).toMatchObject({ quantita: 7, valore: 35 });
  });

  // 12/12/2026 (migrazione 30)
  it('un omaggio non diventa l\'ultimo costo noto: scoperto e DDT senza prezzo restano al costo vero', async () => {
    const a = await articolo('OMAG');
    const { data: forn } = await db.from('fornitori').select('id').limit(1).single();
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 1, unita: 'KG', importo: 2 }]);
    await documento('TSTB', 'spostamento', '2026-06-02', [{ articolo_id: a, quantita: 1, unita: 'KG', destinazione: 'pranzo' }]);
    await documento('TSTB', 'carico_manuale', '2026-06-03', [{ articolo_id: a, quantita: 1, unita: 'KG', importo: 0 }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-04', [{ articolo_id: a, quantita: 4, unita: 'KG', destinazione: 'pranzo' }]);
    expect(await valore(s.righe[0])).toMatchObject({ importo: 6, provvisorio: true });
    await documento('TSTB', 'carico_ddt', '2026-06-05', [{ articolo_id: a, quantita: 5, unita: 'KG', importo: null }],
      { fornitore_id: forn!.id, numero_ddt: `O${giro}` });
    expect(await valore(s.righe[0])).toMatchObject({ importo: 6, provvisorio: true });
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 2, valore: 4 });
  });

  it('costo sotto il centesimo: nessuna uscita negativa, la somma torna', async () => {
    const a = await articolo('MILL', { um_acquisto: 'PZ', um_uscita: 'PZ' });
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'PZ', importo: 0.06 }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-02', Array.from({ length: 10 }, () => ({ articolo_id: a, quantita: 1, unita: 'PZ', destinazione: 'pranzo' })));
    const v = (await Promise.all(s.righe.map(valore))).map((x) => x.importo);
    expect(v).toEqual([0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0, 0, 0, 0]);
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 0, valore: 0 });
  });

  it('reso dal reparto: rientra al costo con cui era uscito, speso negativo nel giorno del reso', async () => {
    const a = await articolo('RR');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50 }]);
    await documento('TSTB', 'carico_manuale', '2026-06-02', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 60 }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-03', [{ articolo_id: a, quantita: 12, unita: 'KG', destinazione: 'pranzo' }]);
    expect((await valore(s.righe[0])).importo).toBe(62);
    // 2 kg tornano dalla cucina: 62,00 / 12 × 2 = 10,33 €
    const r = await documento('TSTB', 'reso_reparto', '2026-06-05',
      [{ articolo_id: a, quantita: 2, unita: 'KG', destinazione: 'pranzo', riga_origine_id: s.righe[0] }],
      { reparto_id: reparti.TSTB, ricevuto_da: 'Mario Rossi' });
    expect(await valore(r.righe[0])).toEqual({ importo: -10.33, provvisorio: false, effetto: 'reso_reparto', destinazione: 'pranzo' });
    const v = await ok(db.from('valorizzazioni').select('data, quantita_uscita, reparto_id').eq('id', r.righe[0]).single());
    expect(v).toEqual({ data: '2026-06-05', quantita_uscita: -2, reparto_id: reparti.TSTB });
    // lo spostamento d'origine non cambia (i giorni passati restano come sono)
    expect((await valore(s.righe[0])).importo).toBe(62);
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 10, valore: 58.33 });
    // reso senza origine: ultimo costo d'acquisto (6,00), che il reso precedente non ha cambiato
    const r2 = await documento('TSTB', 'reso_reparto', '2026-06-06', [{ articolo_id: a, quantita: 1, unita: 'KG' }], { reparto_id: reparti.TSTB });
    expect(await valore(r2.righe[0])).toMatchObject({ importo: -6, effetto: 'reso_reparto', destinazione: null });
    // la merce rientrata riesce in FIFO dopo i lotti più vecchi: 8 kg a 6,00 + 1 kg a 62/12
    const s2 = await documento('TSTB', 'spostamento', '2026-06-07', [{ articolo_id: a, quantita: 9, unita: 'KG', destinazione: 'cena' }]);
    expect((await valore(s2.righe[0])).importo).toBe(53.17);
  });

  it('reso dal reparto: reparto obbligatorio e origine dello stesso articolo e reparto', async () => {
    const a = await articolo('RR2');
    const b = await articolo('RR3');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 5, unita: 'KG', importo: 20 }]);
    const s = await documento('TSTB', 'spostamento', '2026-06-02', [{ articolo_id: a, quantita: 5, unita: 'KG' }]);
    await expect(documento('TSTB', 'reso_reparto', '2026-06-03', [])).rejects.toThrow();
    await expect(
      documento('TSTB', 'reso_reparto', '2026-06-03', [{ articolo_id: b, quantita: 1, unita: 'KG', riga_origine_id: s.righe[0] }], { reparto_id: reparti.TSTB }),
    ).rejects.toThrow(/origine/);
    // in un altro documento l'origine si azzera da sola
    const c = await documento('TSTB', 'carico_manuale', '2026-06-04', [{ articolo_id: a, quantita: 1, unita: 'KG', importo: 4, riga_origine_id: s.righe[0] }]);
    expect((await ok(db.from('righe_documento').select('riga_origine_id').eq('id', c.righe[0]).single())).riga_origine_id).toBeNull();
  });

  it('inventario: aperto non conta; chiuso porta la giacenza alla contata (ammanco sulle perdite, eccedenza all\'ultimo costo)', async () => {
    const a = await articolo('INV');
    const b = await articolo('INV2');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50 }, { articolo_id: b, quantita: 4, unita: 'KG', importo: 8 }]);
    await documento('TSTB', 'carico_manuale', '2026-06-02', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 60 }]);
    await documento('TSTB', 'spostamento', '2026-06-03', [{ articolo_id: a, quantita: 12, unita: 'KG', destinazione: 'pranzo' }]);
    // restano 8 kg a 6,00 = 48,00 €; inventario del 4 giugno alle 10 (ora di Roma), contati 6,5 kg
    const inv = await documento('TSTB', 'inventario', '2026-01-01', [{ articolo_id: a, quantita: 6.5, unita: 'KG' }],
      { ora_riferimento: '2026-06-04T08:00:00Z' });
    const d = await ok(db.from('documenti').select('data, stato').eq('id', inv.id).single());
    expect(d).toEqual({ data: '2026-06-04', stato: 'aperto' });
    expect((await ok(db.from('valorizzazioni').select('id').eq('id', inv.righe[0]))).length).toBe(0);
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 8, valore: 48 });

    await ok(db.from('documenti').update({ stato: 'chiuso' }).eq('id', inv.id));
    expect(await valore(inv.righe[0])).toEqual({ importo: 9, provvisorio: false, effetto: 'rettifica', destinazione: 'perdite' });
    expect((await ok(db.from('valorizzazioni').select('quantita_uscita').eq('id', inv.righe[0]).single())).quantita_uscita).toBe(1.5);
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 6.5, valore: 39 });
    // l'articolo non contato non cambia (inventario parziale)
    expect(await giacenza('TSTB', b)).toEqual({ quantita: 4, valore: 8 });

    // correzione del conteggio (9 kg): eccedenza di 1 kg all'ultimo costo, riduce le perdite
    await ok(db.from('righe_documento').update({ quantita: 9 }).eq('id', inv.righe[0]));
    expect(await valore(inv.righe[0])).toMatchObject({ importo: -6, effetto: 'rettifica', destinazione: 'perdite' });
    expect((await ok(db.from('valorizzazioni').select('quantita_uscita').eq('id', inv.righe[0]).single())).quantita_uscita).toBe(-1);
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 9, valore: 54 });

    // movimento dello stesso giorno registrato dopo l'ora dell'inventario: viene dopo, la differenza non cambia
    await documento('TSTB', 'spostamento', '2026-06-04', [{ articolo_id: a, quantita: 2, unita: 'KG', destinazione: 'cena' }],
      { creato_il: '2026-06-04T10:00:00Z' });
    expect((await valore(inv.righe[0])).importo).toBe(-6);
    expect((await giacenza('TSTB', a)).quantita).toBe(7);
    // movimento del giorno prima registrato tardi: la teorica cambia e la differenza si ricalcola (8 → 7 teorici, 9 contati)
    await documento('TSTB', 'spostamento', '2026-06-03', [{ articolo_id: a, quantita: 1, unita: 'KG', destinazione: 'cena' }]);
    expect(await valore(inv.righe[0])).toMatchObject({ importo: -12, effetto: 'rettifica' });
    expect((await giacenza('TSTB', a)).quantita).toBe(7);

    // riaperto non conta più
    await ok(db.from('documenti').update({ stato: 'aperto' }).eq('id', inv.id));
    expect((await ok(db.from('valorizzazioni').select('id').eq('id', inv.righe[0]))).length).toBe(0);
    expect((await giacenza('TSTB', a)).quantita).toBe(5);
  });

  it('inventario: due nello stesso giorno con un movimento in mezzo (ordine per ora)', async () => {
    const a = await articolo('INV4');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 50 }]);
    const i1 = await documento('TSTB', 'inventario', '2026-01-01', [{ articolo_id: a, quantita: 9, unita: 'KG' }],
      { ora_riferimento: '2026-06-02T08:00:00Z', stato: 'chiuso' });
    await documento('TSTB', 'spostamento', '2026-06-02', [{ articolo_id: a, quantita: 1, unita: 'KG' }], { creato_il: '2026-06-02T09:00:00Z' });
    const i2 = await documento('TSTB', 'inventario', '2026-01-01', [{ articolo_id: a, quantita: 7, unita: 'KG' }],
      { ora_riferimento: '2026-06-02T10:00:00Z', stato: 'chiuso' });
    // 10 → 9 (ammanco 1), spostamento → 8, contati 7 (ammanco 1)
    expect((await ok(db.from('valorizzazioni').select('quantita_uscita').eq('id', i1.righe[0]).single())).quantita_uscita).toBe(1);
    expect((await ok(db.from('valorizzazioni').select('quantita_uscita').eq('id', i2.righe[0]).single())).quantita_uscita).toBe(1);
    expect((await giacenza('TSTB', a)).quantita).toBe(7);
  });

  it('inventario di reparto: non tocca giacenze né valorizzazioni; valore all’ultimo costo; si conta anche zero (Fase 4c)', async () => {
    const a = await articolo('INVR');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 10, unita: 'KG', importo: 30 }]);
    await documento('TSTB', 'spostamento', '2026-06-02', [{ articolo_id: a, quantita: 4, unita: 'KG' }]);
    const prima = await giacenza('TSTB', a);
    expect(prima).toEqual({ quantita: 6, valore: 18 });
    // senza reparto non si registra
    await expect(documento('TSTB', 'inventario_reparto', '2026-01-01', [], { ora_riferimento: '2026-06-03T08:00:00Z' })).rejects.toThrow(/documenti_check/);
    const inv = await documento('TSTB', 'inventario_reparto', '2026-01-01',
      [{ articolo_id: a, quantita: 1.5, unita: 'KG', importo: 999 }, { articolo_id: a, quantita: 0, unita: 'KG' }],
      { ora_riferimento: '2026-06-03T08:00:00Z', stato: 'chiuso', reparto_id: reparti.TSTB });
    const righe = await ok(db.from('righe_documento').select('id, importo').in('id', inv.righe).order('quantita', { ascending: false }));
    expect(righe.map((r) => r.importo)).toEqual([4.5, 0]);
    const d = await ok(db.from('documenti').select('data, stato, reparto_id').eq('id', inv.id).single());
    expect(d).toEqual({ data: '2026-06-03', stato: 'chiuso', reparto_id: reparti.TSTB });
    expect((await ok(db.from('valorizzazioni').select('id').in('id', inv.righe))).length).toBe(0);
    expect(await giacenza('TSTB', a)).toEqual(prima);
    // correzione della quantità: il valore si ricalcola
    await ok(db.from('righe_documento').update({ quantita: 2 }).eq('id', righe[0].id).select('id'));
    expect((await ok(db.from('righe_documento').select('importo').eq('id', righe[0].id).single())).importo).toBe(6);
  });

  it('inventario: si conta anche zero (le altre righe no); più righe dello stesso articolo si sommano', async () => {
    const a = await articolo('INV3');
    await documento('TSTB', 'carico_manuale', '2026-06-01', [{ articolo_id: a, quantita: 5, unita: 'KG', importo: 20 }]);
    await expect(documento('TSTB', 'spostamento', '2026-06-02', [{ articolo_id: a, quantita: 0, unita: 'KG' }])).rejects.toThrow(/maggiore di zero/);
    const inv = await documento('TSTB', 'inventario', '2026-01-01', [{ articolo_id: a, quantita: 0, unita: 'KG' }],
      { ora_riferimento: '2026-06-05T08:00:00Z', stato: 'chiuso' });
    expect(await valore(inv.righe[0])).toMatchObject({ importo: 20, effetto: 'rettifica' });
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 0, valore: 0 });
    // un secondo conteggio dello stesso articolo (altro scaffale): 0 + 3 = 3 kg
    const [x] = await ok(db.from('righe_documento').insert({ documento_id: inv.id, struttura_id: strutture.TSTB, articolo_id: a, quantita: 3, unita: 'KG' }).select('id'));
    expect(await valore(inv.righe[0])).toMatchObject({ importo: 8 });
    expect((await ok(db.from('valorizzazioni').select('id').eq('id', x.id))).length).toBe(0);
    expect(await giacenza('TSTB', a)).toEqual({ quantita: 3, valore: 12 });
  });

  it('carico da DDT: fornitore e numero obbligatori; senza prezzo solo nel DDT', async () => {
    const a = await articolo('DDT2');
    const senza = await db.from('documenti').insert({ struttura_id: strutture.TSTB, tipo: 'carico_ddt', data: '2026-06-01' });
    expect(senza.error?.code).toBe('23514');
    const c = await documento('TSTB', 'carico_manuale', '2026-06-01', []);
    const r = await db.from('righe_documento').insert({ documento_id: c.id, struttura_id: strutture.TSTB, articolo_id: a, quantita: 1, unita: 'KG' });
    expect(r.error?.code).toBe('23502');
  });

  it('numerazione per struttura, tipo e anno, senza buchi', async () => {
    const a = await articolo('NUM');
    const d1 = await documento('TSTB', 'spostamento', '2027-01-02', [{ articolo_id: a, quantita: 1, unita: 'KG' }]);
    const d2 = await documento('TSTB', 'spostamento', '2027-01-03', [{ articolo_id: a, quantita: 1, unita: 'KG' }]);
    expect(d1.anno).toBe(2027);
    expect(d2.numero).toBe(d1.numero + 1);
  });
});
