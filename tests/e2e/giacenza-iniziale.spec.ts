// Giacenza iniziale di merce che c'è già (12/12/2026): la merce rimasta dalla stagione scorsa prosegue da sola, quindi
// riscriverla la raddoppierebbe. Il documento avvisa e porta all'inventario. La prova non salva nulla.
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');

test('giacenza iniziale: avvisa solo se la merce è già in magazzino', async ({ page }) => {
  const s = createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const { data: alfa } = await s.from('strutture').select('id').eq('codice', 'ALFA').single();
  const { data: presenti } = await s.from('giacenze').select('articolo_id, quantita').eq('struttura_id', alfa!.id);
  const conMerce = new Set((presenti ?? []).filter((g) => Number(g.quantita) > 0).map((g) => g.articolo_id));
  const mossi = new Set((presenti ?? []).map((g) => g.articolo_id));
  const { data: articoli } = await s.from('articoli').select('id, codice').eq('attivo', true).eq('materiale_consumo', false).order('codice');
  const pieno = articoli!.find((a) => conMerce.has(a.id) && a.codice.length >= 6);
  const vuoto = articoli!.find((a) => !mossi.has(a.id) && a.codice.length >= 6);
  test.skip(!pieno || !vuoto, 'Servono un articolo con giacenza e uno senza movimenti in ALFA');

  await page.goto('/');
  await page.getByLabel('Email').fill(UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === 'magazziniereAlfa').email);
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  await page.goto('/magazzino/nuovo/giacenza_iniziale');
  const cerca = page.getByRole('textbox', { name: 'Cerca articolo' });
  const aggiungi = async (codice: string, righe: number) => {
    await cerca.fill(codice);
    await expect(page.getByRole('button', { name: new RegExp(codice) }).first()).toBeVisible();
    await cerca.press('Enter');
    await expect(page.locator('[data-riga]')).toHaveCount(righe);
  };
  await aggiungi(vuoto!.codice, 1);
  await expect(page.getByTestId('giacenza-doppia')).toHaveCount(0);
  await aggiungi(pieno!.codice, 2);
  await expect(page.getByTestId('giacenza-doppia')).toContainText(pieno!.codice);
  await expect(page.getByTestId('giacenza-doppia')).not.toContainText(vuoto!.codice);
  await expect(page.getByTestId('giacenza-doppia').getByRole('link', { name: 'inventario del magazzino' })).toBeVisible();
});
