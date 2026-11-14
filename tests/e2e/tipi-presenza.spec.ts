// Tipi di presenza dinamici (decisioni del 19/10/2026): con un budget attivo sul tipo «Infant dei test» la sua
// colonna compare nelle Presenze; il magazziniere la compila a mano e da file (prompt per l'assistente IA con la
// colonna in più); nel Report il budget sta negli «Altri budget», mai nel costo pasto. Tipo e budget dei test
// hanno id fissi, si attivano all'inizio e si disattivano alla fine (non restano nelle pagine di prova);
// i giorni usati sono del 2020, fuori da ogni stagione, e si riscrivono uguali a ogni giro.
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const TIPO = '5b7e2c1a-9d3f-4e6a-8b10-3c4d5e6f7a01'; // lo stesso del test sul cloud
const BUDGET = '5b7e2c1a-9d3f-4e6a-8b10-3c4d5e6f7a02';
const NOME = 'Infant dei test';

async function entra(pagina: Page, chi: string) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email(chi));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test.beforeAll(async () => {
  const s = servizio();
  if ((await s.from('tipi_presenza').select('id').limit(1)).error) return;
  const t = await s.from('tipi_presenza').upsert({ id: TIPO, codice: 'infant_dei_test', nome: NOME, attivo: true });
  if (t.error) throw new Error(t.error.message);
  const b = await s.from('tipi_budget').upsert({
    id: BUDGET, codice: 'biberoneria_test', nome: 'Biberoneria dei test', base: 'presenza', tipo_presenza_id: TIPO,
    avviso_presenze: 'nessuno', nel_costo_pasto: false, ordine: 999, attivo: true,
  });
  if (b.error) throw new Error(b.error.message);
});

test.afterAll(async () => {
  const s = servizio();
  await s.from('tipi_budget').update({ attivo: false }).eq('id', BUDGET);
  await s.from('tipi_presenza').update({ attivo: false }).eq('id', TIPO);
});

