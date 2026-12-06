// Rettifica inventariale da Excel e sistemazione delle differenze (scelte dell'utente del 06/12/2026). Tre articoli nuovi
// (2 €/kg, 10 kg caricati): A e B spostati in cucina (4 e 3 kg, pranzo), C mai spostato. Il magazziniere scarica il modulo
// dalle Giacenze, lo compila (A 7 = +1, B 5 = −2, C 9 = −1) e lo ricarica: si apre l'inventario con le differenze.
// Toglie l'eccedenza di A dallo spostamento (4 → 3 kg), aggiunge l'ammanco di B allo spostamento (3 → 5 kg) e quello di
// C a uno scarico nuovo in cucina all'ora dell'inventario. L'economo chiude: nessuna perdita, giacenze = contate.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import ExcelJS from 'exceljs';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const oggiRoma = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

async function entra(browser: Browser, chi: string): Promise<Page> {
  const pagina = await (await browser.newContext({ acceptDownloads: true })).newPage();
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email(chi));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  return pagina;
}

test('rettifica da Excel: modulo dalle giacenze, differenze sistemate sugli spostamenti, nessuna perdita', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const s = servizio();
  const alfa = (await ok(s.from('strutture').select('id').eq('codice', 'ALFA').single())).id as string;
  const cucina = (await ok(s.from('reparti').select('id').eq('struttura_id', alfa).eq('nome', 'Cucina').single())).id as string;
  const base = `RXL${Date.now().toString().slice(-6)}`;
  const art: Record<'A' | 'B' | 'C', { id: string; codice: string }> = {} as never;
  const spost: Record<string, string> = {};
  for (const k of ['A', 'B', 'C'] as const) {
    const codice = `${base}${k}`;
    const [a] = await ok(s.from('articoli').insert({ codice, descrizione: `Prova rettifica Excel ${k}`, um_acquisto: 'KG', um_uscita: 'KG' }).select('id'));
    art[k] = { id: a.id, codice };
    const [c] = await ok(s.from('documenti').insert({ struttura_id: alfa, tipo: 'carico_manuale', data: oggiRoma, note: 'Prova automatica rettifica Excel' }).select('id'));
    await ok(s.from('righe_documento').insert({ documento_id: c.id, struttura_id: alfa, articolo_id: a.id, unita: 'KG', quantita: 10, importo: 20 }).select('id'));
    if (k !== 'C') {
      const [d] = await ok(s.from('documenti').insert({ struttura_id: alfa, tipo: 'spostamento', data: oggiRoma, reparto_id: cucina, ricevuto_da: 'Prova automatica' }).select('id'));
      const [r] = await ok(s.from('righe_documento').insert({
        documento_id: d.id, struttura_id: alfa, articolo_id: a.id, unita: 'KG', quantita: k === 'A' ? 4 : 3, destinazione: 'pranzo',
      }).select('id'));
      spost[k] = r.id;
    }
  }
  const giacenza = async (k: 'A' | 'B' | 'C') => Number((await s.from('giacenze').select('quantita').eq('id', `${alfa}:${art[k].id}`).single()).data?.quantita);
  await expect.poll(() => giacenza('B'), { timeout: 30_000 }).toBe(7);

  // 1. il magazziniere scarica il modulo dalle Giacenze e lo compila solo nella colonna gialla
  const m = await entra(browser, 'magazziniereAlfa');
  await m.goto('/giacenze');
  await expect(m.getByRole('cell', { name: art.C.codice })).toBeVisible({ timeout: 60_000 });
  const [scaricato] = await Promise.all([m.waitForEvent('download'), m.getByTestId('rettifica-excel-scarica').click()]);
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.readFile(await scaricato.path());
  const foglio = libro.getWorksheet('Inventario')!;
  const testa = foglio.getRow(6).values as unknown[];
  const colQ = testa.indexOf('Quantità contata');
  expect(colQ).toBeGreaterThan(0);
  const contate: Record<string, number> = { [art.A.codice]: 7, [art.B.codice]: 5, [art.C.codice]: 9 };
  let trovate = 0;
  foglio.eachRow((riga, n) => {
    if (n <= 6) return;
    const q = contate[String(riga.getCell(1).value)];
    if (q !== undefined) { riga.getCell(colQ).value = q; trovate++; }
  });
  expect(trovate).toBe(3);
  const compilato = info.outputPath('modulo-compilato.xlsx');
  await libro.xlsx.writeFile(compilato);

  // 2. lo ricarica: riassunto, ora proposta, inventario aperto con le differenze
  await m.getByTestId('rettifica-excel-carica').click();
  await m.getByRole('dialog').locator('input[type=file]').setInputFiles(compilato);
  await expect(m.getByTestId('rettifica-excel-riassunto')).toContainText('3 articoli contati');
  await expect(m.getByTestId('rettifica-excel-ora')).not.toHaveValue('');
  await m.getByTestId('rettifica-excel-conferma').click();
  await expect(m.getByTestId('stato-inventario')).toHaveText('Aperto', { timeout: 30_000 });
  await expect(m.getByTestId(`differenza-${art.A.codice}`)).toContainText('+1');
  await expect(m.getByTestId(`differenza-${art.B.codice}`)).toContainText('−2');
  await expect(m.getByTestId(`differenza-${art.C.codice}`)).toContainText('−1');
  // gli spostamenti di prova devono essere arrivati al dispositivo (numerati) prima di sistemare
  await expect(m.getByTestId(`togli-${art.A.codice}`)).toBeEnabled({ timeout: 30_000 });

  // 3. sistemazione: eccedenza tolta dallo spostamento, ammanchi assegnati
  await m.getByTestId(`togli-${art.A.codice}`).click();
  await expect(m.getByTestId(`differenza-${art.A.codice}`)).toContainText('0', { timeout: 30_000 });
  await expect(m.getByTestId(`differenza-${art.A.codice}`)).not.toContainText('+1');
  await m.getByTestId(`assegna-${art.B.codice}`).click();
  await expect(m.getByRole('dialog')).toContainText('Ammanco di 2 KG');
  await m.getByTestId('conferma-assegna').click(); // proposto: lo spostamento in cucina
  await expect(m.getByTestId(`differenza-${art.B.codice}`)).not.toContainText('−2', { timeout: 30_000 });
  await m.getByTestId(`assegna-${art.C.codice}`).click();
  await m.getByTestId('scelta-nuovo').click();
  await m.getByTestId('nuovo-reparto').click();
  await m.getByRole('option', { name: 'Cucina' }).click();
  await m.getByTestId('nuovo-destinazione').click();
  await m.getByRole('option', { name: 'Pranzo' }).click();
  await m.getByTestId('conferma-assegna').click();
  await expect(m.getByTestId(`differenza-${art.C.codice}`)).not.toContainText('−1', { timeout: 30_000 });
  await expect(m.getByRole('button', { name: 'Chiudi inventario' })).toHaveCount(0); // chiude l'economo
  await expect(m.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  await expect.poll(async () => (await s.from('righe_documento').select('quantita_uscita').eq('id', spost.A).single()).data?.quantita_uscita, { timeout: 60_000 }).toBe(3);
  await expect.poll(async () => (await s.from('righe_documento').select('quantita_uscita').eq('id', spost.B).single()).data?.quantita_uscita, { timeout: 60_000 }).toBe(5);
  const { data: inv } = await s.from('documenti').select('id, ora_riferimento').eq('struttura_id', alfa).eq('tipo', 'inventario')
    .eq('note', 'Rettifica da modulo Excel').order('creato_il', { ascending: false }).limit(1).single();
  const { data: nuovo } = await s.from('righe_documento').select('quantita_uscita, destinazione, documenti!inner(tipo, reparto_id, ora_riferimento)')
    .eq('articolo_id', art.C.id).eq('documenti.tipo', 'spostamento').single();
  expect(nuovo).toMatchObject({ quantita_uscita: 1, destinazione: 'pranzo' });
  const doc = (nuovo as unknown as { documenti: { reparto_id: string; ora_riferimento: string } }).documenti;
  expect(doc.reparto_id).toBe(cucina);
  expect(new Date(doc.ora_riferimento).getTime()).toBeLessThan(new Date(inv!.ora_riferimento).getTime());

  // 4. l'economo chiude: nessuna differenza da valorizzare, giacenze = contate
  const e = await entra(browser, 'economoAlfa');
  await e.goto(`/magazzino/${inv!.id}`);
  await e.getByRole('button', { name: 'Chiudi inventario' }).click();
  await e.getByRole('button', { name: 'Sì, chiudi' }).click();
  await expect(e.getByTestId('stato-inventario')).toHaveText('Chiuso');
  for (const [k, q] of [['A', 7], ['B', 5], ['C', 9]] as const) await expect.poll(() => giacenza(k), { timeout: 60_000 }).toBe(q);
  const righeInv = await ok(s.from('righe_documento').select('id').eq('documento_id', inv!.id));
  await expect.poll(async () => (await s.from('valorizzazioni').select('quantita_uscita').in('id', righeInv.map((r) => r.id))).data?.map((v) => Number(v.quantita_uscita)), { timeout: 60_000 })
    .toEqual([0, 0, 0]);
});
