// Fase 5a — allergeni dei prodotti, ingredienti, ruolo Chef (decisioni del 03/12/2026).
// 1. L'economo apre «Allergeni dei prodotti», trova un articolo nuovo tra i «da verificare», segna glutine e latte e
//    conferma: sul server il prodotto è verificato.
// 2. Lo chef vede solo le sue voci di menu, non riceve dati di costo (fatture, listini, documenti) né dal server né
//    sul dispositivo, e crea un ingrediente con quel prodotto: allergeni dell'ingrediente = glutine e latte.
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';
import { pagineDelMenu } from './menu';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

/** Tabelle che PowerSync manda a un utente al primo allineamento (null se l'indirizzo non è noto). */
async function tabelleSincronizzate(token: string): Promise<Set<string> | null> {
  const locale = resolve(import.meta.dirname, '..', '..', '.env.local');
  const url = process.env.VITE_POWERSYNC_URL
    ?? (existsSync(locale) ? readFileSync(locale, 'utf8').match(/^VITE_POWERSYNC_URL=(.*)$/m)?.[1]?.trim() : undefined);
  if (!url) return null;
  const r = await fetch(`${url.replace(/\/$/, '')}/sync/stream`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw_data: true, client_id: 'prova-permessi', buckets: [], include_checksum: true }),
  });
  const tabelle = new Set<string>();
  const lettore = r.body!.getReader();
  const dec = new TextDecoder();
  let resto = '';
  for (const fine = Date.now() + 30_000; Date.now() < fine;) {
    const { value, done } = await lettore.read();
    if (done) break;
    resto += dec.decode(value);
    const righe = resto.split('\n');
    resto = righe.pop() ?? '';
    for (const l of righe.filter((x) => x.trim())) {
      const m = JSON.parse(l);
      for (const o of m.data?.data ?? []) tabelle.add(o.object_type);
      if (m.checkpoint_complete) {
        await lettore.cancel();
        return tabelle;
      }
    }
  }
  await lettore.cancel();
  return tabelle;
}

async function accedi(page: Page, chi: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email(chi));
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test.describe.configure({ mode: 'serial' });
const codice = `ALL-${Date.now().toString().slice(-7)}`;
const descrizione = `Pasta prova allergeni ${codice}`;

