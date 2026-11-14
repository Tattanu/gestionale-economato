// Fase 3a — import delle fatture: anteprima, fornitore nuovo con sigla, doppioni (stesso file e stessi dati),
// file scartati, elenco, dettaglio, reimport bloccato, annullo. Ogni giro usa un numero di fattura nuovo
// (le fatture non si cancellano: quelle di prova restano annullate nel database di prova).
// L'arrivo nel cloud si controlla solo se la migrazione 3 è applicata al database di prova.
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

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email('economoAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test('import fatture: anteprima, doppioni, file scartati, dettaglio, reimport bloccato e annullo', async ({ page }) => {
  const s = servizio();
  const migrazione3 = !(await s.from('fatture').select('id').limit(1)).error;
  const numero = `E2E/${Date.now().toString().slice(-8)}`;
  const xml = ESEMPIO.replace('<Numero>A/123</Numero>', `<Numero>${numero}</Numero>`);
  const file = (name: string, testo: string) => ({ name, mimeType: 'application/xml', buffer: Buffer.from(testo, 'utf8') });

  await entra(page);
  await page.goto('/fatture');
  await page.getByRole('button', { name: /Importa fatture/ }).click();
  await page.locator('input[type=file]').setInputFiles([
    file('fattura.xml', xml),
    file('copia-identica.xml', xml), // stesso file → doppione
    file('rispedita.xml', xml.replace('<ProgressivoInvio>00001</ProgressivoInvio>', '<ProgressivoInvio>00099</ProgressivoInvio>')), // stessi dati → doppione
    { name: 'leggimi.txt', mimeType: 'text/plain', buffer: Buffer.from('non è una fattura') },
  ]);

  await expect(page.getByTestId('riepilogo-import')).toHaveText('1 fattura da importare · 2 bloccate perché doppie · 1 file non letti');
  const anteprima = page.getByTestId('anteprima-import');
  await expect(anteprima.getByRole('row').filter({ hasText: 'copia-identica.xml' })).toContainText('Doppione di «fattura.xml», scelto insieme: file già importato');
  await expect(anteprima.getByRole('row').filter({ hasText: 'rispedita.xml' })).toContainText('stesso fornitore, numero, data e totale');
  await expect(anteprima.getByRole('row').filter({ hasText: 'fattura.xml' }).first()).toContainText('137,10 €');
  await expect(page.getByText('leggimi.txt: Formato non riconosciuto')).toBeVisible();

  // fornitore nuovo (solo al primo giro sul database di prova): sigla proposta dalle prime 3 lettere
  const sigla = page.getByRole('textbox', { name: 'Sigla di Ortofrutta di Prova S.r.l.' });
  if (await sigla.isVisible()) {
    await expect(sigla).toHaveValue('ORT');
    await sigla.fill('M');
    await expect(page.getByText('La sigla va da 2 a 6 caratteri')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Importa 1 fattura' })).toBeDisabled();
    await sigla.fill('ORT');
  }
  await page.getByRole('button', { name: 'Importa 1 fattura' }).click();
  await expect(page.getByText('Importate 1 fatture')).toBeVisible();

  // elenco e dettaglio
  const riga = page.locator('tbody tr').filter({ hasText: numero });
  await expect(riga).toContainText('Ortofrutta di Prova S.r.l.');
  await expect(riga).toContainText('Da caricare');
  await expect(riga).toContainText('conti ok');
  await riga.click();
  await expect(page.getByRole('heading', { name: `Fattura ${numero} del 21/09/2026`, exact: true })).toBeVisible();
  await expect(page.getByText('137,10 €')).toBeVisible();
  await expect(page.getByText('DDT: 501 del 21/09/2026')).toBeVisible();
  const righe = page.locator('tbody tr');
  await expect(righe.filter({ hasText: 'POMODORI CILIEGINO' })).toContainText('POM-01');
  await expect(righe.filter({ hasText: 'OLIO DI SEMI' })).toContainText('21,12345678');
  await expect(righe.filter({ hasText: 'ZUCCHINE' })).toContainText('−10% −5%');
  await expect(righe.filter({ hasText: 'SPESE DI TRASPORTO' })).toHaveCount(1);

  // reimportare lo stesso file: bloccato
  await page.goto('/fatture');
  await page.getByRole('button', { name: /Importa fatture/ }).click();
  await page.locator('input[type=file]').setInputFiles([file('di-nuovo.xml', xml)]);
  await expect(page.getByTestId('riepilogo-import')).toHaveText('0 fatture da importare · 1 bloccate perché doppie');
  await expect(page.getByTestId('anteprima-import')).toContainText('Già importata: file già importato');
  await expect(page.getByRole('button', { name: 'Importa 0 fatture' })).toBeDisabled();
  await page.getByRole('button', { name: 'Annulla', exact: true }).click();

  // annullo: resta nello storico come «Annullata»
  await page.locator('tbody tr').filter({ hasText: numero }).click();
  await page.getByRole('button', { name: 'Annulla fattura' }).click();
  await page.getByRole('textbox', { name: 'Motivo' }).fill('Prova automatica (e2e)');
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla fattura' }).click();
  await expect(page.getByText('Motivo: Prova automatica (e2e)')).toBeVisible();

  if (!migrazione3) {
    test.info().annotations.push({ type: 'nota', description: 'Migrazione 3 non applicata: arrivo nel cloud non controllato.' });
    return;
  }
  // nel cloud: una fattura con 6 righe, annullata, e il file originale archiviato
  // (si aspetta il dato nel cloud: subito dopo l'annullo la scritta può essere ancora quella di prima)
  await expect
    .poll(async () => (await s.from('fatture').select('stato').eq('numero', numero)).data?.map((x) => x.stato), { timeout: 60_000 })
    .toEqual(['annullata']);
  await expect(page.getByRole('link', { name: /operazion[ei] respint[ae]/ })).toHaveCount(0);
  const { data: fa } = await s.from('fatture').select('id, stato, totale, file_id').eq('numero', numero);
  expect(fa).toHaveLength(1);
  expect([fa![0].stato, Number(fa![0].totale)]).toEqual(['annullata', 137.1]);
  const { count } = await s.from('righe_fattura').select('*', { count: 'exact', head: true }).eq('fattura_id', fa![0].id);
  expect(count).toBe(6);
  const { data: archivio } = await s.from('fatture_file').select('formato, nome_file').eq('id', fa![0].file_id).single();
  expect(archivio).toEqual({ formato: 'xml', nome_file: 'fattura.xml' });
});
