// Fase 3f — DDT di reso al fornitore e distruzione (decisioni del 15/10 e del 27/10/2026). Il magazziniere:
// 1. distrugge della pasta scaduta: motivo obbligatorio, costo sulle perdite;
// 2. carica una fattura d'esempio, rende 2 kg di pomodori di quella fattura (escono i suoi lotti, 2,40 €/kg), poi
//    importa la nota di credito per merce resa che cita il reso: tipo proposto «merce resa», reso già scelto,
//    «Abbina al reso»: il reso vale 4,00 € (la nota) e i 0,80 € che mancano vanno sulle perdite.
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

/** Nota di credito per merce resa: 2 kg di pomodori riconosciuti 4,00 €, con il numero del reso nella causale. */
function notaReso(numero: string, numeroReso: number): string {
  return ESEMPIO
    .replace('<TipoDocumento>TD01</TipoDocumento>', '<TipoDocumento>TD04</TipoDocumento>')
    .replace('<Data>2026-09-21</Data>', '<Data>2026-09-28</Data>')
    .replace('<Numero>A/123</Numero>', `<Numero>${numero}</Numero>`)
    .replace('<ImportoTotaleDocumento>137.10</ImportoTotaleDocumento>',
      `<ImportoTotaleDocumento>4.16</ImportoTotaleDocumento>\n        <Causale>RESO MERCE DDT N. ${numeroReso}</Causale>`)
    .replace(/<DatiDDT>.*?<\/DatiDDT>/, '')
    .replace(/<DatiBeniServizi>[\s\S]*<\/DatiBeniServizi>/, `<DatiBeniServizi>
      <DettaglioLinee>
        <NumeroLinea>1</NumeroLinea>
        <CodiceArticolo><CodiceTipo>COD. FORNITORE</CodiceTipo><CodiceValore>POM-01</CodiceValore></CodiceArticolo>
        <Descrizione>RESO POMODORI CILIEGINO</Descrizione>
        <Quantita>2.000</Quantita>
        <UnitaMisura>KG</UnitaMisura>
        <PrezzoUnitario>2.00</PrezzoUnitario>
        <PrezzoTotale>4.00</PrezzoTotale>
        <AliquotaIVA>4.00</AliquotaIVA>
      </DettaglioLinee>
      <DatiRiepilogo><AliquotaIVA>4.00</AliquotaIVA><ImponibileImporto>4.00</ImponibileImporto><Imposta>0.16</Imposta><EsigibilitaIVA>I</EsigibilitaIVA></DatiRiepilogo>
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

test('distruzione: senza motivo non si salva; con il motivo la merce esce sulle perdite', async ({ page }) => {
  const s = servizio();
  if ((await s.from('motivi_distruzione').select('id').limit(1)).error) test.skip(true, 'Migrazione 16 non applicata');
  await entra(page);
  await page.goto('/magazzino/nuovo/distruzione');
  await expect(page.getByRole('heading', { name: 'Distruzione merce' })).toBeVisible();
  await page.getByTestId('cerca-articolo-documento').fill('PAS001');
  await page.getByRole('button', { name: /PAS001.*giacenza/ }).first().click();
  await page.getByRole('textbox', { name: 'Quantità' }).fill('0,5');
  await expect(page.getByRole('combobox', { name: 'Dove va il costo' })).toHaveValue('Perdite e distruzioni');
  await page.getByRole('button', { name: 'Salva documento' }).click();
  await expect(page.getByText('Scegli il motivo della distruzione')).toBeVisible();

  const nota = `Prova automatica ${Date.now()}`;
  await page.getByRole('combobox', { name: 'Motivo della distruzione' }).click();
  await page.getByRole('option', { name: 'Scaduto', exact: true }).click();
  await page.getByRole('textbox', { name: /^Note/ }).fill(nota);
  await page.getByRole('button', { name: 'Salva documento' }).click();
  await expect(page.getByRole('heading', { name: /^Magazzino/ })).toBeVisible();

  // nel cloud: documento con il motivo, riga valorizzata sulle perdite
  await expect.poll(async () => (await s.from('documenti').select('id').eq('note', nota)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: d } = await s.from('documenti').select('id, tipo, motivo_id, motivi_distruzione(nome)').eq('note', nota).single();
  expect(d!.tipo).toBe('distruzione');
  expect((d as unknown as { motivi_distruzione: { nome: string } }).motivi_distruzione.nome).toBe('Scaduto');
  await expect.poll(async () => (await s.from('valorizzazioni').select('destinazione, effetto').eq('documento_id', d!.id)).data, { timeout: 60_000 })
    .toEqual([{ destinazione: 'perdite', effetto: 'scarico' }]);
});

test('reso al fornitore dalla fattura, poi la nota per merce resa: perdita della differenza', async ({ page }) => {
  const s = servizio();
  if ((await s.from('motivi_distruzione').select('id').limit(1)).error) test.skip(true, 'Migrazione 16 non applicata');
  const { data: art } = await s.from('articoli').select('id').eq('codice', 'POM-01-ORT').maybeSingle();
  test.skip(!art, 'Serve l\'articolo POM-01-ORT (lo crea il test del carico delle fatture)');
  const giro = Date.now().toString().slice(-7);
  const numeroFattura = `RSF/${giro}`;
  const numeroNota = `RNC/${giro}`;

  await entra(page);
  // 1. la fattura, caricata in magazzino (12,5 kg di pomodori a 2,40 €/kg)
  await importa(page, 'fattura.xml', ESEMPIO.replace('<Numero>A/123</Numero>', `<Numero>${numeroFattura}</Numero>`), numeroFattura);
  await expect(page.getByTestId('carico-fattura').getByText('tutte le righe abbinate')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('confronto-1')).toBeVisible({ timeout: 15_000 });
  const visto = page.getByLabel('Visto il prezzo della riga 1');
  if (await visto.isVisible()) await visto.check();
  await page.getByRole('button', { name: 'Carica in magazzino' }).click();
  await expect(page.getByText(/Fattura caricata in magazzino/)).toBeVisible();

  // 2. il reso di 2 kg: fornitore, fattura d'acquisto, valore proposto dal costo della fattura
  await page.goto('/magazzino/nuovo/reso_fornitore');
  await expect(page.getByRole('heading', { name: 'DDT di reso al fornitore' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Fornitore' }).click();
  await page.getByRole('option', { name: 'Ortofrutta di Prova S.r.l.' }).click();
  await page.getByRole('combobox', { name: "Fattura d'acquisto (facoltativa)" }).click();
  await page.getByRole('option', { name: new RegExp(`n\\. ${numeroFattura.replace('/', '\\/')} del`) }).click();
  await page.getByRole('combobox', { name: 'Trasportatore' }).fill('Vettore di prova');
  await page.getByTestId('cerca-articolo-documento').fill('POM-01');
  await page.getByRole('button', { name: /POM-01-ORT/ }).first().click();
  await page.getByRole('textbox', { name: 'Quantità' }).fill('2');
  await expect(page.getByRole('textbox', { name: /Valore del reso/ })).toHaveValue('2,4');
  await page.getByRole('button', { name: 'Salva documento' }).click();
  await expect(page.getByRole('heading', { name: /^Magazzino/ })).toBeVisible();

  // nel cloud: escono i lotti della fattura, 2 kg × 2,40 = 4,80 €; il reso vale 4,80 €, nessuna perdita
  const { data: f } = await s.from('fatture').select('id').eq('numero', numeroFattura).single();
  await expect.poll(async () => (await s.from('documenti').select('id').eq('tipo', 'reso_fornitore').eq('fattura_id', f!.id)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: reso } = await s.from('documenti').select('id, numero, trasportatore').eq('tipo', 'reso_fornitore').eq('fattura_id', f!.id).single();
  expect(reso!.trasportatore).toBe('Vettore di prova');
  await expect.poll(async () => (await s.from('valorizzazioni').select('importo, perdita, effetto').eq('documento_id', reso!.id)).data, { timeout: 60_000 })
    .toEqual([{ importo: 4.8, perdita: 0, effetto: 'reso' }]);

  // 3. la nota di credito per merce resa che cita il reso: 4,00 €
  await importa(page, 'nota.xml', notaReso(numeroNota, reso!.numero), numeroNota);
  await expect(page.getByTestId('nota-credito')).toContainText('Proposta dal programma: merce resa');
  const abbina = page.getByTestId('nota-merce-resa');
  await expect(abbina.getByRole('radio', { checked: true })).toHaveCount(1, { timeout: 15_000 });
  await expect(page.getByTestId('piano-reso')).toContainText('perdita 0,80 €');
  await page.getByRole('button', { name: 'Abbina al reso' }).click();
  await expect(page.getByTestId('nota-applicata')).toContainText('DDT di reso n.');

  // nel cloud: nota abbinata, valore della nota sul reso, perdita di 0,80 €
  await expect.poll(async () => (await s.from('documenti').select('nota_id').eq('id', reso!.id).single()).data?.nota_id, { timeout: 60_000 }).toBeTruthy();
  await expect.poll(async () => (await s.from('valorizzazioni').select('perdita').eq('documento_id', reso!.id)).data, { timeout: 60_000 })
    .toEqual([{ perdita: 0.8 }]);
  const { data: nc } = await s.from('fatture').select('stato, tipo_nota').eq('numero', numeroNota).single();
  expect(nc).toEqual({ stato: 'caricata', tipo_nota: 'merce_resa' });
});
