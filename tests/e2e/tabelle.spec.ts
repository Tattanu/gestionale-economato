// Tabelle (ordinamento, filtri, Excel, PDF), tasto «Indietro» e giacenza in rosso nei movimenti.
import { expect, test, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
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
async function apriSezione(pagina: Page, nome: string) {
  const menu = pagina.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await pagina.getByTestId('menu-voci').getByRole('link', { name: nome, exact: true }).click();
}
const numeroIt = (s: string) => Number(s.replace(/[^\d,−-]/g, '').replace('−', '-').replace(',', '.'));

test('giacenze: ordinamento, filtro, Excel e PDF con le sole righe filtrate', async ({ page }, info) => {
  await entra(page);
  await apriSezione(page, 'Giacenze');
  const righe = page.locator('tbody tr');
  await expect(righe.first()).toBeVisible({ timeout: 60_000 });

  // ordina per valore decrescente: il primo valore è il più alto
  await page.getByRole('button', { name: /^Valore/ }).click();
  await page.getByRole('button', { name: /^Valore/ }).click();
  const valori = await page.locator('tbody tr td:nth-child(6)').allInnerTexts();
  const numeri = valori.slice(0, -1).map(numeroIt); // l'ultima è il totale
  expect(numeri).toEqual([...numeri].sort((a, b) => b - a));

  // filtro per codice: prefisso PAS
  await page.getByRole('button', { name: 'Filtri' }).click();
  await page.getByRole('textbox', { name: 'Filtro Codice' }).fill('PAS');
  const codici = await page.locator('tbody tr td:nth-child(1)').allInnerTexts();
  const filtrati = codici.filter(Boolean);
  expect(filtrati.length).toBeGreaterThan(0);
  expect(filtrati.every((c) => c.includes('PAS'))).toBe(true);

  // Excel
  const [xlsx] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel' }).click()]);
  expect(xlsx.suggestedFilename()).toMatch(/^Giacenze magazzino centrale .*\.xlsx$/);
  const percorso = info.outputPath('giacenze.xlsx');
  await xlsx.saveAs(percorso);
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.readFile(percorso);
  const foglio = libro.worksheets[0];
  const testo = (r: number) => String(foglio.getRow(r).getCell(1).value ?? '');
  expect(testo(1)).toBe('Giacenze magazzino centrale');
  const intestazione = [2, 3, 4, 5, 6].map(testo).join('\n');
  expect(intestazione).toContain('Struttura: Villaggio Alfa');
  expect(intestazione).toContain('Codice contiene «PAS»');
  expect(intestazione).toContain('Ordinato per Valore (decrescente)');
  expect(intestazione).toMatch(/Esportato il .* da Economo Alfa/);
  let riga = 1;
  while (testo(riga) !== 'Codice') riga++;
  const dati: string[] = [];
  for (let r = riga + 1; r <= foglio.rowCount; r++) if (testo(r)) dati.push(testo(r));
  expect(dati).toEqual(filtrati);
  expect(typeof foglio.getRow(riga + 1).getCell(6).value).toBe('number'); // valore numerico vero

  // PDF
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  await pdf.saveAs(info.outputPath('giacenze.pdf'));
});

test('spostamento oltre la giacenza: consentito, giacenza "dopo" in rosso; «Indietro» torna all\'elenco', async ({ page }) => {
  await entra(page);
  await apriSezione(page, 'Magazzino');
  await page.getByRole('button', { name: 'Nuovo spostamento' }).click();
  await page.getByTestId('cerca-articolo-documento').fill('PAS');
  await page.getByRole('button', { name: /PAS.*giacenza/ }).first().click();

  const attuale = numeroIt(await page.getByTestId('giacenza-attuale').innerText());
  await page.getByRole('textbox', { name: 'Quantità' }).fill(String(Math.ceil(Math.max(attuale, 0)) + 5));
  const dopo = page.getByTestId('giacenza-dopo');
  await expect(dopo).toContainText('−');
  await expect(dopo.getByText(/^−/)).toHaveCSS('color', /^rgb\(2\d\d, \d{1,2}, \d{1,2}\)$/); // rosso
  await expect(page.getByText('Esce più della giacenza')).toBeVisible();

  await page.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.getByRole('heading', { name: /^Magazzino/ })).toBeVisible();
});

