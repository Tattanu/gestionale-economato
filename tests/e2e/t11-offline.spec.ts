// T11 — Offline.
// Senza rete si crea un dato; al ritorno della rete arriva nel cloud una sola
// volta, senza duplicati, ed è visibile su un altro dispositivo della stessa
// struttura. Due "dispositivi" = due contesti del browser separati.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.SUPABASE_SECRET_KEY || !env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');

const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () =>
  createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function dispositivo(browser: Browser, utente: string, password: string): Promise<Page> {
  const contesto = await browser.newContext();
  const pagina = await contesto.newPage();
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(utente);
  await pagina.getByRole('textbox', { name: 'Password' }).fill(password);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  return pagina;
}

// Sul tablet in verticale il menu è chiuso dietro il pulsante «Menu».
async function apriSezione(pagina: Page, nome: string) {
  const menu = pagina.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await pagina.getByTestId('menu-voci').getByRole('link', { name: nome, exact: true }).click();
}

test('articolo creato senza rete arriva nel cloud una volta e compare sull\'altro dispositivo', async ({ browser }) => {
  const codice = `T11${Date.now().toString().slice(-8)}`;
  const a = await dispositivo(browser, env!.AMMINISTRATORE_EMAIL, env!.AMMINISTRATORE_PASSWORD);
  const b = await dispositivo(browser, email('magazziniereAlfa'), env!.PROVA_PASSWORD);

  await apriSezione(a, 'Articoli');
  await apriSezione(b, 'Articoli');

  // Dispositivo A senza rete
  await a.context().setOffline(true);
  await a.getByRole('button', { name: 'Nuovo articolo' }).click();
  await a.getByLabel('Codice interno').fill(codice);
  await a.getByLabel('Descrizione').fill('Articolo di prova T11');
  await a.getByRole('button', { name: 'Salva' }).click();
  await expect(a.getByTestId('stato-sync')).toContainText('Senza rete');
  await expect(a.getByTestId('stato-sync')).toContainText('1 operazione in attesa di invio');

  // L'articolo è già utilizzabile su A, ma non è ancora nel cloud
  await a.getByRole('textbox', { name: 'Cerca in Articoli' }).fill(codice);
  await expect(a.getByRole('cell', { name: codice })).toBeVisible();
  let { count } = await servizio().from('articoli').select('*', { count: 'exact', head: true }).eq('codice', codice);
  expect(count).toBe(0);

  // Torna la rete: la coda si svuota da sola
  await a.context().setOffline(false);
  await expect(a.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  // Nel cloud una sola volta
  ({ count } = await servizio().from('articoli').select('*', { count: 'exact', head: true }).eq('codice', codice));
  expect(count).toBe(1);

  // Compare sull'altro dispositivo
  await b.getByRole('textbox', { name: 'Cerca in Articoli' }).fill(codice);
  await expect(b.getByRole('cell', { name: codice })).toBeVisible({ timeout: 60_000 });
});

test('reparto creato senza rete dall\'economo A: lo vede il magazziniere A, non l\'economo B', async ({ browser }) => {
  const nome = `Reparto T11 ${Date.now().toString().slice(-6)}`;
  const a = await dispositivo(browser, email('economoAlfa'), env!.PROVA_PASSWORD);
  const b = await dispositivo(browser, email('magazziniereAlfa'), env!.PROVA_PASSWORD);
  const c = await dispositivo(browser, email('economoBeta'), env!.PROVA_PASSWORD);

  await apriSezione(a, 'Reparti');
  await a.context().setOffline(true);
  await a.getByRole('button', { name: 'Nuovo reparto' }).click();
  await a.getByLabel('Nome').fill(nome);
  await a.getByRole('button', { name: 'Salva' }).click();
  await expect(a.getByTestId('stato-sync')).toContainText('1 operazione in attesa di invio');
  await a.context().setOffline(false);
  await expect(a.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  const { count } = await servizio().from('reparti').select('*', { count: 'exact', head: true }).eq('nome', nome);
  expect(count).toBe(1);

  // dal 03/12/2026 «Reparti» non è nel menu del magazziniere: la pagina resta raggiungibile dall'indirizzo
  await b.goto('/reparti');
  await expect(b.getByRole('cell', { name: nome })).toBeVisible({ timeout: 60_000 });

  await apriSezione(c, 'Reparti');
  await expect(c.getByRole('heading', { name: /Reparti/ })).toBeVisible();
  await expect(c.getByRole('cell', { name: nome })).toHaveCount(0);
});

test('spostamento creato senza rete: arriva una volta, il server assegna il numero, lo vede il magazziniere', async ({ browser }) => {
  const riceve = `Prova T11 ${Date.now().toString().slice(-6)}`;
  const s = servizio();
  const { data: alfa } = await s.from('strutture').select('id').eq('codice', 'ALFA').single();
  const { data: articolo } = await s
    .from('articoli').select('id, codice').eq('attivo', true).eq('materiale_consumo', false).like('codice', 'PAS%').limit(1).single();

  const a = await dispositivo(browser, email('economoAlfa'), env!.PROVA_PASSWORD);
  const b = await dispositivo(browser, email('magazziniereAlfa'), env!.PROVA_PASSWORD);

  await apriSezione(a, 'Magazzino');
  await a.context().setOffline(true);
  await a.getByRole('button', { name: 'Nuovo spostamento' }).click();
  await a.getByRole('combobox', { name: 'Reparto che riceve' }).click();
  await a.getByRole('option', { name: 'Cucina', exact: true }).click();
  await a.getByRole('combobox', { name: 'Chi riceve' }).fill(riceve);
  await a.getByTestId('cerca-articolo-documento').fill(articolo!.codice);
  await a.getByRole('button', { name: new RegExp(articolo!.codice) }).click();
  await a.getByRole('textbox', { name: 'Quantità' }).fill('1,5');
  await a.getByRole('combobox', { name: 'Destinazione (facoltativa)' }).click();
  await a.getByRole('option', { name: 'Pranzo', exact: true }).click();
  await a.getByRole('button', { name: 'Salva documento' }).click();

  // Senza rete: in elenco con numero provvisorio, non ancora nel cloud
  await expect(a.getByTestId('stato-sync')).toContainText('in attesa di invio');
  const riga = a.getByRole('row').filter({ hasText: riceve });
  await expect(riga).toContainText('provvisorio');
  let { count } = await s.from('documenti').select('*', { count: 'exact', head: true }).eq('ricevuto_da', riceve);
  expect(count).toBe(0);

  // Torna la rete
  await a.context().setOffline(false);
  await expect(a.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  // Nel cloud una volta, con numero dal server e una riga valorizzata
  const { data: docs } = await s.from('documenti').select('id, numero, anno').eq('ricevuto_da', riceve).eq('struttura_id', alfa!.id);
  expect(docs).toHaveLength(1);
  expect(docs![0].numero).not.toBeNull();
  ({ count } = await s.from('righe_documento').select('*', { count: 'exact', head: true }).eq('documento_id', docs![0].id));
  expect(count).toBe(1);

  // Il numero definitivo torna sul dispositivo A e compare sul magazziniere
  const numero = `${docs![0].anno}/${String(docs![0].numero).padStart(4, '0')}`;
  await expect(riga).toContainText(numero, { timeout: 60_000 });
  await apriSezione(b, 'Magazzino');
  await expect(b.getByRole('row').filter({ hasText: riceve })).toContainText(numero, { timeout: 60_000 });
});

test('codice doppio creato senza rete: operazione respinta, spiegata e raggiungibile dalla scritta in alto', async ({ browser }) => {
  const codice = `DUP${Date.now().toString().slice(-7)}`;
  const a = await dispositivo(browser, env!.AMMINISTRATORE_EMAIL, env!.AMMINISTRATORE_PASSWORD);
  const b = await dispositivo(browser, env!.AMMINISTRATORE_EMAIL, env!.AMMINISTRATORE_PASSWORD);
  const nuovo = async (p: Page, descrizione: string) => {
    await apriSezione(p, 'Articoli');
    await p.getByRole('button', { name: 'Nuovo articolo' }).click();
    await p.getByLabel('Codice interno').fill(codice);
    await p.getByLabel('Descrizione').fill(descrizione);
    await p.getByRole('button', { name: 'Salva' }).click();
  };
  await a.context().setOffline(true);
  await nuovo(a, 'Doppione dal dispositivo senza rete');
  await nuovo(b, 'Originale');
  await expect(b.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  await a.context().setOffline(false);
  const badge = a.getByRole('link', { name: /1 operazione respinta/ });
  await expect(badge).toBeVisible({ timeout: 60_000 });
  await badge.click();
  await expect(a.getByRole('heading', { name: 'Operazioni respinte' })).toBeVisible();
  const riga = a.locator('tbody tr').filter({ hasText: codice });
  await expect(riga).toContainText('Articolo (creazione)');
  await expect(riga).toContainText('Esiste già');
  await riga.getByRole('button', { name: 'Segna come visto' }).click();
  await expect(badge).toHaveCount(0);
});
