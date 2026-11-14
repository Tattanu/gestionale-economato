// Fase 3e — nota di credito di prezzo (decisioni del 20/10/2026). Il magazziniere carica una fattura d'esempio,
// poi importa la nota di credito che la cita (abbuono di 5,00 € sui pomodori): il tipo proposto è «di prezzo», la
// fattura citata è già spuntata, l'abbuono va sui lotti dei pomodori; applicata, il lotto vale 5,00 € in meno.
// Numeri di fattura e di nota nuovi a ogni giro.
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

/** Nota di credito d'esempio che cita la fattura: una riga di abbuono sui pomodori. */
function notaDiCredito(numero: string, fattura: string): string {
  return ESEMPIO
    .replace('<TipoDocumento>TD01</TipoDocumento>', '<TipoDocumento>TD04</TipoDocumento>')
    .replace('<Data>2026-09-21</Data>', '<Data>2026-09-25</Data>')
    .replace('<Numero>A/123</Numero>', `<Numero>${numero}</Numero>`)
    .replace('<ImportoTotaleDocumento>137.10</ImportoTotaleDocumento>',
      '<ImportoTotaleDocumento>5.20</ImportoTotaleDocumento>\n        <Causale>ABBUONO DIFFERENZA PREZZO POMODORI</Causale>')
    .replace(/<DatiDDT>.*?<\/DatiDDT>/, `<DatiFattureCollegate><IdDocumento>${fattura}</IdDocumento><Data>2026-09-21</Data></DatiFattureCollegate>`)
    .replace(/<DatiBeniServizi>[\s\S]*<\/DatiBeniServizi>/, `<DatiBeniServizi>
      <DettaglioLinee>
        <NumeroLinea>1</NumeroLinea>
        <CodiceArticolo><CodiceTipo>COD. FORNITORE</CodiceTipo><CodiceValore>POM-01</CodiceValore></CodiceArticolo>
        <Descrizione>DIFFERENZA PREZZO POMODORI CILIEGINO</Descrizione>
        <Quantita>12.500</Quantita>
        <UnitaMisura>KG</UnitaMisura>
        <PrezzoUnitario>0.40</PrezzoUnitario>
        <PrezzoTotale>5.00</PrezzoTotale>
        <AliquotaIVA>4.00</AliquotaIVA>
      </DettaglioLinee>
      <DatiRiepilogo><AliquotaIVA>4.00</AliquotaIVA><ImponibileImporto>5.00</ImponibileImporto><Imposta>0.20</Imposta><EsigibilitaIVA>I</EsigibilitaIVA></DatiRiepilogo>
    </DatiBeniServizi>`);
}

async function entra(pagina: Page) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email('magazziniereAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

async function importa(page: Page, nome: string, xml: string, numero: string) {
  await page.goto('/fatture');
  await page.getByRole('button', { name: /Importa fatture/ }).click();
  await page.locator('input[type=file]').setInputFiles([{ name: nome, mimeType: 'application/xml', buffer: Buffer.from(xml) }]);
  await page.getByRole('button', { name: 'Importa 1 fattura' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('tbody tr').filter({ hasText: numero })).toBeVisible();
  await page.locator('tbody tr').filter({ hasText: numero }).click();
  await expect(page).toHaveURL(/\/fatture\/[0-9a-f-]{36}/);
}

test('nota di credito di prezzo: abbuono sui lotti della fattura citata', async ({ page }) => {
  const s = servizio();
  if ((await s.from('abbuoni').select('id').limit(1)).error) test.skip(true, 'Migrazione 15 non applicata');
  const { data: art } = await s.from('articoli').select('id').eq('codice', 'POM-01-ORT').maybeSingle();
  test.skip(!art, 'Serve l\'articolo POM-01-ORT (lo crea il test del carico delle fatture)');
  const giro = Date.now().toString().slice(-7);
  const numeroFattura = `NCF/${giro}`;
  const numeroNota = `NC/${giro}`;

  await entra(page);
  // 1. la fattura, caricata in magazzino
  await importa(page, 'fattura.xml', ESEMPIO.replace('<Numero>A/123</Numero>', `<Numero>${numeroFattura}</Numero>`), numeroFattura);
  await expect(page.getByTestId('carico-fattura').getByText('tutte le righe abbinate')).toBeVisible({ timeout: 15_000 });
  // il listino di prova mette i pomodori fuori soglia: si aspetta il confronto e si spunta «Visto»
  await expect(page.getByTestId('confronto-1')).toBeVisible({ timeout: 15_000 });
  const visto = page.getByLabel('Visto il prezzo della riga 1');
  if (await visto.isVisible()) await visto.check();
  await page.getByRole('button', { name: 'Carica in magazzino' }).click();
  await expect(page.getByText(/Fattura caricata in magazzino/)).toBeVisible();

  // 2. la nota di credito che la cita
  await importa(page, 'nota.xml', notaDiCredito(numeroNota, numeroFattura), numeroNota);
  const nota = page.getByTestId('nota-credito');
  await expect(nota).toContainText('Proposta dal programma: di prezzo');
  await expect(nota.getByRole('checkbox', { name: `Abbuono sulla fattura ${numeroFattura}` })).toBeChecked();
  await expect(page.getByTestId('riga-nota-1')).toContainText('Sui lotti di questo articolo: POM-01-ORT −5,00 €');
  await expect(page.getByTestId('quadratura-nota')).toContainText('torna al centesimo');
  await page.getByRole('button', { name: 'Applica la nota di credito' }).click();
  await expect(page.getByTestId('nota-applicata')).toContainText(`Fattura n. ${numeroFattura}`);

  // 3. nel cloud: 5,00 € di abbuono sul lotto dei pomodori della fattura; nota «caricata», di prezzo
  // la nota arriva nel cloud con l'invio in coda: si aspetta
  await expect.poll(async () => (await s.from('fatture').select('id').eq('numero', numeroNota)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: f } = await s.from('fatture').select('id').eq('numero', numeroFattura).single();
  const { data: nc } = await s.from('fatture').select('id').eq('numero', numeroNota).single();
  await expect.poll(async () => (await s.from('fatture').select('stato, tipo_nota').eq('id', nc!.id).single()).data, { timeout: 60_000 })
    .toEqual({ stato: 'caricata', tipo_nota: 'prezzo' });
  await expect.poll(async () => (await s.from('abbuoni').select('id').eq('nota_id', nc!.id)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: ab } = await s.from('abbuoni').select('importo, fattura_id, riga_documento_id').eq('nota_id', nc!.id);
  expect(ab!.map((a) => [a.importo, a.fattura_id])).toEqual([[5, f!.id]]);
  const { data: lotto } = await s.from('righe_documento').select('articolo_id').eq('id', ab![0].riga_documento_id).single();
  expect(lotto!.articolo_id).toBe(art!.id);
});
