// Menu in aree (scelta dell'utente del 06/12/2026): pagina d'area con le azioni, «＋ Nuovo», preferiti, barra in basso.
import { devices, expect, test, type Page } from '@playwright/test';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';
import { apriArea, apriMenu, chiudiMenu, vociMenu } from './menu';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === 'economoBeta').email);
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}
/** I preferiti restano sull'utente: prima di chiudere la prova devono essere arrivati al server. */
async function inviato(pagina: Page) {
  await pagina.waitForTimeout(500);
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 30_000 });
}

test('pagina d\'area con le azioni, «＋ Nuovo», preferiti', async ({ page }) => {
  await entra(page);
  await apriMenu(page);
  await expect(vociMenu(page).getByRole('link', { name: '☀️ Oggi' })).toBeVisible();
  await apriArea(page, 'Magazzino e reparti');
  await expect(page).toHaveURL(/\/area\/magazzino$/);
  // la Guida spiega la pagina d'area (prima mostrava quella del Report)
  await page.getByRole('button', { name: 'Guida' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Pagina dell’area' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('azioni-area').getByRole('link', { name: /Nuovo spostamento/ })).toBeVisible();
  // un giro interrotto può aver lasciato Giacenze tra i preferiti: si parte da zero
  const togli = page.getByRole('main').getByRole('button', { name: 'Togli dai preferiti: Giacenze' });
  if (await togli.isVisible()) await togli.click();
  await page.getByRole('main').getByRole('button', { name: 'Aggiungi ai preferiti: Giacenze' }).click();
  await apriMenu(page);
  await expect(vociMenu(page).getByText('★ Preferiti')).toBeVisible();
  await chiudiMenu(page);
  await page.getByTestId('azioni-area').getByRole('link', { name: /Nuovo spostamento/ }).click();
  await expect(page).toHaveURL(/\/magazzino\/nuovo\/spostamento/);
  // «＋ Nuovo» in alto: tutte le azioni, divise per area
  await page.getByRole('button', { name: '＋ Nuovo' }).click();
  await expect(page.getByTestId('menu-nuovo').getByText('📥 Merce in entrata')).toBeVisible();
  await page.getByRole('menuitem', { name: 'Inventario del magazzino' }).click();
  await expect(page).toHaveURL(/\/magazzino\/nuovo\/inventario$/);
  await apriMenu(page);
  await vociMenu(page).getByRole('button', { name: 'Togli dai preferiti: Giacenze' }).click();
  await expect(vociMenu(page).getByText('★ Preferiti')).toHaveCount(0);
  await inviato(page);
});

test.describe('smartphone', () => {
  const { defaultBrowserType: _tipo, ...telefono } = devices['Pixel 7'];
  test.use(telefono);

  test('barra delle aree in basso sempre a portata di pollice', async ({ page }) => {
    await entra(page);
    const barra = page.getByTestId('barra-aree');
    await expect(barra).toBeVisible();
    await barra.getByRole('link', { name: 'Costi' }).click();
    await expect(page).toHaveURL(/\/area\/costi$/);
    await expect(barra.getByRole('link', { name: 'Costi' })).toHaveAttribute('aria-current', 'page');
    // le aree che non ci stanno si raggiungono scorrendo la barra (06/12/2026): niente menu «Altro»
    await expect(barra.getByRole('button', { name: 'Altro' })).toHaveCount(0);
    await expect(barra.getByTestId('barra-aree-altro')).toBeVisible();
    const impostazioni = barra.getByRole('link', { name: 'Impost.' });
    await impostazioni.scrollIntoViewIfNeeded();
    await impostazioni.click();
    await expect(page).toHaveURL(/\/area\/impostazioni$/);
    await expect(impostazioni).toBeInViewport();
    await expect(barra.getByTestId('barra-aree-altro')).toHaveCount(0);
    await barra.getByRole('link', { name: 'Oggi' }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

// Segnalazioni con i pallini (scelte dell'utente del 06/12/2026): «Oggi» ha una riga generica per categoria, l'area ha il
// pallino nel menu e la stessa segnalazione con il dettaglio, il tasto porta dove si risolve.
test('segnalazioni: riga in «Oggi», pallino sull\'area, dettaglio nella pagina d\'area', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill(UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === 'economoAlfa').email);
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  const AREA: Record<string, string> = {
    fatture: 'Merce in entrata', 'note-reso': 'Merce in entrata', presenze: 'Costi e budget',
    ddt: 'Magazzino e reparti', resi: 'Magazzino e reparti', 'non-attribuito': 'Magazzino e reparti', provvisori: 'Magazzino e reparti',
    'allergeni-prodotti': 'Cucina e allergeni',
  };
  const righe = page.locator('[data-testid^="avviso-"]');
  await righe.first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  let chiave = '';
  for (const r of await righe.all()) {
    const k = ((await r.getAttribute('data-testid')) ?? '').replace('avviso-', '');
    if (AREA[k]) { chiave = k; break; }
  }
  test.skip(!chiave, 'Nessuna segnalazione delle aree nei dati di prova');
  const riga = page.getByTestId(`avviso-${chiave}`);
  const n = (await riga.getByTestId('pallino').innerText()).trim();
  // in «Oggi» solo il titolo generico, nella pagina d'area anche il dettaglio
  const titolo = (await riga.locator('p').first().innerText()).trim();
  await expect(riga.locator('p')).toHaveCount(1);
  await apriMenu(page);
  const voce = vociMenu(page).getByRole('link', { name: new RegExp(AREA[chiave]) });
  await expect(voce.getByTestId('pallino')).toBeVisible();
  await voce.click();
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toContainText(AREA[chiave]);
  const nellArea = page.getByTestId('da-fare-area').getByTestId(`avviso-${chiave}`);
  await expect(nellArea).toContainText(titolo);
  await expect(nellArea.locator('p')).toHaveCount(2);
  await expect(nellArea.getByTestId('pallino')).toHaveText(n);
  // anche la scheda della pagina ha il pallino
  await expect(page.getByTestId('pagine-area').getByTestId('pallino').first()).toBeVisible();
  if (chiave === 'fatture') {
    await nellArea.getByRole('link').click();
    await expect(page).toHaveURL(/\/fatture$/);
    await expect(page.locator('tbody tr[data-evidenziata="true"]').first()).toBeVisible();
  }
});