test('ricerca nel contenuto dei documenti e storia dell\'articolo (aceto balsamico)', async ({ page }) => {
  await entra(page);
  await apriSezione(page, 'Magazzino');
  await page.getByRole('button', { name: 'Tutto lo storico' }).click();

  // ricerca libera: trova i documenti che contengono l'articolo senza aprirli
  await page.getByRole('textbox', { name: 'Cerca in Documenti di magazzino' }).fill('aceto balsamico');
  const trovati = page.locator('tbody tr').filter({ hasText: 'Aceto balsamico' });
  await expect(trovati.first()).toBeVisible({ timeout: 30_000 });
  const nLiberi = await trovati.count();
  await page.getByRole('textbox', { name: 'Cerca in Documenti di magazzino' }).fill('');

  // stesso risultato con «Contiene l'articolo», più la quantità dell'articolo
  await page.getByRole('combobox', { name: "Contiene l'articolo" }).fill('balsamico');
  await page.getByRole('option', { name: /Aceto balsamico/ }).click();
  await expect(page.locator('tbody tr').filter({ hasText: 'Aceto balsamico' })).toHaveCount(nLiberi);
  await expect(page.getByRole('columnheader', { name: /\(LT\)/ })).toBeVisible();

  // storia: si apre dall'elenco; tornando indietro i filtri restano
  await page.getByRole('button', { name: /Storia completa/ }).click();
  await expect(page.getByRole('heading', { name: /Storia dell'articolo/ })).toBeVisible();
  await expect(page.getByText(/sono entrati .* sono usciti/)).toBeVisible();
  await expect(page.getByText('La giacenza ricostruita dai movimenti')).toHaveCount(0); // coincide con il server
  const movimenti = page.locator('tbody').first().locator('tr');
  await expect(movimenti.first()).toBeVisible();
  await page.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.getByRole('combobox', { name: "Contiene l'articolo" })).toHaveValue(/Aceto balsamico/);
});

test('categorie: ogni categoria si apre e mostra i suoi articoli, che portano alla storia', async ({ page }) => {
  await entra(page);
  await page.goto('/categorie');
  const riga = page.locator('tbody tr').filter({ hasNot: page.getByText('Disattivata') }).first();
  const nome = (await riga.locator('td').first().innerText()).trim();
  await riga.click();
  await expect(page).toHaveURL(/\/categorie\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { name: nome })).toBeVisible();
  await expect(page.getByText(/Totale \(\d+ articoli\)/)).toBeVisible();
  const articolo = page.locator('tbody tr').first();
  if (!(await articolo.innerText()).startsWith('Totale')) {
    // un tocco: si sceglie tra scheda (in sola lettura per l'economo) e storia dei movimenti
    // se la tabella si ridisegna mentre arrivano i dati, il tocco può andare perso: si ritocca
    const scheda = page.getByRole('button', { name: /Scheda articolo/ });
    await expect(async () => {
      if (!(await scheda.isVisible())) await articolo.click();
      await expect(scheda).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await scheda.click();
    // dal 19/10/2026 l'economo la può correggere
    await expect(page.getByRole('textbox', { name: 'Descrizione' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Salva' })).toBeVisible();
    await page.getByRole('button', { name: /Storia dei movimenti/ }).click();
    await expect(page).toHaveURL(/\/storia\/[0-9a-f-]+$/);
    await expect(page.getByRole('button', { name: /Scheda articolo/ })).toBeVisible();
  }
});
