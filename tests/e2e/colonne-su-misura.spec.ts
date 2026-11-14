// Tabelle su misura (16/10/2026): «Colonne» per mostrare e spostare, bordo del titolo per la larghezza,
// ordinamento ricordato; tutto salvato sull'account e ritrovato da un altro browser. Alla fine (e prima)
// la disposizione dell'utente di prova torna standard.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const TABELLA = 'Documenti di magazzino';

async function ripristina() {
  const s = createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const { data } = await s.from('utenti').select('id').eq('email', email('economoAlfa'));
  if (data?.[0]) await s.from('preferenze_utente').update({ valore: '{}' }).eq('id', `${data[0].id}:${TABELLA}`);
}

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email('economoAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}
const titoli = (p: Page) => p.locator('thead tr').first().locator('th').allInnerTexts();
const nuovoBrowser = async (browser: Browser) => (await browser.newContext()).newPage();

test.beforeAll(ripristina);
test.afterAll(ripristina);

test('colonne su misura, salvate sull\'account e ritrovate da un altro browser', async ({ page, browser }) => {
  await entra(page);
  await page.goto('/magazzino');
  const data = page.getByRole('columnheader', { name: /^Data/ });
  await expect(data).toBeVisible();
  await expect(page.getByRole('columnheader', { name: /Creato il/ })).toHaveCount(0);

  // mostra «Creato il» e la porta prima di «Data»
  await page.getByRole('button', { name: '⚙ Colonne' }).click();
  await page.getByRole('checkbox', { name: 'Creato il' }).check();
  await page.getByRole('button', { name: 'Sposta Creato il a sinistra' }).click();
  await page.keyboard.press('Escape');
  await expect.poll(async () => {
    const t = (await titoli(page)).map((x) => x.replace(/[▲▼⇅\s]+$/u, '').trim());
    return t.indexOf('Creato il') >= 0 && t.indexOf('Creato il') < t.indexOf('Data');
  }).toBe(true);

  // ordinamento: Data decrescente (due tocchi)
  await data.getByRole('button').click();
  await data.getByRole('button').click();
  await expect(data).toHaveAttribute('aria-sort', 'descending');

  // larghezza: si trascina il bordo del titolo «Tipo»
  const tipo = page.getByRole('columnheader', { name: /^Tipo/ });
  const prima = (await tipo.boundingBox())!.width;
  const bordo = (await tipo.getByRole('separator').boundingBox())!;
  await page.mouse.move(bordo.x + bordo.width / 2, bordo.y + bordo.height / 2);
  await page.mouse.down();
  await page.mouse.move(bordo.x + 150, bordo.y + bordo.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await tipo.boundingBox())!.width).toBeGreaterThan(prima + 100);

  // altro browser, stesso account: stessa disposizione (arriva dal cloud)
  const altro = await nuovoBrowser(browser);
  await entra(altro);
  await altro.goto('/magazzino');
  await expect(altro.getByRole('columnheader', { name: /Creato il/ })).toBeVisible({ timeout: 30_000 });
  await expect(altro.getByRole('columnheader', { name: /^Data/ })).toHaveAttribute('aria-sort', 'descending');
  // i ritocchi arrivano uno dopo l'altro: si aspetta l'ultimo (la larghezza)
  await expect.poll(async () => (await altro.getByRole('columnheader', { name: /^Tipo/ }).boundingBox())!.width, { timeout: 30_000 })
    .toBeGreaterThan(prima + 100);

  // «Ripristina come in origine»
  await altro.getByRole('button', { name: '⚙ Colonne' }).click();
  await altro.getByRole('button', { name: 'Ripristina come in origine' }).click();
  await expect(altro.getByRole('columnheader', { name: /Creato il/ })).toHaveCount(0);
  await altro.context().close();
});
