// Fase 3b — carico in magazzino di una fattura: proposta merce / non di magazzino, abbinamento (articoli nuovi al primo giro,
// poi ricordati), data dal DDT, quadratura al centesimo, carico, documento «carico da fattura» in sola lettura.
// Ogni giro usa un numero di fattura nuovo. L'arrivo nel cloud si controlla solo se la migrazione 5 è applicata.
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

test('carico di una fattura: abbinamento, quadratura, documento di carico', async ({ page }) => {
  const s = servizio();
  const migrazione5 = !(await s.from('codici_fornitore').select('id').limit(1)).error;
  const numero = `CAR/${Date.now().toString().slice(-8)}`;
  const xml = ESEMPIO.replace('<Numero>A/123</Numero>', `<Numero>${numero}</Numero>`);

  await entra(page);
  await page.goto('/fatture');
  await page.getByRole('button', { name: /Importa fatture/ }).click();
  await page.locator('input[type=file]').setInputFiles([{ name: 'carico.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) }]);
  const sigla = page.getByRole('textbox', { name: 'Sigla di Ortofrutta di Prova S.r.l.' });
  if (await sigla.isVisible()) await sigla.fill('ORT');
  await page.getByRole('button', { name: 'Importa 1 fattura' }).click();
  // a finestra chiusa (un clic durante la chiusura andava perso e si restava sull'elenco)
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('tbody tr').filter({ hasText: numero })).toBeVisible();
  await page.locator('tbody tr').filter({ hasText: numero }).click();
  await expect(page).toHaveURL(/\/fatture\/[0-9a-f-]{36}/);

  const carico = page.getByTestId('carico-fattura');
  await expect(carico).toBeVisible();
  // proposte: trasporto (senza codice) non di magazzino; omaggio (prezzo zero, con codice) merce
  await expect(page.getByRole('radio', { name: 'Non di magazzino' }).nth(4)).toBeChecked();
  await expect(page.getByTestId('riga-carico-6')).toContainText('LIMONI OMAGGIO');
  await expect(page.getByTestId('riga-carico-5')).toContainText('Costo a parte');

  // al primo giro sul database di prova gli articoli sono nuovi: si creano (poi si abbinano da soli)
  // aspetta che il riquadro abbia letto gli abbinamenti già noti (altrimenti tutte le righe sembrano da abbinare)
  await expect(carico.getByText('tutte le righe abbinate')).toBeVisible({ timeout: 20_000 }).catch(() => undefined);
  for (let giro = 0; giro < 6; giro++) {
    const daFare = carico.locator('[data-testid^="riga-carico-"]').filter({ has: page.getByRole('button', { name: 'Abbina o crea articolo' }) }).first();
    if (!(await daFare.isVisible())) break;
    const riga = page.getByTestId((await daFare.getAttribute('data-testid'))!); // sempre la stessa riga
    await riga.getByRole('button', { name: 'Abbina o crea articolo' }).click();
    const finestra = page.getByRole('dialog');
    await finestra.getByRole('combobox', { name: 'Categoria merceologica' }).click();
    await page.getByRole('option', { disabled: false }).first().click();
    await finestra.getByRole('button', { name: 'Crea articolo e abbina' }).click();
    await expect(finestra).toHaveCount(0);
    await expect(riga).toContainText('→'); // la riga risulta abbinata prima di passare alla successiva
  }
  await expect(carico).toContainText('tutte le righe abbinate');
  await expect(page.getByTestId('riga-carico-1')).toContainText('POM-01-ORT');

  // quadratura: merce 113,05 + costo a parte 12,00 = imponibile 125,05
  const q = page.getByTestId('quadratura-carico');
  await expect(q).toContainText('Merce in magazzino: 113,05 €');
  await expect(q).toContainText('Costo a parte (non di magazzino): 12,00 €');
  await expect(q).toContainText('torna al centesimo');

  // dalla Fase 3c il listino di prova (tests/e2e/listini.spec.ts) mette i pomodori fuori listino: si spunta «Visto»
  const visto = page.getByLabel('Visto il prezzo della riga 1');
  if (await visto.isVisible()) await visto.check();
  await page.getByRole('button', { name: 'Carica in magazzino' }).click();
  await expect(page.getByText('Fattura caricata in magazzino: 1 documento di carico.')).toBeVisible();
  await expect(page.getByText('Caricata', { exact: true }).first()).toBeVisible();
  await expect(carico).toHaveCount(0);
  await page.getByTestId('documenti-carico').getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Carico da fattura' })).toBeVisible();
  await expect(page.getByText('Carico creato da una fattura')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salva modifiche' })).toHaveCount(0);

  if (!migrazione5) {
    test.info().annotations.push({ type: 'nota', description: 'Migrazione 5 non applicata: arrivo nel cloud non controllato.' });
    return;
  }
  const { data: fa } = await s.from('fatture').select('id').eq('numero', numero).single();
  await expect.poll(async () => (await s.from('fatture').select('stato').eq('id', fa!.id).single()).data?.stato, { timeout: 60_000 }).toBe('caricata');
  const { data: docs } = await s.from('documenti').select('id, tipo, data, numero').eq('fattura_id', fa!.id);
  expect(docs!.map((d) => [d.tipo, d.data])).toEqual([['carico_fattura', '2026-09-21']]);
  expect(docs![0].numero).not.toBeNull();
  const { data: righe } = await s.from('righe_documento').select('importo').eq('documento_id', docs![0].id);
  expect(righe!.reduce((t, r) => t + Math.round(Number(r.importo) * 100), 0)).toBe(11305);
  await expect(page.getByRole('link', { name: /operazion[ei] respint[ae]/ })).toHaveCount(0);
});
