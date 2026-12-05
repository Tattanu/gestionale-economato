// Prototipo del menu in aree (richiesta dell'utente del 05/12/2026): modi A e B, «＋ Nuovo», preferiti, barra in basso.
// Ogni prova rimette il modo «Come oggi» alla fine: la scelta resta sull'utente e le altre prove usano il menu di prima.
import { devices, expect, test, type Page } from '@playwright/test';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === 'economoBeta').email);
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

const navbar = (pagina: Page) => pagina.locator('.mantine-AppShell-navbar');
async function menuAperto(pagina: Page) {
  return ((await navbar(pagina).boundingBox())?.x ?? -1) >= 0;
}
/** Sugli schermi stretti il menu sta chiuso a lato: si apre con «Menu» (e si chiude da solo scegliendo una pagina). */
async function apriMenu(pagina: Page) {
  if (!(await menuAperto(pagina))) {
    await pagina.getByRole('button', { name: 'Menu' }).click();
    await expect.poll(() => menuAperto(pagina)).toBe(true);
  }
}
async function chiudiMenu(pagina: Page) {
  const tasto = pagina.getByRole('button', { name: 'Menu' });
  if ((await tasto.isVisible()) && (await menuAperto(pagina))) {
    await tasto.click();
    await expect.poll(() => menuAperto(pagina)).toBe(false);
  }
}
async function scegliModo(pagina: Page, etichetta: string) {
  await apriMenu(pagina);
  await pagina.getByTestId('scelta-modo').locator('label').filter({ hasText: etichetta }).click();
  await expect(pagina.getByRole('radio', { name: etichetta })).toBeChecked();
  await chiudiMenu(pagina);
  await inviato(pagina);
}
/** La scelta resta sull'utente: prima di chiudere la prova deve essere arrivata al server. */
async function inviato(pagina: Page) {
  await pagina.waitForTimeout(500);
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 30_000 });
}

test('modo A: pagina d\'area con le azioni, «＋ Nuovo», preferiti', async ({ page }) => {
  await entra(page);
  try {
    await scegliModo(page, 'A · aree con tasti');
    const menu = page.getByTestId('menu-voci');
    await apriMenu(page);
    await menu.getByRole('link', { name: /Magazzino e reparti/ }).click();
    await expect(page).toHaveURL(/\/area\/magazzino$/);
    await expect(page.getByTestId('azioni-area').getByRole('link', { name: /Nuovo spostamento/ })).toBeVisible();
    // un giro interrotto può aver lasciato Giacenze tra i preferiti: si parte da zero
    const togli = page.getByRole('main').getByRole('button', { name: 'Togli dai preferiti: Giacenze' });
    if (await togli.isVisible()) await togli.click();
    await page.getByRole('main').getByRole('button', { name: 'Aggiungi ai preferiti: Giacenze' }).click();
    await apriMenu(page);
    await expect(menu.getByText('★ Preferiti')).toBeVisible();
    await chiudiMenu(page);
    await page.getByTestId('azioni-area').getByRole('link', { name: /Nuovo spostamento/ }).click();
    await expect(page).toHaveURL(/\/magazzino\/nuovo\/spostamento/);
    // «＋ Nuovo» in alto: tutte le azioni, divise per area
    await page.getByRole('button', { name: '＋ Nuovo' }).click();
    await expect(page.getByTestId('menu-nuovo').getByText('📥 Merce in entrata')).toBeVisible();
    await page.getByRole('menuitem', { name: 'Inventario del magazzino' }).click();
    await expect(page).toHaveURL(/\/magazzino\/nuovo\/inventario$/);
    await apriMenu(page);
    await menu.getByRole('button', { name: 'Togli dai preferiti: Giacenze' }).click();
    await expect(menu.getByText('★ Preferiti')).toHaveCount(0);
    await inviato(page);
  } finally {
    await scegliModo(page, 'Come oggi');
  }
});

test('modo B: gruppi apribili con le pagine', async ({ page }) => {
  await entra(page);
  try {
    await scegliModo(page, 'B · gruppi apribili');
    const menu = page.getByTestId('menu-voci');
    await apriMenu(page);
    await menu.getByText('💶 Costi e budget').click();
    await menu.getByRole('link', { name: 'Presenze', exact: true }).click();
    await expect(page).toHaveURL(/\/presenze$/);
    await apriMenu(page);
    await expect(menu.getByRole('link', { name: 'Report budget', exact: true })).toBeVisible();
  } finally {
    await scegliModo(page, 'Come oggi');
  }
});

test.describe('smartphone', () => {
  const { defaultBrowserType: _tipo, ...telefono } = devices['Pixel 7'];
  test.use(telefono);

  test('barra delle aree in basso nei modi A e B, assente con «Come oggi»', async ({ page }) => {
    await entra(page);
    await expect(page.getByTestId('barra-aree')).toHaveCount(0);
    try {
      await scegliModo(page, 'A · aree con tasti');
      const barra = page.getByTestId('barra-aree');
      await expect(barra).toBeVisible();
      await barra.getByRole('link', { name: 'Costi' }).click();
      await expect(page).toHaveURL(/\/area\/costi$/);
      await barra.getByRole('button', { name: 'Altro' }).click();
      await page.getByRole('menuitem', { name: /Impostazioni/ }).click();
      await expect(page).toHaveURL(/\/area\/impostazioni$/);
      await scegliModo(page, 'B · gruppi apribili');
      await barra.getByRole('button', { name: 'Magazzino' }).click();
      await page.getByRole('menuitem', { name: 'Giacenze' }).click();
      await expect(page).toHaveURL(/\/giacenze$/);
    } finally {
      await scegliModo(page, 'Come oggi');
    }
  });
});