test('tipo di presenza nuovo: colonna, inserimento a mano, import con la colonna in più, Report fuori dal costo pasto', async ({ page }) => {
  const s = servizio();
  if ((await s.from('tipi_presenza').select('id').limit(1)).error) test.skip(true, 'Migrazione 13 non applicata');
  const { data: alfa } = await s.from('strutture').select('id').eq('codice', 'ALFA').single();
  const numero = (g: string) => s.from('presenze_altre').select('numero, origine').eq('id', `${alfa!.id}:${g}:${TIPO}`).maybeSingle();
  // numeri diversi a ogni giro, così si vede che arrivano davvero
  const aMano = 1 + (Date.now() % 50);
  const daFile = 60 + (Date.now() % 30);

  await entra(page, 'magazziniereAlfa');
  await page.goto('/presenze?mese=2020-02');
  await expect(page.getByRole('columnheader', { name: new RegExp(NOME) })).toBeVisible({ timeout: 30_000 });

  // 1. a mano, toccando il giorno: il numero del tipo nuovo sta nella stessa finestra
  await page.locator('tbody tr').filter({ hasText: '10/02/2020' }).click();
  const finestra = page.getByRole('dialog');
  await finestra.getByRole('textbox', { name: 'Colazione' }).fill('10');
  await finestra.getByRole('textbox', { name: NOME }).fill(String(aMano));
  await finestra.getByRole('button', { name: 'Salva' }).click();
  await expect(finestra).toBeHidden();
  await expect(page.locator('tbody tr').filter({ hasText: '10/02/2020' })).toContainText(String(aMano));
  await expect.poll(async () => (await numero('2020-02-10')).data, { timeout: 60_000 }).toEqual({ numero: aMano, origine: 'manuale' });

  // 2. da file: istruzioni e prompt con la colonna in più, colonna riconosciuta dal nome
  await page.getByRole('button', { name: /Importa da file/ }).click();
  const imp = page.getByRole('dialog', { name: 'Importa presenze da file' });
  await expect(imp.getByTestId('istruzioni-altri')).toContainText(NOME);
  await imp.getByTestId('prompt-ia').getByRole('button', { name: 'Leggi il prompt' }).click();
  // con altri tipi attivi (es. l'«Infant» di chi prova a mano) le colonne in più sono più d'una
  await expect(imp.getByTestId('prompt-ia')).toContainText('DATA;COLAZIONE;PRANZO;CENA;AI;');
  await expect(imp.getByTestId('prompt-ia')).toContainText(`;${NOME.toUpperCase()}`);
  const csv = `DATA;COLAZIONE;PRANZO;CENA;AI;${NOME}\r\n11/02/2020;20;5;8;0;${daFile}\r\n`;
  await imp.locator('input[type=file]').setInputFiles([{ name: 'presenze.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }]);
  await expect(imp.getByRole('columnheader', { name: NOME })).toBeVisible();
  await expect(imp.locator('tbody tr').first()).toContainText(String(daFile));
  await imp.getByRole('button', { name: 'Importa 1 giorni' }).click();
  await expect(imp).toBeHidden();
  await expect.poll(async () => (await numero('2020-02-11')).data, { timeout: 60_000 }).toEqual({ numero: daFile, origine: 'import' });

  // 3. Report: il budget sul tipo nuovo conta le sue presenze ed è tra gli «Altri budget», non nel costo pasto
  await page.goto('/report');
  await page.getByRole('textbox', { name: 'Dal', exact: true }).fill('2020-02-10');
  await page.getByRole('textbox', { name: 'Al', exact: true }).fill('2020-02-11');
  const riga = page.locator('tbody tr').filter({ hasText: 'Biberoneria dei test' });
  await expect(riga).toHaveCount(1);
  await expect(riga).toContainText(String(aMano + daFile));
  const costoPasto = page.locator('[data-aiuto="report.costo-pasto"]');
  if (await costoPasto.count()) await expect(costoPasto).not.toContainText('Biberoneria');
});

test('economo: vede i tipi di presenza nella pagina Budget ma non li crea (solo l\'amministratore)', async ({ page }) => {
  if ((await servizio().from('tipi_presenza').select('id').limit(1)).error) test.skip(true, 'Migrazione 13 non applicata');
  await entra(page, 'economoAlfa');
  await page.goto('/budget');
  await expect(page.getByText('Tipi di presenza nuovi')).toBeVisible();
  // la riga della tabella «Tipi di presenza» (la prima): il budget che lo usa
  await expect(page.locator('tbody tr').filter({ hasText: NOME }).first()).toContainText('Biberoneria dei test');
  await expect(page.getByRole('button', { name: /Nuovo tipo di presenza/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Nuovo budget/ })).toHaveCount(0);
});

test('budget nuovo: si può ammettere per un reparto ed è una destinazione dello spostamento', async ({ page }) => {
  if ((await servizio().from('tipi_presenza').select('id').limit(1)).error) test.skip(true, 'Migrazione 13 non applicata');
  await entra(page, 'economoAlfa');
  // Reparti: prima l'elenco delle destinazioni ammesse era fisso e i budget nuovi non c'erano (segnalato il 19/10)
  await page.goto('/reparti');
  await page.locator('tbody tr').filter({ hasText: 'Mensa del personale' }).click();
  const scheda = page.getByRole('dialog');
  await scheda.getByLabel('Destinazioni ammesse (facoltativo)').click({ force: true }); // il campo è coperto dal suo contenitore
  await expect(page.getByRole('option', { name: 'Biberoneria dei test' })).toBeVisible();
  // si esce cambiando pagina, senza salvare il reparto

  // spostamento verso un reparto senza limiti: il budget nuovo è tra le destinazioni
  await page.goto('/magazzino/nuovo/spostamento');
  const k = page.keyboard;
  await expect(page.getByRole('combobox', { name: 'Reparto che riceve' })).toBeFocused();
  await k.type('Cuc');
  await k.press('Enter');
  await expect(page.getByRole('combobox', { name: /Chi riceve/ })).toBeFocused();
  await k.type('Prova destinazioni');
  await k.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Cerca articolo' })).toBeFocused();
  await k.type('PAS002');
  await expect(page.getByRole('button', { name: /PAS002/ }).first()).toBeVisible();
  await k.press('Enter');
  await page.getByRole('combobox', { name: /Destinazione/ }).first().click();
  await expect(page.getByRole('option', { name: 'Biberoneria dei test' })).toBeVisible();
  // nessun salvataggio: si esce senza creare il documento
});
