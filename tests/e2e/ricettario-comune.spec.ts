// Fase 5b-2 — ricettario comune e import (decisioni del 03/12/2026).
// Lo chef di ALFA apre il ricettario dell'anno prossimo e importa il ricettario di BETA dell'anno scorso: arrivano le
// lasagne e, da solo, il ragù che c'è dentro (anche se tolto dalle spunte). Al secondo import le lasagne sono «già c'è».
// Nel comune il ragù non cambiato compare una volta sola, usato in due ricettari; dopo una modifica della copia compare
// anche «Ragù · ALFA anno», mentre nel ricettario di ALFA resta «Ragù».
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

/** testo cercato così com'è (i nomi di prova contengono parentesi) */
const testo = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

test.describe.configure({ mode: 'serial' });
const sigla = `C${Date.now().toString().slice(-6)}`;
const ragu = `Ragù comune prova ${sigla}`;
const lasagne = `Lasagne comune prova ${sigla}`;
const anno = new Date().getFullYear();
let alfa: { id: string; nome: string };
let beta: { id: string; nome: string };
const id: Record<string, string> = {};

test.beforeAll(async () => {
  const s = servizio();
  [alfa] = await ok(s.from('strutture').select('id, nome').eq('codice', 'ALFA'));
  [beta] = await ok(s.from('strutture').select('id, nome').eq('codice', 'BETA'));
  const [a] = await ok(s.from('articoli').insert({
    codice: `COM-A-${sigla}`, descrizione: `Pasta comune prova ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG',
    allergeni: 'glutine', allergeni_verificati_il: new Date().toISOString(),
  }).select('id'));
  const [b] = await ok(s.from('articoli').insert({
    codice: `COM-B-${sigla}`, descrizione: `Sedano comune prova ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG',
    allergeni: 'sedano', allergeni_verificati_il: new Date().toISOString(),
  }).select('id'));
  const [ip] = await ok(s.from('ingredienti').insert({ nome: `Pasta comune prova ${sigla}` }).select('id'));
  const [is] = await ok(s.from('ingredienti').insert({ nome: `Sedano comune prova ${sigla}` }).select('id'));
  await ok(s.from('ingredienti_articoli').insert([{ ingrediente_id: ip.id, articolo_id: a.id }, { ingrediente_id: is.id, articolo_id: b.id }]));
  // ricettario di BETA dell'anno scorso con ragù e lasagne (il ragù è un semilavorato delle lasagne)
  let [rb] = await ok(s.from('ricettari').select('id').eq('struttura_id', beta.id).eq('anno', anno - 1));
  if (!rb) [rb] = await ok(s.from('ricettari').insert({ struttura_id: beta.id, anno: anno - 1 }).select('id'));
  const [r] = await ok(s.from('ricette').insert({ ricettario_id: rb.id, struttura_id: beta.id, nome: ragu }).select('id'));
  const [l] = await ok(s.from('ricette').insert({ ricettario_id: rb.id, struttura_id: beta.id, nome: lasagne }).select('id'));
  id.raguBeta = r.id;
  id.lasagneBeta = l.id;
  await ok(s.from('righe_ricetta').insert([
    { ricetta_id: r.id, struttura_id: beta.id, ingrediente_id: is.id, quantita: '0.5', unita: 'kg', ordine: 0 },
    { ricetta_id: l.id, struttura_id: beta.id, ingrediente_id: ip.id, ordine: 0 },
    { ricetta_id: l.id, struttura_id: beta.id, semilavorato_id: r.id, ordine: 1 },
  ]));
});

// i dati di prova non restano negli elenchi (si disattivano, non si cancellano)
test.afterAll(async () => {
  const s = servizio();
  await s.from('ricette').update({ attivo: false }).like('nome', `%${sigla}%`);
  await s.from('ingredienti').update({ attivo: false }).like('nome', `%${sigla}%`);
});

