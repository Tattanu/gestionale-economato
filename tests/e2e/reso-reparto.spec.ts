// Fase 4a — reso dal reparto al magazzino centrale (decisioni del 03/12/2026). Il magazziniere:
// 1. sposta 2 kg di un articolo in cucina, sul pranzo;
// 2. registra il reso di 0,5 kg dalla cucina: il programma propone quello spostamento come origine e la sua
//    destinazione; oltre l'uscito compare l'avviso; salvato, il server registra lo speso negativo del pranzo
//    al costo con cui la merce era uscita.
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email('magazziniereAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test('reso dal reparto: origine proposta, avviso oltre l\'uscito, speso negativo al costo d\'uscita', async ({ page }) => {
  const s = servizio();
  if ((await s.from('righe_documento').select('riga_origine_id').limit(1)).error) test.skip(true, 'Migrazione 17 non applicata');
  const { data: articolo } = await s
    .from('articoli').select('id, codice').eq('attivo', true).eq('materiale_consumo', false).like('codice', 'PAS%').limit(1).single();
  const giro = Date.now().toString().slice(-7);
  const riceve = `Cuoco prova ${giro}`;
  const riporta = `Aiuto cuoco ${giro}`;

  await entra(page);
  // 1. lo spostamento d'origine
  await page.goto('/magazzino/nuovo/spostamento');
  await page.getByRole('combobox', { name: 'Reparto che riceve' }).click();
  await page.getByRole('option', { name: 'Cucina', exact: true }).click();
  await page.getByRole('combobox', { name: 'Chi riceve' }).fill(riceve);
  await page.getByTestId('cerca-articolo-documento').fill(articolo!.codice);
  await page.getByRole('button', { name: new RegExp(articolo!.codice) }).first().click();
  await page.getByRole('textbox', { name: 'Quantità' }).fill('2');
  await page.getByRole('combobox', { name: 'Destinazione (facoltativa)' }).click();
  await page.getByRole('option', { name: 'Pranzo', exact: true }).click();
  await page.getByRole('button', { name: 'Salva documento' }).click();
  await expect(page.getByRole('heading', { name: /^Magazzino/ })).toBeVisible();
  await expect.poll(async () => (await s.from('documenti').select('id').eq('ricevuto_da', riceve)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: sp } = await s.from('documenti').select('id').eq('ricevuto_da', riceve).single();
  const { data: rigaSp } = await s.from('righe_documento').select('id').eq('documento_id', sp!.id).single();
  await expect.poll(async () => (await s.from('valorizzazioni').select('importo').eq('id', rigaSp!.id)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: vSp } = await s.from('valorizzazioni').select('importo').eq('id', rigaSp!.id).single();
  // l'app deve aver ricevuto numero e valore dello spostamento prima del reso
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  // 2. il reso dalla cucina
  await page.goto('/magazzino/nuovo/reso_reparto');
  await expect(page.getByRole('heading', { name: 'Reso dal reparto' })).toBeVisible();
  await page.getByTestId('cerca-articolo-documento').fill(articolo!.codice);
  await page.getByRole('button', { name: new RegExp(articolo!.codice) }).first().click();
  await page.getByRole('textbox', { name: 'Quantità' }).fill('0,5');
  // senza reparto nessuna origine, e non si salva
  await expect(page.getByTestId('reso-senza-origine')).toBeVisible();
  await page.getByRole('button', { name: 'Salva documento' }).click();
  await expect(page.getByText('Scegli il reparto che riporta la merce.')).toBeVisible();
  // tolta la riga e scelto il reparto, l'articolo nuovo prende l'origine proposta
  await page.getByRole('button', { name: 'Togli riga' }).click();
  await page.getByRole('combobox', { name: 'Reparto che restituisce' }).click();
  await page.getByRole('option', { name: 'Cucina', exact: true }).click();
  await page.getByRole('combobox', { name: 'Chi riporta' }).fill(riporta);
  await page.getByTestId('cerca-articolo-documento').fill(articolo!.codice);
  await page.getByRole('button', { name: new RegExp(articolo!.codice) }).first().click();
  await expect(page.getByRole('combobox', { name: 'Spostamento d\'origine' })).toHaveValue(/da restituire 2/);
  await expect(page.getByRole('combobox', { name: 'Destinazione (facoltativa)' })).toHaveValue('Pranzo');
  await page.getByRole('textbox', { name: 'Quantità' }).fill('3');
  await expect(page.getByTestId('reso-oltre-uscito')).toBeVisible();
  await page.getByRole('textbox', { name: 'Quantità' }).fill('0,5');
  await expect(page.getByTestId('reso-oltre-uscito')).toHaveCount(0);
  await page.getByRole('button', { name: 'Salva documento' }).click();
  await expect(page.getByRole('heading', { name: /^Magazzino/ })).toBeVisible();

  // nel server: origine registrata, speso negativo del pranzo al costo d'uscita
  await expect.poll(async () => (await s.from('documenti').select('id').eq('ricevuto_da', riporta)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: re } = await s.from('documenti').select('id, tipo, reparto_id').eq('ricevuto_da', riporta).single();
  expect(re!.tipo).toBe('reso_reparto');
  const { data: rigaRe } = await s.from('righe_documento').select('id, riga_origine_id').eq('documento_id', re!.id).single();
  expect(rigaRe!.riga_origine_id).toBe(rigaSp!.id);
  const atteso = -Math.round((Number(vSp!.importo) / 2) * 0.5 * 100) / 100;
  await expect.poll(async () => (await s.from('valorizzazioni').select('importo, effetto, destinazione').eq('id', rigaRe!.id)).data, { timeout: 60_000 })
    .toEqual([{ importo: atteso, effetto: 'reso_reparto', destinazione: 'pranzo' }]);
});
