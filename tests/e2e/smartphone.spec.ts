// Interfaccia per smartphone (03/12/2026): barra in alto su una riga, campi interi, barre nascoste mentre si scrive.
import { devices, expect, test, type Page } from '@playwright/test';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');
const { defaultBrowserType: _tipo, ...telefono } = devices['Pixel 7'];
test.use(telefono);

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === 'economoAlfa').email);
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test('barra in alto su una riga, Guida e Aspetto nel menu, ricerca a tutto schermo', async ({ page }) => {
  await entra(page);
  const barra = page.locator('.mantine-AppShell-header');
  expect((await barra.boundingBox())!.height).toBeLessThanOrEqual(60);
  await expect(barra.getByRole('button', { name: 'Guida' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('button', { name: 'Guida' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aspetto' })).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Cerca nel programma' }).click();
  await page.getByTestId('ricerca-globale').fill('giacenze');
  await page.getByRole('option', { name: /Giacenze/ }).first().click();
  await expect(page).toHaveURL(/giacenze/);
  await expect(page.getByTestId('ricerca-globale')).toHaveCount(0);
});

test('documento: campi interi nello schermo, barre nascoste solo con la tastiera aperta', async ({ page }) => {
  await entra(page);
  await page.goto('/magazzino');
  await page.getByRole('button', { name: 'Nuovo spostamento' }).click();
  const larghezza = page.viewportSize()!.width;
  for (const nome of ['Data', 'Chi riceve', 'Note']) {
    const box = (await page.getByLabel(nome, { exact: true }).first().boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(larghezza);
    expect(box.width).toBeGreaterThan(larghezza * 0.7);
  }
  // nel campo, ma senza tastiera: le barre restano
  const schermo = page.viewportSize()!;
  await page.getByRole('combobox', { name: 'Chi riceve' }).click();
  await page.waitForTimeout(300);
  await expect(page.locator('.barra-salva')).toBeVisible();
  // si apre la tastiera (lo schermo utile si accorcia): le barre si nascondono
  await page.setViewportSize({ width: schermo.width, height: Math.round(schermo.height * 0.55) });
  await expect(page.locator('.mantine-AppShell-header')).not.toBeInViewport();
  await expect(page.locator('.barra-salva')).toBeHidden();
  // la tastiera si chiude con «indietro», il cursore resta nel campo: «Salva» torna subito (03/12/2026)
  await page.setViewportSize(schermo);
  await expect(page.getByRole('combobox', { name: 'Chi riceve' })).toBeFocused();
  await expect(page.locator('.mantine-AppShell-header')).toBeInViewport();
  await expect(page.locator('.barra-salva')).toBeVisible();
});

test('tabelle come schede: niente scorrimento di lato, ordinamento dal menu', async ({ page }) => {
  await entra(page);
  await page.goto('/giacenze');
  const schede = page.getByTestId('tabella-schede');
  await expect(schede.getByTestId('scheda-riga').first()).toBeVisible();
  await expect(page.locator('table')).toHaveCount(0);
  const largaPagina = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largaPagina).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.getByLabel('Ordina per').first().click();
  await page.getByRole('option', { name: 'Valore', exact: true }).click();
  await expect(page.getByRole('button', { name: "Inverti l'ordine" })).toHaveText(/crescente/);
});
