// Fase 3d — carico da DDT e abbinamento alla fattura (decisioni del 20/10/2026). Il magazziniere registra il DDT dei
// pomodori senza prezzo (10 kg, valore provvisorio); poi importa la fattura che cita quel DDT (12,5 kg a 30,00 €):
// il DDT è già spuntato, la riga è «già entrata con il DDT» con la quantità diversa segnalata; al carico il DDT prende
// quantità e valore della fattura (vale la fattura) e non nasce un secondo carico dei pomodori. Ogni giro usa numeri
// di DDT e di fattura nuovi, con date di settembre 2026 come le altre prove sulle fatture.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const ESEMPIO = readFileSync(resolve(import.meta.dirname, '../fixtures/fatture/esempio-normale.xml'), 'utf8');
const FORNITORE = 'Ortofrutta di Prova S.r.l.';

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email('magazziniereAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test('carico da DDT senza prezzo, poi la fattura lo abbina: vale la fattura, quantità diversa segnalata', async ({ page }) => {
  const s = servizio();
  if ((await s.from('documenti').select('numero_ddt').limit(1)).error) test.skip(true, 'Migrazione 14 non applicata');
  const { data: art } = await s.from('articoli').select('id').eq('codice', 'POM-01-ORT').maybeSingle();
  test.skip(!art, 'Serve l\'articolo POM-01-ORT (lo crea il test del carico delle fatture)');
  const giro = Date.now().toString().slice(-7);
  const numeroDdt = `D${giro}`;

  await entra(page);
  // 1. carico da DDT: fornitore, numero, articolo senza prezzo
  await page.goto('/magazzino/nuovo/carico_ddt');
  await expect(page.getByRole('heading', { name: 'Carico da DDT' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Data del DDT' }).fill('2026-09-20');
  await page.getByRole('combobox', { name: 'Fornitore' }).click();
  await page.getByRole('combobox', { name: 'Fornitore' }).fill('Ortofrutta');
  await page.getByRole('option', { name: FORNITORE }).click();
  await page.getByRole('textbox', { name: 'Numero del DDT' }).fill(numeroDdt);
  const cerca = page.getByRole('textbox', { name: 'Cerca articolo' });
  await cerca.fill('POM-01-ORT');
  await expect(page.getByRole('button', { name: /POMODORI/ }).first()).toBeVisible();
  await cerca.press('Enter');
  await page.getByRole('textbox', { name: 'Quantità' }).fill('10');
  await expect(page.locator('[data-riga]').first()).toContainText('provvisorio');
  await page.getByRole('button', { name: 'Salva documento' }).click();
  await expect(page).toHaveURL(/\/magazzino(\?|$)/);
  await expect.poll(async () => (await s.from('documenti').select('id').eq('numero_ddt', numeroDdt)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: doc } = await s.from('documenti').select('id').eq('numero_ddt', numeroDdt).single();
  const { data: rDdt } = await s.from('righe_documento').select('id, importo').eq('documento_id', doc!.id).single();
  expect(rDdt!.importo).toBeNull();

  // 2. la fattura che cita il DDT
  const numero = `DDT/${giro}`;
  const xml = ESEMPIO.replace('<Numero>A/123</Numero>', `<Numero>${numero}</Numero>`)
    .replace('<DatiDDT><NumeroDDT>501</NumeroDDT><DataDDT>2026-09-21</DataDDT></DatiDDT>', `<DatiDDT><NumeroDDT>${numeroDdt}</NumeroDDT><DataDDT>2026-09-20</DataDDT></DatiDDT>`);
  await page.goto('/fatture');
  await page.getByRole('button', { name: /Importa fatture/ }).click();
  await page.locator('input[type=file]').setInputFiles([{ name: 'ddt.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) }]);
  await page.getByRole('button', { name: 'Importa 1 fattura' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('tbody tr').filter({ hasText: numero })).toBeVisible();
  await page.locator('tbody tr').filter({ hasText: numero }).click();
  await expect(page).toHaveURL(/\/fatture\/[0-9a-f-]{36}/);

  const carico = page.getByTestId('carico-fattura');
  await expect(carico.getByText('tutte le righe abbinate')).toBeVisible({ timeout: 15_000 });
  const elenco = page.getByTestId('ddt-fattura');
  await expect(elenco.getByRole('checkbox', { name: `Abbina il DDT ${numeroDdt}` })).toBeChecked();
  await expect(elenco).toContainText('citato in fattura');
  const riga1 = page.getByTestId('ddt-riga-1');
  await expect(riga1).toContainText(`DDT n. ${numeroDdt} del 20/09/2026`);
  await expect(riga1).toContainText('quantità diversa: DDT 10 KG, fattura 12,5 KG');
  // i pomodori già entrati con il DDT non si caricano due volte, ma contano nella quadratura
  await expect(page.getByTestId('quadratura-carico')).toContainText('torna al centesimo');
  const visto = page.getByLabel('Visto il prezzo della riga 1');
  if (await visto.isVisible()) await visto.check();
  await page.getByRole('button', { name: 'Carica in magazzino' }).click();
  await expect(page.getByText(/DDT abbinato \(valori della fattura\)/)).toBeVisible();

  // 3. nel cloud: il DDT è della fattura, la sua riga ha quantità e valore della fattura; anomalia sulla riga della fattura
  const { data: fa } = await s.from('fatture').select('id').eq('numero', numero).single();
  await expect.poll(async () => (await s.from('documenti').select('fattura_id').eq('id', doc!.id).single()).data?.fattura_id, { timeout: 60_000 }).toBe(fa!.id);
  await expect.poll(async () => (await s.from('righe_documento').select('quantita, importo, riga_fattura_id').eq('id', rDdt!.id).single()).data, { timeout: 60_000 })
    .toMatchObject({ quantita: 12.5, importo: 30 });
  const { data: rf } = await s.from('righe_fattura').select('id, quantita_ddt, anomalia_quantita').eq('fattura_id', fa!.id).eq('numero_linea', 1).single();
  expect(rf).toMatchObject({ quantita_ddt: 10, anomalia_quantita: true });
  const { data: carichi } = await s.from('documenti').select('id').eq('fattura_id', fa!.id).eq('tipo', 'carico_fattura');
  const { data: pomodori } = await s.from('righe_documento').select('id').in('documento_id', carichi!.map((c) => c.id)).eq('articolo_id', art!.id);
  expect(pomodori).toEqual([]);

  // 4. il DDT ora si consulta: valori dalla fattura
  await page.goto(`/magazzino/${doc!.id}`);
  await expect(page.getByTestId('ddt-abbinato')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salva modifiche' })).toHaveCount(0);
});
