// Inserimento di un documento solo da tastiera (Invio) e collegamenti dal Report ai documenti filtrati.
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
  await pagina.getByLabel('Email').fill(email('economoAlfa'));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}
const focus = (p: Page) => p.evaluate(() => {
  const a = document.activeElement as HTMLElement | null;
  return a?.getAttribute('aria-label') ?? (a?.id ? document.querySelector(`label[for="${a.id}"]`)?.textContent : null) ?? a?.textContent ?? '';
});

test('spostamento con molte righe inserito senza mouse, solo con Invio', async ({ page }) => {
  const riceve = `Tastiera ${Date.now().toString().slice(-6)}`;
  await entra(page);
  await page.goto('/magazzino/nuovo/spostamento');
  const k = page.keyboard;

  // il cursore parte dal reparto
  await expect.poll(() => focus(page)).toContain('Reparto che riceve');
  await k.type('Cuc');
  await k.press('Enter'); // sceglie Cucina e passa a «Chi riceve»
  await expect.poll(() => focus(page)).toContain('Chi riceve');
  await k.type(riceve);
  await k.press('Enter');
  await expect.poll(() => focus(page)).toBe('Cerca articolo');

  // riga 1: codice, quantità, destinazione
  await k.type('PAS002');
  await k.press('Enter');
  await expect.poll(() => focus(page)).toContain('Quantità');
  await k.type('2,5');
  await k.press('Enter');
  await expect.poll(() => focus(page)).toContain('Destinazione');
  await k.type('pra');
  await expect(page.locator(':focus')).toHaveValue('pra', { timeout: 3_000 });
  await k.press('Enter'); // sceglie Pranzo e torna alla ricerca, pronta per il prossimo articolo
  await expect.poll(() => focus(page)).toBe('Cerca articolo');

  // riga 2: con le frecce si sceglie il secondo risultato; la destinazione resta quella della riga sopra
  await k.type('balsamico');
  await expect(page.getByRole('button', { name: /balsamico/i }).first()).toBeVisible();
  await k.press('Enter');
  await expect.poll(() => focus(page)).toContain('Quantità');
  await k.type('1');
  await k.press('Enter');
  await k.press('Enter'); // destinazione già impostata: avanti
  await expect.poll(() => focus(page)).toBe('Cerca articolo');

  // riga 3: unità cambiata con U
  await k.type('PAS001');
  await k.press('Enter');
  await expect.poll(() => focus(page)).toContain('Quantità');
  await k.type('1');
  await k.press('u');
  await expect(page.locator('[data-riga]').nth(2)).toContainText('= ');
  await k.press('Enter');
  await expect.poll(() => focus(page)).toContain('Destinazione');
  await k.type('cen');
  await k.press('Enter');

  // ricerca vuota + Invio = Salva; Invio salva
  await expect.poll(() => focus(page)).toBe('Cerca articolo');
  await k.press('Enter');
  await expect.poll(() => focus(page)).toContain('Salva documento');
  await k.press('Enter');
  await expect(page).toHaveURL(/\/magazzino(\?|$)/);
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  const s = servizio();
  // la coda d'invio può partire un attimo dopo «Sincronizzato»: si aspetta il documento nel cloud
  await expect.poll(async () => (await s.from('documenti').select('id').eq('ricevuto_da', riceve)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: doc } = await s.from('documenti').select('id').eq('ricevuto_da', riceve).single();
  // le righe arrivano con la coda d'invio: si aspetta che ci siano tutte, con i loro dati
  await expect.poll(async () => (await s.from('righe_documento').select('destinazione').eq('documento_id', doc!.id).order('creato_il')).data?.map((r) => r.destinazione), { timeout: 60_000 })
    .toEqual(['pranzo', 'pranzo', 'cena']);
  const { data: righe } = await s.from('righe_documento').select('destinazione, quantita, unita').eq('documento_id', doc!.id).order('creato_il');
  expect(Number(righe![0].quantita)).toBe(2.5);
  expect(righe![2].unita).not.toBe('KG'); // unità di acquisto scelta con U
});

test('Report: «Vedi i documenti da attribuire» apre l\'elenco filtrato con lo stesso totale', async ({ page }) => {
  // un documento con una riga senza destinazione (speso non attribuito)
  const s = servizio();
  const { data: alfa } = await s.from('strutture').select('id').eq('codice', 'ALFA').single();
  const { data: rep } = await s.from('reparti').select('id').eq('struttura_id', alfa!.id).eq('nome', 'Cucina').limit(1).single();
  const { data: art } = await s.from('articoli').select('id, um_uscita').like('codice', 'PAS%').limit(1).single();
  const { data: admin } = await s.from('utenti').select('id').eq('ruolo', 'amministratore').limit(1).single();
  const traccia = { creato_da: admin!.id, modificato_da: admin!.id };
  const oggi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  const riceve = `Non attribuito ${Date.now().toString().slice(-6)}`;
  const { data: d } = await s.from('documenti').insert({
    struttura_id: alfa!.id, tipo: 'spostamento', data: oggi, reparto_id: rep!.id, consegnato_da: admin!.id, ricevuto_da: riceve, ...traccia,
  }).select('id').single();
  await s.from('righe_documento').insert({
    documento_id: d!.id, struttura_id: alfa!.id, articolo_id: art!.id, quantita: 1, unita: art!.um_uscita, destinazione: null, ...traccia,
  });

  await entra(page);
  await page.goto('/report'); // dopo l'accesso si apre la pagina principale
  const riquadro = page.locator('[data-aiuto="report.non-attribuito"]');
  const importo = riquadro.locator('p').nth(2);
  await expect(importo).not.toHaveText('0,00 €', { timeout: 60_000 });
  await page.waitForTimeout(1500); // il report si ricalcola mentre arrivano i dati
  const importoReport = (await importo.innerText()).trim();
  await riquadro.getByRole('link', { name: /Vedi i documenti da attribuire/ }).click();

  await expect(page).toHaveURL(/dest=nessuna/);
  await expect(page.getByText(/Destinazione: nessuna/)).toBeVisible();
  await expect(page.locator('tbody tr').filter({ hasText: riceve })).toBeVisible({ timeout: 30_000 });
  // il totale delle righe trovate è il dato del report
  const piede = page.locator('tbody tr').last();
  await expect(piede).toContainText(importoReport);

  // correzione: si apre il documento, si sceglie la destinazione, si salva; tornando indietro non c'è più
  await page.locator('tbody tr').filter({ hasText: riceve }).click();
  await page.getByRole('combobox', { name: 'Destinazione (facoltativa)' }).click();
  await page.getByRole('option', { name: 'Pranzo', exact: true }).click();
  await page.getByRole('button', { name: 'Salva modifiche' }).click();
  await expect(page.getByTestId('stato-modifiche')).toHaveText('Nessuna modifica da salvare', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Indietro' }).click();
  await expect(page).toHaveURL(/dest=nessuna/);
  await expect(page.locator('tbody tr').filter({ hasText: riceve })).toHaveCount(0);
});
