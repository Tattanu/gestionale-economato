// Manuale completo (richiesta del 20/10/2026): si apre dal menu, dalla Guida e dalla barra di ricerca;
// ricerca nel testo con le parole evidenziate; i collegamenti portano alla sezione. Non cambia dati.
import { expect, test } from '@playwright/test';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

test('manuale: dalla Guida, ricerca nel testo, collegamento dalla barra di ricerca', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill(email('magazziniereAlfa'));
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  // dalla Guida rapida
  await page.getByRole('button', { name: 'Guida' }).click();
  await page.getByRole('link', { name: /Apri il manuale completo/ }).click();
  await expect(page).toHaveURL(/\/manuale$/);
  await expect(page.getByRole('heading', { name: 'Manuale del gestionale di economato' })).toBeVisible();
  await expect(page.getByTestId('capitolo-introduzione')).toBeVisible();
  await page.screenshot({ path: 'test-results/manuale.png' });

  // ricerca nel manuale: restano le sezioni con le parole, evidenziate
  await page.getByRole('textbox', { name: 'Cerca nel manuale' }).fill('pane mese');
  await expect(page.getByTestId('manuale-trovate')).toContainText('sezion');
  await expect(page.locator('#ddt-fattura')).toBeVisible();
  await expect(page.locator('#ddt-fattura mark').first()).toBeVisible();
  await expect(page.getByTestId('capitolo-glossario')).toHaveCount(0);

  // dalla barra di ricerca in alto a una sezione
  await page.getByRole('textbox', { name: 'Cerca nel manuale' }).fill('');
  const barra = page.getByRole('textbox', { name: 'Cerca nel programma' });
  await barra.fill('fifo fefo');
  await page.getByRole('option', { name: /Valore delle uscite: FIFO e FEFO/ }).click();
  await expect(page).toHaveURL(/\/manuale#fifo$/);
  await expect(page.locator('#fifo')).toBeInViewport();
});
