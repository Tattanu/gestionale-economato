// Tema chiaro/scuro, Guida, suggerimento dopo 5 secondi, modifica di un documento salvato, periodo predefinito.
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email('economoAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}
async function apriMenu(pagina: Page) {
  const menu = pagina.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
}

test('tema scuro scelto sul dispositivo e ricordato', async ({ page }) => {
  await entra(page);
  await page.getByRole('button', { name: 'Aspetto' }).click();
  await page.getByRole('menuitem', { name: /Scura/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark');
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Aspetto' }).click();
  await page.getByRole('menuitem', { name: /Chiara/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'light');
});

test('guida della pagina corrente, del programma e dell\'interfaccia', async ({ page }) => {
  await entra(page);
  await apriMenu(page);
  await page.getByTestId('menu-voci').getByRole('link', { name: 'Giacenze', exact: true }).click();
  await page.getByRole('button', { name: 'Guida' }).click();
  const guida = page.getByRole('dialog');
  await expect(guida.getByRole('heading', { name: 'Giacenze' })).toBeVisible();
  await guida.getByRole('tab', { name: 'Il programma' }).click();
  await expect(guida.getByText('Il percorso della merce')).toBeVisible();
  await guida.getByRole('tab', { name: 'Come si usa' }).click();
  await expect(guida.getByText(/Tieni fermo il mouse/)).toBeVisible();
});

test('suggerimento approfondito dopo 3 secondi fermi (mouse e dito)', async ({ page }) => {
  await entra(page);
  await apriMenu(page);
  await page.getByTestId('menu-voci').getByRole('link', { name: 'Giacenze', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Giacenze/ })).toBeVisible();
  const excel = page.getByRole('button', { name: 'Excel' });
  await excel.hover();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('aiuto-approfondito')).toHaveCount(0); // non prima dei 3 secondi
  await expect(page.getByTestId('aiuto-approfondito')).toContainText('Esporta in Excel', { timeout: 3000 });
  await page.mouse.click(5, 300);
  await expect(page.getByTestId('aiuto-approfondito')).toHaveCount(0);

  // titolo di colonna: spiegazione della colonna
  await page.getByRole('button', { name: /^Costo medio/ }).hover();
  await expect(page.getByTestId('aiuto-approfondito')).toContainText('il costo medio per unità', { timeout: 4500 });
  await page.mouse.click(5, 300);

  // dito fermo 3 secondi su «Filtri»: compare il suggerimento e il pulsante NON si attiva
  const filtri = page.getByRole('button', { name: 'Filtri' });
  const box = (await filtri.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(3300);
  await expect(page.getByTestId('aiuto-approfondito')).toContainText('Filtri per colonna');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  await expect(page.getByRole('textbox', { name: 'Filtro Codice' })).toHaveCount(0);
});

test('documento salvato: si aggiungono articoli sulla sua pagina, con avviso e barra Salva', async ({ page }) => {
  const s = createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  await entra(page);
  await apriMenu(page);
  await page.getByTestId('menu-voci').getByRole('link', { name: 'Magazzino', exact: true }).click();
  await page.getByRole('combobox', { name: 'Tipo' }).click();
  await page.getByRole('option', { name: 'Spostamento' }).click();
  const riga = page.locator('tbody tr').filter({ hasText: 'Spostamento' }).filter({ hasNotText: 'annullato' }).first();
  await expect(riga).toBeVisible();
  await page.waitForTimeout(500);
  await riga.click();
  await expect(page.getByText('Puoi modificare questo documento')).toBeVisible();
  const id = page.url().split('/').pop()!;
  const prima = (await s.from('righe_documento').select('id', { count: 'exact', head: true }).eq('documento_id', id)).count!;

  await expect(page.getByTestId('stato-modifiche')).toHaveText('Nessuna modifica da salvare');
  await page.getByTestId('cerca-articolo-documento').fill('balsamico');
  await page.getByRole('button', { name: /Aceto balsamico/ }).click();
  await page.getByRole('textbox', { name: 'Quantità' }).last().fill('0,5');
  await expect(page.getByTestId('stato-modifiche')).toHaveText('● Modifiche non salvate');
  await page.getByRole('button', { name: 'Salva modifiche' }).click();

  // resta sulla pagina del documento, senza modifiche in sospeso; la riga arriva nel cloud
  await expect(page).toHaveURL(new RegExp(`/magazzino/${id}$`));
  await expect(page.getByTestId('stato-modifiche')).toHaveText('Nessuna modifica da salvare', { timeout: 15_000 });
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  await expect.poll(async () => (await s.from('righe_documento').select('id', { count: 'exact', head: true }).eq('documento_id', id)).count, { timeout: 30_000 }).toBe(prima + 1);
});

test('Report e Magazzino si aprono sulla stagione intera fino a oggi', async ({ page }) => {
  await entra(page);
  await page.goto('/report'); // dopo l'accesso si apre la pagina principale
  const dal = await page.getByRole('textbox', { name: 'Dal', exact: true }).inputValue();
  const al = await page.getByRole('textbox', { name: 'Al', exact: true }).inputValue();
  expect(dal < al).toBe(true);
  await apriMenu(page);
  await page.getByTestId('menu-voci').getByRole('link', { name: 'Magazzino', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Dal', exact: true })).toHaveValue(dal);
  await expect(page.getByRole('textbox', { name: 'Al', exact: true })).toHaveValue(al);
});

test('su uno schermo basso «Esci» resta visibile e le voci del menu scorrono', async ({ page }) => {
  await entra(page);
  await page.setViewportSize({ width: 1280, height: 420 });
  await apriMenu(page);
  await expect(page.getByRole('button', { name: 'Esci' })).toBeInViewport();
  const ultimaVoce = page.getByTestId('menu-voci').getByRole('link', { name: 'Operazioni respinte', exact: true });
  await ultimaVoce.scrollIntoViewIfNeeded();
  await expect(ultimaVoce).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Esci' })).toBeInViewport();
});

test('suggerimento approfondito sulle voci del menu a sinistra', async ({ page }) => {
  await entra(page);
  await apriMenu(page);
  await page.getByTestId('menu-voci').getByRole('link', { name: 'Storia articolo', exact: true }).hover();
  await expect(page.getByTestId('aiuto-approfondito')).toContainText('Tutti i movimenti di un articolo', { timeout: 4500 });
});

test('togliere una riga dopo averne svuotato la quantità: annullata senza essere respinta', async ({ page }) => {
  const s = createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  await entra(page);
  await apriMenu(page);
  await page.getByTestId('menu-voci').getByRole('link', { name: 'Magazzino', exact: true }).click();
  const riga = page.locator('tbody tr').filter({ hasText: 'Spostamento' }).filter({ hasNotText: 'annullato' }).first();
  await expect(riga).toBeVisible();
  await page.waitForTimeout(500);
  await riga.click();
  await expect(page.getByText('Puoi modificare questo documento')).toBeVisible();

  // aggiunge una riga, la salva, poi la svuota e la toglie
  await page.getByTestId('cerca-articolo-documento').fill('balsamico');
  await page.getByRole('button', { name: /Aceto balsamico/ }).click();
  await page.getByRole('textbox', { name: 'Quantità' }).last().fill('0,25');
  await page.getByRole('button', { name: 'Salva modifiche' }).click();
  await expect(page.getByTestId('stato-modifiche')).toHaveText('Nessuna modifica da salvare', { timeout: 15_000 });
  const ultima = page.locator('[data-riga]').last();
  const idRiga = (await ultima.getAttribute('data-riga'))!;
  await ultima.getByRole('textbox', { name: 'Quantità' }).fill('');
  await ultima.getByRole('button', { name: 'Togli riga' }).click();
  await page.getByRole('button', { name: 'Salva modifiche' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  await expect.poll(async () => (await s.from('righe_documento').select('annullata, quantita').eq('id', idRiga).single()).data, { timeout: 30_000 })
    .toEqual({ annullata: true, quantita: 0.25 });
  await expect(page.getByRole('link', { name: /operazion[ei] respint[ae]/ })).toHaveCount(0);
});
