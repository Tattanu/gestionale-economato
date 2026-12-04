// Fase 5c-1 — libro allergeni completo (decisioni del 03/12/2026).
// Nel ricettario di ALFA dell'anno: un piatto con un prodotto verificato (glutine), un semilavorato segnato «solo
// semilavorato» (non compare, ma il piatto ne prende il latte) e un piatto con un prodotto da verificare (in rosso).
// Lo chef apre il libro, vede i pallini, sceglie le lingue, stampa il PDF (dopo l'avviso dei piatti da verificare) e
// scarica l'Excel.
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

async function accedi(page: Page, chi: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email(chi));
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test.describe.configure({ mode: 'serial' });
const sigla = `L${Date.now().toString().slice(-6)}`;
const piatto = `Gnocchi libro prova ${sigla}`;
const base = `Salsa libro prova ${sigla}`;
const dolce = `Dolce libro prova ${sigla}`;
const anno = new Date().getFullYear();

test.beforeAll(async () => {
  const s = servizio();
  const [alfa] = await ok(s.from('strutture').select('id').eq('codice', 'ALFA'));
  const verificato = new Date().toISOString();
  const art = async (codice: string, descrizione: string, allergeni: string | null, verificata: boolean) =>
    (await ok(s.from('articoli').insert({ codice: `${codice}-${sigla}`, descrizione: `${descrizione} ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG', allergeni, allergeni_verificati_il: verificata ? verificato : null }).select('id')))[0].id as string;
  const ing = async (nome: string, articolo: string) => {
    const [i] = await ok(s.from('ingredienti').insert({ nome: `${nome} ${sigla}` }).select('id'));
    await ok(s.from('ingredienti_articoli').insert({ ingrediente_id: i.id, articolo_id: articolo }));
    return i.id as string;
  };
  const farina = await ing('Farina libro prova', await art('LIB-F', 'Farina libro', 'glutine', true));
  const panna = await ing('Panna libro prova', await art('LIB-P', 'Panna libro', 'latte', true));
  const crema = await ing('Crema libro prova', await art('LIB-C', 'Crema libro', null, false));
  let [rc] = await ok(s.from('ricettari').select('id').eq('struttura_id', alfa.id).eq('anno', anno));
  if (!rc) [rc] = await ok(s.from('ricettari').insert({ struttura_id: alfa.id, anno }).select('id'));
  const ric = async (nome: string, extra: Record<string, unknown> = {}) =>
    (await ok(s.from('ricette').insert({ ricettario_id: rc.id, struttura_id: alfa.id, nome, ...extra }).select('id')))[0].id as string;
  const riga = (ricetta_id: string, campi: Record<string, string>, ordine: number) =>
    ok(s.from('righe_ricetta').insert({ ricetta_id, struttura_id: alfa.id, ordine, ...campi }));
  const salsa = await ric(base, { solo_semilavorato: true });
  await riga(salsa, { ingrediente_id: panna }, 0);
  const gnocchi = await ric(piatto, { nomi: { en: `Gnocchi book test ${sigla}` } });
  await riga(gnocchi, { ingrediente_id: farina }, 0);
  await riga(gnocchi, { semilavorato_id: salsa }, 1);
  const d = await ric(dolce);
  await riga(d, { ingrediente_id: crema }, 0);
});

test.afterAll(async () => {
  const s = servizio();
  await s.from('ricette').update({ attivo: false }).like('nome', `%${sigla}%`);
  await s.from('ingredienti').update({ attivo: false }).like('nome', `%${sigla}%`);
});

test('lo chef apre il libro: pallini, semilavorati esclusi, piatti da verificare in rosso, PDF ed Excel', async ({ page }) => {
  await accedi(page, 'chefAlfa');
  await page.getByRole('main').getByRole('link', { name: 'Libro allergeni' }).click();
  await expect(page.getByRole('heading', { name: 'Libro allergeni' })).toBeVisible();
  await page.getByPlaceholder('Cerca nella tabella').fill(sigla);

  const riga = page.getByRole('row').filter({ hasText: piatto });
  await expect(riga).toBeVisible({ timeout: 30_000 });
  // glutine dalla farina, latte dal semilavorato
  await expect(riga.getByLabel('Glutine')).toBeVisible();
  await expect(riga.getByLabel('Latte')).toBeVisible();
  await expect(riga.getByLabel('Uova')).toHaveCount(0);
  await expect(riga).toContainText(`Gnocchi book test ${sigla}`);
  await expect(page.getByRole('row').filter({ hasText: base })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: dolce })).toContainText('da verificare');
  await expect(page.getByTestId('libro-da-verificare')).toBeVisible();

  // senza inglese il nome inglese sparisce; la scelta resta dopo il ricaricamento
  await page.getByText('Inglese', { exact: true }).click();
  await expect(riga).not.toContainText(`Gnocchi book test ${sigla}`);
  await page.reload();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  await page.getByPlaceholder('Cerca nella tabella').fill(sigla);
  await expect(page.getByRole('row').filter({ hasText: piatto })).not.toContainText(`Gnocchi book test ${sigla}`);
  await page.getByText('Inglese', { exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: piatto })).toContainText(`Gnocchi book test ${sigla}`);

  // PDF: prima l'avviso dei piatti da verificare
  await page.getByRole('button', { name: 'Stampa il libro (PDF)' }).click();
  await expect(page.getByRole('dialog')).toContainText('da verificare');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Stampa lo stesso' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Libro allergeni .*\.pdf$/);
  const [xlsx] = await Promise.all([page.waitForEvent('download'), (async () => {
    await page.getByRole('button', { name: 'Libro in Excel' }).click();
    await page.getByRole('button', { name: 'Esporta lo stesso' }).click();
  })()]);
  expect(xlsx.suggestedFilename()).toMatch(/^Libro allergeni .*\.xlsx$/);

  // Fase 5c-3: file per i cartellini elettronici, con il codice fisso messo dal server
  const s = servizio();
  const [{ codice }] = await ok(s.from('ricette').select('codice').eq('nome', piatto));
  expect(codice).toMatch(/^P[0-9A-F]{8}$/);
  await page.reload();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Per i cartellini elettronici' }).click();
  const [csv] = await Promise.all([page.waitForEvent('download'), (async () => {
    await page.getByRole('menuitem', { name: 'File CSV' }).click();
    await page.getByRole('button', { name: 'Esporta lo stesso' }).click();
  })()]);
  expect(csv.suggestedFilename()).toMatch(/^Cartellini elettronici .*\.csv$/);
  const testo = (await readFile(await csv.path(), 'utf-8')).replace(/^﻿/, '');
  const [testa, ...righe] = testo.trim().split('\r\n');
  expect(testa.startsWith('Codice;Categoria;Nome;Nome (inglese)')).toBe(true);
  const celle = righe.find((r) => r.includes(piatto))!.split(';');
  expect(celle[0]).toBe(codice);
  const col = (nome: string) => testa.split(';').indexOf(nome);
  expect(celle[col('Glutine')]).toBe('Sì');
  expect(celle[col('Latte')]).toBe('Sì');
  expect(celle[col('Uova')]).toBe('No');
  expect(celle[col('Allergeni (inglese)')]).toBe('Gluten, Milk');
});
