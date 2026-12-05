// Fase 5d — cartellini stampati del buffet (decisioni del 05/12/2026).
// L'amministratore crea un modello «a tenda» con l'anteprima e carica il logo del gruppo; lo chef non vede la pagina
// dei modelli, stampa i cartellini dal libro allergeni con quel modello: il piatto da verificare parte senza spunta e,
// se lo spunta, la stampa chiede conferma. Alla fine il logo torna com'era e il modello di prova viene tolto.
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';
import { pagineDelMenu } from './menu';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY || !env?.AMMINISTRATORE_EMAIL, 'Serve .env.prova (vedi README)');
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

async function accedi(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}
const chef = () => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === 'chefAlfa').email as string;

// immagine PNG di 1×1 punti
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const ID_LOGO = '5d000000-0000-4000-8000-000000000001';

test.describe.configure({ mode: 'serial' });
const sigla = `K${Date.now().toString().slice(-6)}`;
const modello = `Tenda prova ${sigla}`;
const piatto = `Arrosto cartellino ${sigla}`;
const dolce = `Torta cartellino ${sigla}`;
let logoPrima: { valore: string | null; attivo: boolean } | null = null;

test.beforeAll(async () => {
  const s = servizio();
  const [alfa] = await ok(s.from('strutture').select('id').eq('codice', 'ALFA'));
  const art = async (codice: string, allergeni: string | null, verificata: boolean) =>
    (await ok(s.from('articoli').insert({ codice: `${codice}-${sigla}`, descrizione: `${codice} ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG', allergeni, allergeni_verificati_il: verificata ? new Date().toISOString() : null }).select('id')))[0].id as string;
  const ing = async (nome: string, articolo: string) => {
    const [i] = await ok(s.from('ingredienti').insert({ nome: `${nome} ${sigla}` }).select('id'));
    await ok(s.from('ingredienti_articoli').insert({ ingrediente_id: i.id, articolo_id: articolo }));
    return i.id as string;
  };
  const senape = await ing('Senape cartellino', await art('CAR-S', 'senape', true));
  const crema = await ing('Crema cartellino', await art('CAR-C', null, false));
  const anno = new Date().getFullYear();
  let [rc] = await ok(s.from('ricettari').select('id').eq('struttura_id', alfa.id).eq('anno', anno));
  if (!rc) [rc] = await ok(s.from('ricettari').insert({ struttura_id: alfa.id, anno }).select('id'));
  const ric = async (nome: string, ingrediente: string) => {
    const [r] = await ok(s.from('ricette').insert({ ricettario_id: rc.id, struttura_id: alfa.id, nome, nomi: { en: `${nome} EN` } }).select('id'));
    await ok(s.from('righe_ricetta').insert({ ricetta_id: r.id, struttura_id: alfa.id, ordine: 0, ingrediente_id: ingrediente }));
  };
  await ric(piatto, senape);
  await ric(dolce, crema);
  const [l] = await ok(s.from('impostazioni_gruppo').select('valore, attivo').eq('id', ID_LOGO));
  logoPrima = l ?? null;
});

test.afterAll(async () => {
  const s = servizio();
  await s.from('ricette').update({ attivo: false }).like('nome', `%${sigla}%`);
  await s.from('ingredienti').update({ attivo: false }).like('nome', `%${sigla}%`);
  await s.from('modelli_cartellino').update({ attivo: false }).eq('nome', modello);
  // il logo torna com'era prima della prova
  if (logoPrima) await s.from('impostazioni_gruppo').update({ valore: logoPrima.valore, attivo: logoPrima.attivo }).eq('id', ID_LOGO);
  else await s.from('impostazioni_gruppo').update({ valore: null, attivo: false }).eq('id', ID_LOGO);
});

test('l\'amministratore crea un modello a tenda con l\'anteprima e carica il logo', async ({ page }) => {
  await accedi(page, env!.AMMINISTRATORE_EMAIL, env!.AMMINISTRATORE_PASSWORD);
  await page.goto('/cartellini');
  await expect(page.getByRole('heading', { name: 'Modelli dei cartellini' })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByText('Logo salvato.')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Logo dei cartellini' })).toBeVisible();

  await page.getByRole('button', { name: '＋ Nuovo modello' }).click();
  await page.getByRole('menuitem', { name: /A tenda 10×5 cm/ }).click();
  const finestra = page.getByRole('dialog');
  await expect(finestra.getByTestId('anteprima-cartellino')).toBeVisible();
  await expect(finestra).toContainText('4 per foglio A4');
  await finestra.getByLabel('Nome del modello').fill(modello);
  await finestra.getByText('Solo nome', { exact: true }).click();
  // l'anteprima segue le impostazioni: senza numeri non ci sono cerchi
  await expect(finestra.getByTestId('anteprima-cartellino').locator('circle')).toHaveCount(0);
  await finestra.getByText('Numero e nome', { exact: true }).click();
  await expect(finestra.getByTestId('anteprima-cartellino').locator('circle')).toHaveCount(8);
  await finestra.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('row').filter({ hasText: modello })).toContainText('a tenda');
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  const [m] = await ok(servizio().from('modelli_cartellino').select('impostazioni').eq('nome', modello));
  expect(JSON.parse(m.impostazioni).lati).toBe('tenda');
});

test('lo chef stampa i cartellini dal libro allergeni; il piatto da verificare chiede conferma', async ({ page }) => {
  await accedi(page, chef(), env!.PROVA_PASSWORD);
  expect(await pagineDelMenu(page)).not.toContain('Modelli dei cartellini');
  await page.goto('/libro-allergeni');
  await page.getByPlaceholder('Cerca nella tabella').fill(sigla);
  await expect(page.getByRole('row').filter({ hasText: piatto })).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Stampa i cartellini' }).click();
  const finestra = page.getByRole('dialog', { name: /Cartellini/ });
  await finestra.getByRole('combobox', { name: 'Modello' }).click();
  await page.getByRole('option', { name: modello }).click();
  await expect(finestra).toContainText('4 per foglio A4');
  await finestra.getByRole('button', { name: 'Nessuno' }).click();
  await finestra.getByPlaceholder('Cerca un piatto').fill(sigla);
  const lista = finestra.getByTestId('cartellini-piatti');
  await lista.getByRole('checkbox', { name: piatto }).check();
  await expect(lista.getByRole('checkbox', { name: new RegExp(dolce) })).not.toBeChecked();
  await finestra.getByLabel(`Copie di ${piatto}`).fill('5');
  await expect(finestra.getByTestId('cartellini-totale')).toContainText('5 cartellini · 2 fogli');
  await expect(finestra.getByTestId('anteprima-cartellino')).toContainText('Arrosto');

  const [pdf] = await Promise.all([page.waitForEvent('download'), finestra.getByRole('button', { name: 'Stampa i cartellini (PDF)' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Cartellini .*\.pdf$/);

  await lista.getByRole('checkbox', { name: new RegExp(dolce) }).check();
  await finestra.getByRole('button', { name: 'Stampa i cartellini (PDF)' }).click();
  await expect(page.getByRole('dialog', { name: 'Ci sono piatti da verificare' })).toBeVisible();
  const [pdf2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Stampa lo stesso' }).click()]);
  expect(pdf2.suggestedFilename()).toMatch(/^Cartellini .*\.pdf$/);
});
