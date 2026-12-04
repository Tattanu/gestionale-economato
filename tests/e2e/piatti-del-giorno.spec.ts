// Fase 5c-2 — piatti del giorno per servizio e libro allergeni del giorno (decisioni del 03/12/2026).
// Il ricevimento (senza il permesso delle ricette) sceglie due piatti per un servizio di prova, il martedì dopo li
// copia con «Copia da…» (propone già la settimana prima), ne toglie uno e stampa il libro del giorno.
import { expect, test, type Page } from '@playwright/test';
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
const sigla = `G${Date.now().toString().slice(-6)}`;
const nomeServizio = `Merenda prova ${sigla}`;
const primo = `Crostata giorno prova ${sigla}`;
const secondo = `Macedonia giorno prova ${sigla}`;
const anno = new Date().getFullYear();
const giorno1 = `${anno}-07-06`;
const giorno2 = `${anno}-07-13`;
const giorno3 = `${anno}-07-20`;

test.beforeAll(async () => {
  const s = servizio();
  const [alfa] = await ok(s.from('strutture').select('id').eq('codice', 'ALFA'));
  const [a] = await ok(s.from('articoli').insert({ codice: `GIO-${sigla}`, descrizione: `Farina giorno ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG', allergeni: 'glutine', allergeni_verificati_il: new Date().toISOString() }).select('id'));
  const [ing] = await ok(s.from('ingredienti').insert({ nome: `Farina giorno prova ${sigla}` }).select('id'));
  await ok(s.from('ingredienti_articoli').insert({ ingrediente_id: ing.id, articolo_id: a.id }));
  let [rc] = await ok(s.from('ricettari').select('id').eq('struttura_id', alfa.id).eq('anno', anno));
  if (!rc) [rc] = await ok(s.from('ricettari').insert({ struttura_id: alfa.id, anno }).select('id'));
  for (const nome of [primo, secondo]) {
    const [r] = await ok(s.from('ricette').insert({ ricettario_id: rc.id, struttura_id: alfa.id, nome }).select('id'));
    await ok(s.from('righe_ricetta').insert({ ricetta_id: r.id, struttura_id: alfa.id, ingrediente_id: ing.id, ordine: 0 }));
  }
  await ok(s.from('servizi').insert({ nome: nomeServizio, ordine: 999 }));
});

test.afterAll(async () => {
  const s = servizio();
  await s.from('ricette').update({ attivo: false }).like('nome', `%${sigla}%`);
  await s.from('ingredienti').update({ attivo: false }).like('nome', `%${sigla}%`);
  await s.from('servizi').update({ attivo: false }).eq('nome', nomeServizio);
});

async function scegliServizio(page: Page) {
  await page.getByRole('combobox', { name: 'Servizio' }).click();
  await page.getByRole('option', { name: nomeServizio }).click();
}

test('il ricevimento sceglie i piatti, li copia la settimana dopo, ne toglie uno e stampa', async ({ page }) => {
  await accedi(page, 'ricevimentoAlfa');
  await page.goto(`/libro-allergeni?vista=giorno&data=${giorno1}`);
  await scegliServizio(page);
  await expect(page.getByText(`Nessun piatto per ${nomeServizio.toLowerCase()}`)).toBeVisible();

  await page.getByRole('button', { name: 'Scegli i piatti' }).click();
  const finestra = page.getByRole('dialog');
  await finestra.getByLabel('Cerca un piatto').fill(sigla);
  await finestra.getByLabel(primo).check();
  await finestra.getByLabel(secondo).check();
  await finestra.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('row').filter({ hasText: primo })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('row').filter({ hasText: secondo })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: primo }).getByLabel('Glutine')).toBeVisible();

  // la settimana dopo: «Copia da…» propone già il giorno di sette giorni prima e lo stesso servizio
  await page.getByRole('textbox', { name: 'Giorno', exact: true }).fill(giorno2);
  await expect(page.getByText(`Nessun piatto per ${nomeServizio.toLowerCase()}`)).toBeVisible();
  await page.getByRole('button', { name: 'Copia da…' }).click();
  await expect(page.getByTestId('piano-copia')).toContainText('Da aggiungere: 2');
  await page.getByRole('button', { name: 'Copia 2 piatti' }).click();
  await expect(page.getByRole('row').filter({ hasText: secondo })).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Scegli i piatti' }).click();
  await page.getByRole('dialog').getByLabel('Cerca un piatto').fill(sigla);
  await page.getByRole('dialog').getByLabel(secondo).uncheck();
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('row').filter({ hasText: secondo })).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('row').filter({ hasText: primo })).toBeVisible();

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Stampa il libro (PDF)' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Libro allergeni del giorno .*\.pdf$/);

  // tutto il giorno (richiesta dell'utente del 04/12/2026): copia l'intera giornata, poi una scheda per servizio
  await page.getByRole('textbox', { name: 'Giorno', exact: true }).fill(giorno3);
  await page.getByRole('combobox', { name: 'Servizio' }).click();
  await page.getByRole('option', { name: 'Tutto il giorno' }).click();
  await page.getByRole('button', { name: 'Copia da…' }).click();
  await expect(page.getByTestId('piano-copia')).toContainText('Da aggiungere: 1');
  await page.getByRole('button', { name: 'Copia 1 piatti' }).click();
  const rigaPrimo = page.getByRole('row').filter({ hasText: primo });
  await expect(rigaPrimo).toContainText(nomeServizio, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Scegli i piatti' }).click();
  await page.getByRole('dialog').getByRole('tab', { name: new RegExp(`^${nomeServizio}`) }).click();
  await page.getByRole('dialog').getByLabel('Cerca un piatto').fill(sigla);
  await page.getByRole('dialog').getByLabel(secondo).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('row').filter({ hasText: secondo })).toContainText(nomeServizio, { timeout: 30_000 });
  const [tutto] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Stampa il libro (PDF)' }).click()]);
  expect(tutto.suggestedFilename()).toMatch(/tutto il giorno.*\.pdf$/);

  // sul server: il primo giorno ha ancora due piatti, il secondo uno solo
  const s = servizio();
  const conta = async (data: string) => (await ok(s.from('piatti_del_giorno').select('ricetta_id, servizi!inner(nome)').eq('data', data).eq('attivo', true).eq('servizi.nome', nomeServizio))).length;
  await expect.poll(() => conta(giorno1), { timeout: 60_000 }).toBe(2);
  await expect.poll(() => conta(giorno2), { timeout: 60_000 }).toBe(1);
  await expect.poll(() => conta(giorno3), { timeout: 60_000 }).toBe(2);
});
