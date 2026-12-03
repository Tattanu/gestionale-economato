// Fase 5b-1 — ricettario e ricette (decisioni del 03/12/2026).
// Lo chef apre il ricettario della stagione, scrive il ragù (ingrediente mai caricato: contano tutte le marche) e le
// lasagne (ingrediente in casa + ragù come semilavorato + sesamo aggiunto a mano): gli allergeni del piatto si
// calcolano mentre scrive e arrivano al server righe e quantità. Il ricevimento senza permesso legge soltanto.
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

async function accedi(page: Page, chi: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email(chi));
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

async function scegli(page: Page, campo: string, testo: string) {
  await page.getByRole('combobox', { name: campo }).fill(testo);
  await page.getByRole('option', { name: new RegExp(testo) }).click();
}

test.describe.configure({ mode: 'serial' });
const sigla = Date.now().toString().slice(-7);
const pasta = `Pasta all'uovo prova ${sigla}`;
const sedano = `Sedano prova ${sigla}`;
const ragu = `Ragù prova ${sigla}`;
const lasagne = `Lasagne prova ${sigla}`;
const anno = new Date().getFullYear();

test.beforeAll(async () => {
  const s = servizio();
  const [alfa] = await ok(s.from('strutture').select('id').eq('codice', 'ALFA'));
  const [a] = await ok(s.from('articoli').insert({
    codice: `RIC-A-${sigla}`, descrizione: `Pasta uovo marca A ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG',
    allergeni: 'glutine,uova', allergeni_verificati_il: new Date().toISOString(),
  }).select('id'));
  const [b] = await ok(s.from('articoli').insert({
    codice: `RIC-B-${sigla}`, descrizione: `Sedano marca B ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG',
    allergeni: 'sedano', allergeni_verificati_il: new Date().toISOString(),
  }).select('id'));
  // la pasta è nel magazzino di ALFA; il sedano non è mai stato caricato
  await ok(s.from('marche_in_casa').insert({ id: `${alfa.id}:${a.id}`, struttura_id: alfa.id, articolo_id: a.id, in_casa: true, ultimo_carico_il: new Date().toISOString() }));
  const [ip] = await ok(s.from('ingredienti').insert({ nome: pasta }).select('id'));
  const [is] = await ok(s.from('ingredienti').insert({ nome: sedano }).select('id'));
  await ok(s.from('ingredienti_articoli').insert([{ ingrediente_id: ip.id, articolo_id: a.id }, { ingrediente_id: is.id, articolo_id: b.id }]));
  const esiste = await ok(s.from('ricettari').select('id').eq('struttura_id', alfa.id).eq('anno', anno));
  if (!esiste.length) await ok(s.from('ricettari').insert({ struttura_id: alfa.id, anno }));
});

// i dati di prova non restano negli elenchi (si disattivano, non si cancellano)
test.afterAll(async () => {
  const s = servizio();
  await s.from('ricette').update({ attivo: false }).like('nome', `%prova ${sigla}%`);
  await s.from('ingredienti').update({ attivo: false }).like('nome', `%prova ${sigla}%`);
});

test('chef: ricetta con semilavorato, quantità facoltative e allergene aggiunto a mano', async ({ page }) => {
  await accedi(page, 'chefAlfa');
  await page.goto(`/ricette?anno=${anno}`);
  await expect(page.getByRole('heading', { name: 'Ricettario' })).toBeVisible();

  // ragù: il sedano non è mai stato caricato → contano tutte le marche collegate
  await page.getByRole('link', { name: '＋ Nuova ricetta' }).click();
  await page.getByRole('textbox', { name: 'Nome del piatto (italiano)' }).fill(ragu);
  await page.getByRole('textbox', { name: 'Nome in inglese' }).fill(`Ragout test ${sigla}`);
  await scegli(page, 'Aggiungi un ingrediente', sedano);
  await expect(page.getByTestId('riga-ricetta')).toContainText('mai caricato: tutte le marche');
  // allergene aggiunto a mano SENZA motivo: si salva lo stesso (il motivo è facoltativo)
  await page.locator('[data-aiuto="ricetta.aggiunti"]').getByText('Latte', { exact: true }).click();
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page).toHaveURL(/\/ricette\?anno=/);
  await expect(page.getByRole('row', { name: new RegExp(ragu) })).toContainText('Sedano');
  await expect(page.getByRole('row', { name: new RegExp(ragu) })).toContainText('Latte');

  // lasagne: pasta in casa + ragù semilavorato + sesamo aggiunto a mano (con il motivo)
  await page.getByRole('link', { name: '＋ Nuova ricetta' }).click();
  await page.getByRole('textbox', { name: 'Nome del piatto (italiano)' }).fill(lasagne);
  await scegli(page, 'Aggiungi un ingrediente', pasta);
  await scegli(page, 'Aggiungi un semilavorato', ragu);
  await page.getByRole('textbox', { name: `Quantità di ${pasta}` }).fill('0,25');
  await page.locator('[data-aiuto="ricetta.aggiunti"]').getByText('Sesamo', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Motivo (facoltativo)' }).fill('sesamo nella guarnizione');
  const allergeni = page.locator('[data-aiuto="ricetta.allergeni"]');
  for (const a of ['Glutine', 'Uova', 'Sedano', 'Sesamo']) await expect(allergeni.getByText(a, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page).toHaveURL(/\/ricette\?anno=/);
  const riga = page.getByRole('row', { name: new RegExp(lasagne) });
  for (const a of ['Glutine', 'Uova', 'Sedano', 'Sesamo']) await expect(riga).toContainText(a);

  // sul server: ricetta, righe (una con la quantità) e allergene aggiunto
  const s = servizio();
  await expect.poll(async () => (await s.from('ricette').select('id, allergeni_aggiunti, nota_aggiunti').eq('nome', lasagne)).data?.[0], { timeout: 60_000 })
    .toMatchObject({ allergeni_aggiunti: 'sesamo', nota_aggiunti: 'sesamo nella guarnizione' });
  const [r] = await ok(s.from('ricette').select('id').eq('nome', lasagne));
  await expect.poll(async () => (await s.from('righe_ricetta').select('id').eq('ricetta_id', r.id)).data?.length, { timeout: 60_000 }).toBe(2);
  const righe = await ok(s.from('righe_ricetta').select('quantita, semilavorato_id').eq('ricetta_id', r.id));
  expect(righe.map((x) => (x.quantita === null ? null : Number(x.quantita))).sort()).toEqual([0.25, null]);
});

test('ricevimento senza permesso: legge il ricettario ma non scrive', async ({ page }) => {
  await accedi(page, 'ricevimentoAlfa');
  await page.goto(`/ricette?anno=${anno}`);
  await expect(page.getByRole('row', { name: new RegExp(lasagne) })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('link', { name: '＋ Nuova ricetta' })).toHaveCount(0);
  await page.getByRole('row', { name: new RegExp(lasagne) }).click();
  await expect(page.getByRole('textbox', { name: 'Nome del piatto (italiano)' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Salva' })).toHaveCount(0);
});
