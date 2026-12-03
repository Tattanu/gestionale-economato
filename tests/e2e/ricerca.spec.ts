// Barra di ricerca fissa in alto (richiesta del 20/10/2026): funzioni secondo il ruolo, dati della struttura
// (articoli, fatture, documenti), Invio apre il primo risultato, Ctrl+K ci porta il cursore. Non cambia dati.
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

test('magazziniere: cerca funzioni e dati dalla barra in alto', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill(email('magazziniereAlfa'));
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  const barra = page.getByRole('textbox', { name: 'Cerca nel programma' });
  await expect(page.getByRole('button', { name: /Guida/ })).toBeInViewport();
  await page.screenshot({ path: 'test-results/ricerca-intestazione.png' });

  // funzione: «bolla» trova il carico da DDT; Invio lo apre
  await barra.fill('bolla');
  await expect(page.getByRole('option', { name: 'Carico da DDT' })).toBeVisible();
  await page.screenshot({ path: 'test-results/ricerca-barra.png' });
  await barra.press('Enter');
  await expect(page).toHaveURL(/\/magazzino\/nuovo\/carico_ddt$/);
  await expect(barra).toHaveValue('');

  // solo le funzioni del ruolo: il magazziniere non ha il registro modifiche
  await barra.fill('registro modifiche');
  await expect(page.getByRole('option', { name: 'Registro modifiche', exact: true })).toHaveCount(0);

  // dati: un articolo per codice porta alla sua storia
  await barra.fill('');
  await page.keyboard.press('Control+k');
  await expect(barra).toBeFocused();
  await page.keyboard.type('POM-01-ORT');
  const articolo = page.getByRole('option', { name: /POM-01-ORT/ });
  await expect(articolo).toBeVisible({ timeout: 15_000 });
  await articolo.click();
  await expect(page).toHaveURL(/\/storia\/[0-9a-f-]{36}/);

  // una fattura per numero: una qualunque della struttura (i dati di prova cambiano da un ambiente all'altro)
  if (!env?.SUPABASE_SECRET_KEY) return;
  const s = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const { data: alfa } = await s.from('strutture').select('id').eq('codice', 'ALFA').single();
  const { data: fatture } = await s.from('fatture').select('numero').eq('struttura_id', alfa!.id).neq('stato', 'annullata').limit(1);
  if (!fatture?.length) return;
  const numero = fatture[0].numero as string;
  await barra.fill(numero);
  const fattura = page.getByRole('option', { name: `Fattura ${numero}` }).first();
  await expect(fattura).toBeVisible({ timeout: 15_000 });
  await fattura.click();
  await expect(page).toHaveURL(/\/fatture\/[0-9a-f-]{36}/);
});