test('economo: allergeni di un prodotto nuovo, da verificare → verificato', async ({ page }) => {
  const s = servizio();
  const [art] = await ok(s.from('articoli').insert({ codice, descrizione, um_acquisto: 'KG', um_uscita: 'KG' }).select('id'));
  await accedi(page, 'economoAlfa');
  await page.goto('/allergeni');
  await expect(page.getByRole('heading', { name: 'Allergeni dei prodotti' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Cerca in Allergeni dei prodotti' }).fill(codice);
  const riga = page.getByRole('row', { name: new RegExp(codice) });
  await expect(riga).toContainText('da verificare', { timeout: 30_000 });
  await riga.click();
  const finestra = page.getByRole('dialog');
  await finestra.getByText('Glutine', { exact: true }).click();
  await finestra.getByText('Latte', { exact: true }).click();
  await finestra.getByRole('button', { name: 'Salva e conferma' }).click();
  await expect.poll(async () => (await s.from('articoli').select('allergeni, allergeni_verificati_il').eq('id', art.id).single()).data, { timeout: 60_000 })
    .toMatchObject({ allergeni: 'glutine,latte' });
  expect((await ok(s.from('articoli').select('allergeni_verificati_il').eq('id', art.id).single())).allergeni_verificati_il).not.toBeNull();
});

test('chef: solo le sue pagine, nessun dato di costo, ingrediente con gli allergeni dei prodotti', async ({ page }) => {
  // dal server: lo chef non legge fatture, listini, documenti, giacenze
  const chef = createClient(env!.SUPABASE_URL, env!.SUPABASE_PUBLISHABLE_KEY ?? env!.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const sessione = await ok(chef.auth.signInWithPassword({ email: email('chefAlfa'), password: env!.PROVA_PASSWORD }));
  const chefToken = sessione.session!.access_token;
  for (const t of ['fatture', 'listini', 'prezzi_listino', 'documenti', 'giacenze', 'valorizzazioni', 'fornitori', 'importi_budget']) {
    expect((await ok(chef.from(t).select('id').limit(1))).length, t).toBe(0);
  }
  expect((await ok(chef.from('strutture').select('codice'))).map((r: { codice: string }) => r.codice)).toEqual(['ALFA']);

  await accedi(page, 'chefAlfa');
  // menu ridotto
  const pagine = await pagineDelMenu(page);
  expect(pagine).toContain('Ingredienti');
  for (const voce of ['Report budget', 'Fatture', 'Documenti di magazzino', 'Listini', 'Giacenze']) expect(pagine).not.toContain(voce);
  // anche scrivendo l'indirizzo si torna alla pagina principale
  await page.goto('/fatture');
  await expect(page).toHaveURL(/\/$/);
  // sul dispositivo: il servizio di sincronizzazione non manda allo chef nessuna tabella di costi
  const ricevute = await tabelleSincronizzate(chefToken);
  if (ricevute) {
    expect(ricevute.has('articoli')).toBe(true);
    for (const t of ['fatture', 'listini', 'prezzi_listino', 'fornitori', 'documenti', 'righe_documento', 'valorizzazioni', 'giacenze', 'presenze', 'importi_budget', 'stagioni']) {
      expect(ricevute.has(t), t).toBe(false);
    }
  }

  await page.goto('/ingredienti');
  await page.getByRole('button', { name: 'Nuovo ingrediente' }).click();
  const finestra = page.getByRole('dialog');
  const nome = `Pasta secca prova ${codice}`;
  await finestra.getByRole('textbox', { name: 'Nome' }).fill(nome);
  await finestra.getByRole('combobox', { name: 'Aggiungi un prodotto' }).fill(codice);
  await page.getByRole('option', { name: new RegExp(codice) }).click();
  await expect(finestra.getByText(descrizione)).toBeVisible();
  await finestra.getByRole('button', { name: 'Salva' }).click();
  const riga = page.getByRole('row', { name: new RegExp(nome) });
  await expect(riga).toContainText('Glutine', { timeout: 30_000 });
  await expect(riga).toContainText('Latte');
  const s = servizio();
  await expect.poll(async () => (await s.from('ingredienti').select('id, ingredienti_articoli(articolo_id)').eq('nome', nome)).data?.[0]?.ingredienti_articoli?.length, { timeout: 60_000 }).toBe(1);
});

test('economo: l’ingrediente dello chef è in «da rivedere»', async ({ page }) => {
  await accedi(page, 'economoAlfa');
  // dal 06/12/2026 l'elenco «da rivedere» è chiuso: si apre con «Mostra l'elenco»
  await page.getByTestId('apri-rivedere').click({ timeout: 30_000 });
  await expect(page.getByText(`Pasta secca prova ${codice}`).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Ingrediente nuovo dello chef').first()).toBeVisible();
});

// revisione dei menu (03/12/2026): il ricevimento legge ingredienti e allergeni senza poterli cambiare
test('ricevimento: ingredienti e allergeni in sola lettura', async ({ page }) => {
  await accedi(page, 'ricevimentoAlfa');
  const pagine = await pagineDelMenu(page);
  expect(pagine).toContain('Ingredienti');
  expect(pagine).toContain('Allergeni dei prodotti');
  await page.goto('/ingredienti');
  await expect(page.getByRole('row', { name: new RegExp(`Pasta secca prova ${codice}`) })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Nuovo ingrediente' })).toHaveCount(0);
});

test('controllore: l’ingrediente dello chef è nel suo «da rivedere»', async ({ page }) => {
  await accedi(page, 'controlloreAlfa');
  await expect(page.getByText('Da rivedere: ingredienti dello chef')).toBeVisible();
  await page.getByTestId('apri-rivedere').click({ timeout: 30_000 });
  await expect(page.getByText(`Pasta secca prova ${codice}`).first()).toBeVisible({ timeout: 30_000 });
});