test('chef: importa un ricettario intero di un\'altra struttura, con il semilavorato', async ({ page }) => {
  await accedi(page, 'chefAlfa');
  await page.goto(`/ricette?anno=${anno + 1}`);
  await expect(page.getByRole('heading', { name: 'Ricettario' })).toBeVisible();
  const apri = page.getByRole('button', { name: `Apri il ricettario ${anno + 1}` });
  if (await apri.isVisible().catch(() => false)) await apri.click();
  await page.getByRole('button', { name: 'Importa ricette' }).click();
  const finestra = page.getByRole('dialog');
  await finestra.getByRole('combobox', { name: 'Da dove' }).click();
  await page.getByRole('option', { name: testo(`${beta.nome} ${anno - 1}`) }).click();
  // tutto spuntato; tolgo il ragù: arriva lo stesso perché è dentro le lasagne
  await expect(finestra.getByRole('checkbox', { name: lasagne })).toBeChecked();
  await finestra.getByRole('checkbox', { name: ragu }).uncheck();
  await expect(finestra.getByText(`${ragu} (dentro ${lasagne})`)).toBeVisible();
  await finestra.getByRole('button', { name: /^Importa \d+ ricette$/ }).click();
  await expect(finestra).toBeHidden();
  const riga = page.getByRole('row', { name: new RegExp(lasagne) });
  await expect(riga).toContainText('Glutine', { timeout: 30_000 });
  await expect(riga).toContainText('Sedano');

  // sul server: copie con l'origine, semilavorato collegato alla copia del ragù nel ricettario di ALFA
  const s = servizio();
  await expect.poll(async () => (await s.from('ricette').select('id').eq('struttura_id', alfa.id).like('nome', `%${sigla}%`).eq('attivo', true)).data?.length, { timeout: 60_000 }).toBe(2);
  const [la] = await ok(s.from('ricette').select('id, origine_id').eq('struttura_id', alfa.id).eq('nome', lasagne).eq('attivo', true));
  const [ra] = await ok(s.from('ricette').select('id, origine_id').eq('struttura_id', alfa.id).eq('nome', ragu).eq('attivo', true));
  expect(la.origine_id).toBe(id.lasagneBeta);
  expect(ra.origine_id).toBe(id.raguBeta);
  await expect.poll(async () => (await s.from('righe_ricetta').select('semilavorato_id').eq('ricetta_id', la.id).not('semilavorato_id', 'is', null)).data?.[0]?.semilavorato_id, { timeout: 60_000 }).toBe(ra.id);
  id.raguAlfa = ra.id;

  // secondo import: le lasagne ci sono già
  await page.getByRole('button', { name: 'Importa ricette' }).click();
  await finestra.getByRole('combobox', { name: 'Da dove' }).click();
  await page.getByRole('option', { name: testo(`${beta.nome} ${anno - 1}`) }).click();
  await expect(finestra.getByRole('checkbox', { name: new RegExp(lasagne) })).toBeDisabled();
  await expect(finestra.getByText('già c\'è').first()).toBeVisible();
  await finestra.getByRole('button', { name: 'Annulla' }).click();
});

test('comune: ricetta non cambiata una volta sola; cambiata = versione con struttura e anno', async ({ page }) => {
  await accedi(page, 'chefAlfa');
  await page.goto('/ricette/comune');
  await page.getByRole('textbox', { name: 'Cerca in Ricettario comune' }).fill(sigla);
  await expect(page.getByRole('row', { name: new RegExp(ragu) })).toHaveCount(1, { timeout: 30_000 });
  const r = page.getByRole('row', { name: new RegExp(ragu) });
  await expect(r).toContainText(`${alfa.nome} ${anno + 1}`);
  await expect(r).toContainText(`${beta.nome} ${anno - 1}`);

  // la copia di ALFA cambia la quantità: diventa un'altra ricetta
  await page.goto(`/ricette/${id.raguAlfa}`);
  await expect(page.getByText(`importata da ${beta.nome} ${anno - 1}`)).toBeVisible();
  await page.getByRole('textbox', { name: /^Quantità di / }).fill('0,7');
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page).toHaveURL(/\/ricette\?anno=/);
  await expect(page.getByRole('row', { name: new RegExp(`^${ragu}`) })).toHaveCount(1);

  await page.goto('/ricette/comune');
  await page.getByRole('textbox', { name: 'Cerca in Ricettario comune' }).fill(sigla);
  await expect(page.getByRole('row', { name: new RegExp(ragu) })).toHaveCount(2, { timeout: 30_000 });
  await expect(page.getByRole('row', { name: testo(`${ragu} · ${alfa.nome} ${anno + 1}`) })).toContainText('versione cambiata');
  // anche le lasagne di ALFA (con dentro il ragù cambiato) sono ora una versione diversa
  await expect(page.getByRole('row', { name: new RegExp(lasagne) })).toHaveCount(2);

  // la ricetta di BETA si apre in sola lettura
  await page.getByRole('row', { name: new RegExp(`${testo(ragu).source}.*${testo(beta.nome).source}`) }).first().click();
  await expect(page.getByText('altra struttura: sola lettura')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salva' })).toHaveCount(0);
});
