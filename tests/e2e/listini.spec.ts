// Fase 3c — listini: import di un aggiornamento da CSV (istruzioni, prompt per l'assistente IA, anteprima con righe
// scartate), poi una fattura con un prezzo +7,5% rispetto al listino: riga segnalata, carico bloccato finché non si
// spunta «Visto», confronto e nota salvati sulla riga della fattura (T8). Ogni giro usa un numero di fattura nuovo;
// il listino di prova ha un id fisso e i prezzi validi dal 1/1/2026 si sovrascrivono (nessun dato nuovo a ogni giro).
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

const LISTINO = '7a1d0c4e-5b2a-4c8e-9f10-2b3c4d5e6f01';
const LISTINO_ALFA = '7a1d0c4e-5b2a-4c8e-9f10-2b3c4d5e6f02';
// POM-01 in fattura a 2,40 €/KG: 2,2326 di listino → +7,5%; ZUC-02 pagato 1,71 €/KG = listino
const CSV = 'CODICE;DESCRIZIONE;U.M.;PREZZO\r\nPOM-01;POMODORI CILIEGINO;KG;2,2326\r\nZUC-02;ZUCCHINE;KG;1,71\r\nXYZ-9;RIGA SBAGLIATA;KG;su richiesta\r\n';

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email('economoAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test('listino da CSV e fattura fuori listino (+7,5%): segnalata, «Visto» obbligatorio, confronto salvato', async ({ page }) => {
  const s = servizio();
  if ((await s.from('listini').select('id').limit(1)).error) test.skip(true, 'Migrazione 10 non applicata');
  // il fornitore della fattura d'esempio e il listino di prova di ALFA (creati una volta sola)
  const { data: forn } = await s.from('fornitori').select('id').eq('id_fiscale', 'IT01234567897');
  const { data: alfa } = await s.from('strutture').select('id').eq('codice', 'ALFA').single();
  if (forn?.length && !(await s.from('listini').select('id').eq('id', LISTINO)).data?.length) {
    await s.from('listini').insert({ id: LISTINO, fornitore_id: forn[0].id, nome: 'Listino ortofrutta di prova', anno: 2026 });
    await s.from('listini_strutture').insert({ id: LISTINO_ALFA, listino_id: LISTINO, struttura_id: alfa!.id });
  }

  const numero = `LIS/${Date.now().toString().slice(-8)}`;
  const xml = ESEMPIO.replace('<Numero>A/123</Numero>', `<Numero>${numero}</Numero>`);
  await entra(page);

  // 1. fattura importata (crea anche il fornitore, se è il primo giro sul database)
  await page.goto('/fatture');
  await page.getByRole('button', { name: /Importa fatture/ }).click();
  await page.locator('input[type=file]').setInputFiles([{ name: 'listino.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) }]);
  const sigla = page.getByRole('textbox', { name: 'Sigla di Ortofrutta di Prova S.r.l.' });
  if (await sigla.isVisible()) await sigla.fill('ORT');
  await page.getByRole('button', { name: 'Importa 1 fattura' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('tbody tr').filter({ hasText: numero })).toBeVisible();
  test.skip(!forn?.length, 'Primo giro: fornitore appena creato, il listino si prova dal giro successivo');
  // indirizzo della fattura: dopo qualche giro le fatture di ALFA sono più di 100 e la riga non è più nell'elenco
  await page.locator('tbody tr').filter({ hasText: numero }).click();
  await expect(page).toHaveURL(/\/fatture\/[0-9a-f-]{36}/);
  const paginaFattura = page.url();

  // 2. aggiornamento del listino da CSV
  await page.goto(`/listini/${LISTINO}`);
  await expect(page.getByRole('heading', { name: 'Listino ortofrutta di prova' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /Importa da file/ }).click();
  const finestra = page.getByRole('dialog');
  await expect(finestra.getByTestId('istruzioni-listino')).toContainText('Una riga per articolo');
  await expect(finestra.getByTestId('esempio-listino')).toContainText('CODICE');
  await expect(finestra.getByTestId('prompt-ia')).toContainText('assistente IA');
  await finestra.locator('input[type=file]').setInputFiles([{ name: 'aggiornamento.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) }]);
  await expect(finestra).toContainText('1 riga scartata');
  await expect(finestra).toContainText('XYZ-9: prezzo non valido');
  await finestra.getByLabel('Prezzi validi dal').fill('2026-01-01');
  const importa = finestra.getByRole('button', { name: /^Importa \d+ prezzi$/ });
  if (await importa.isEnabled()) await importa.click();
  else await finestra.getByRole('button', { name: 'Annulla' }).click(); // giri successivi: prezzi già uguali
  await expect(finestra).toHaveCount(0);
  await expect(page.locator('tbody tr').filter({ hasText: 'POM-01' })).toContainText('2,2326');

  // 3. la fattura: POM-01 fuori listino, carico bloccato finché non si spunta «Visto»
  await page.goto(paginaFattura);
  const carico = page.getByTestId('carico-fattura');
  await expect(carico).toBeVisible();
  // aspetta che il riquadro abbia letto gli abbinamenti già noti (altrimenti tutte le righe sembrano da abbinare)
  await expect(carico.getByText('tutte le righe abbinate')).toBeVisible({ timeout: 20_000 }).catch(() => undefined);
  for (let giro = 0; giro < 6; giro++) {
    const daFare = carico.locator('[data-testid^="riga-carico-"]').filter({ has: page.getByRole('button', { name: 'Abbina o crea articolo' }) }).first();
    if (!(await daFare.isVisible())) break;
    const riga = page.getByTestId((await daFare.getAttribute('data-testid'))!);
    await riga.getByRole('button', { name: 'Abbina o crea articolo' }).click();
    const f = page.getByRole('dialog');
    await f.getByRole('combobox', { name: 'Categoria merceologica' }).click();
    await page.getByRole('option', { disabled: false }).first().click();
    await f.getByRole('button', { name: 'Crea articolo e abbina' }).click();
    await expect(f).toHaveCount(0);
  }
  const pom = page.getByTestId('confronto-1');
  await expect(pom).toContainText('Fuori listino');
  await expect(pom).toContainText('+7,5%');
  await expect(page.getByTestId('confronto-2')).toContainText('(0%) ✓');
  await expect(page.getByTestId('non-a-listino')).toContainText('OLI-10');
  // pulsante anche sulla riga (segnalato: in fondo al riquadro non si trovava)
  await expect(page.getByTestId('non-a-listino-3')).toContainText('Non a listino');
  await expect(page.getByTestId('non-a-listino-3').getByRole('button', { name: 'Aggiungi al listino la riga 3' })).toBeVisible();
  await expect(page.getByTestId('non-a-listino')).not.toContainText('LIM-03'); // omaggio: non è da listino
  await expect(page.getByTestId('anomalie-da-vedere')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Carica in magazzino' })).toBeDisabled();
  await pom.getByLabel('Visto il prezzo della riga 1').check();
  await pom.getByLabel('Nota della riga 1').fill('aumento di stagione');
  await page.getByRole('button', { name: 'Carica in magazzino' }).click();
  await expect(page.getByText('Fattura caricata in magazzino: 1 documento di carico.')).toBeVisible();

  // 4. sulla riga della fattura resta il confronto, anche nel cloud
  await expect(page.locator('tbody tr').filter({ hasText: 'POMODORI CILIEGINO' })).toContainText('+7,5% ⚠ — aumento di stagione');
  const { data: f } = await s.from('fatture').select('id').eq('numero', numero).single();
  await expect
    .poll(async () => (await s.from('righe_fattura').select('scostamento_percento, fuori_soglia, anomalia_vista, nota_anomalia, riferimento_origine')
      .eq('fattura_id', f!.id).eq('numero_linea', 1).single()).data, { timeout: 60_000 })
    .toEqual({ scostamento_percento: 7.5, fuori_soglia: true, anomalia_vista: true, nota_anomalia: 'aumento di stagione', riferimento_origine: 'listino' });
});
