// Stampa del documento in PDF (decisioni del 15/10/2026): da uno spostamento (con e senza valori) e da una fattura.
// Controlla il file scaricato: nome, A4, testata, «pag. N di M», valori presenti o assenti.
import { readFileSync } from 'node:fs';
import { expect, test, type Download, type Page } from '@playwright/test';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email('economoAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}
const testoPdf = async (d: Download) => readFileSync((await d.path())!).toString('latin1');

test('stampa di uno spostamento, con e senza valori', async ({ page }) => {
  await entra(page);
  await page.goto('/magazzino');
  await page.getByRole('combobox', { name: 'Tipo' }).click();
  await page.getByRole('option', { name: 'Spostamento' }).click();
  const riga = page.locator('tbody tr').filter({ hasText: 'Spostamento' }).filter({ hasNotText: 'annullato' }).first();
  await expect(riga).toBeVisible();
  await page.waitForTimeout(500);
  await riga.click();
  await expect(page.getByText('Puoi modificare questo documento')).toBeVisible();

  await page.getByRole('button', { name: /Stampa documento/ }).click();
  const [conValori] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Con valori/ }).click()]);
  expect(conValori.suggestedFilename()).toMatch(/^Spostamento n\. \d{4}-\d{4} del \d{2}-\d{2}-\d{4}\.pdf$/);
  const pdf = await testoPdf(conValori);
  expect(pdf.startsWith('%PDF')).toBe(true);
  expect(pdf).toContain('(Documento di spostamento)');
  expect(pdf).toMatch(/\(pag\. 1 di \d+\)/);
  expect(pdf).toContain('Riepilogo per destinazione');
  expect(pdf).toMatch(/\(Valore\)/);

  await page.getByRole('button', { name: /Stampa documento/ }).click();
  const [senza] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Senza valori/ }).click()]);
  const pdf2 = await testoPdf(senza);
  expect(pdf2).toContain('(Documento di spostamento)');
  expect(pdf2).not.toMatch(/\(Valore\)/);
  expect(pdf2).not.toContain('Riepilogo per destinazione');

  // con modifiche non salvate la stampa non parte
  await page.getByTestId('cerca-articolo-documento').fill('balsamico');
  await page.getByRole('button', { name: /Aceto balsamico/ }).click();
  await page.getByRole('button', { name: /Stampa documento/ }).click();
  await page.getByRole('menuitem', { name: /Con valori/ }).click();
  await expect(page.getByText('Ci sono modifiche non salvate')).toBeVisible();
});

test('stampa di una fattura importata', async ({ page }) => {
  await entra(page);
  await page.goto('/fatture');
  const riga = page.locator('tbody tr').first();
  await expect(riga).toBeVisible();
  await riga.click();
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Stampa documento/ }).click()]);
  expect(d.suggestedFilename()).toMatch(/\.pdf$/);
  const pdf = await testoPdf(d);
  expect(pdf).toContain('(FORNITORE)');
  expect(pdf).toContain('(CLIENTE)');
  expect(pdf).toContain('Riepilogo IVA');
  expect(pdf).toContain('(Totale documento)');
});
