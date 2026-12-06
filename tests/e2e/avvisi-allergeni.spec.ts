// Fase 5b-3 — avvisi di cambio degli allergeni e chiusura del ricettario (decisioni del 03/12/2026).
// 1. Un piatto di ALFA usa un ingrediente con una sola marca (glutine). Si aggiunge all'ingrediente una marca con la soia:
//    il server ricalcola e crea l'avviso «+ Soia». Lo chef lo vede nella pagina principale e lo segna come visto: per lui
//    sparisce, per l'economo resta («visto» personale).
// 2. Stagione di BETA 2025 finita: l'economo di BETA trova «Chiudere il ricettario?»; «Tienilo aperto» la rimanda di 30
//    giorni; dalla pagina Ricettario lo chiude e lo riapre.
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

test.describe.configure({ mode: 'serial' });
const sigla = `V${Date.now().toString().slice(-6)}`;
const piatto = `Piatto avviso prova ${sigla}`;
const anno = new Date().getFullYear();
let ricettaId = '';

test.beforeAll(async () => {
  const s = servizio();
  const [alfa] = await ok(s.from('strutture').select('id').eq('codice', 'ALFA'));
  const [beta] = await ok(s.from('strutture').select('id').eq('codice', 'BETA'));
  const verificato = new Date().toISOString();
  const [a] = await ok(s.from('articoli').insert({ codice: `AVV-A-${sigla}`, descrizione: `Pasta avviso A ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG', allergeni: 'glutine', allergeni_verificati_il: verificato }).select('id'));
  const [ing] = await ok(s.from('ingredienti').insert({ nome: `Pasta avviso prova ${sigla}` }).select('id'));
  await ok(s.from('ingredienti_articoli').insert({ ingrediente_id: ing.id, articolo_id: a.id }));
  let [rc] = await ok(s.from('ricettari').select('id').eq('struttura_id', alfa.id).eq('anno', anno));
  if (!rc) [rc] = await ok(s.from('ricettari').insert({ struttura_id: alfa.id, anno }).select('id'));
  const [r] = await ok(s.from('ricette').insert({ ricettario_id: rc.id, struttura_id: alfa.id, nome: piatto }).select('id'));
  ricettaId = r.id;
  await ok(s.from('righe_ricetta').insert({ ricetta_id: r.id, struttura_id: alfa.id, ingrediente_id: ing.id, ordine: 0 }));
  // il piatto «esiste da un'ora» (nei primi 10 minuti, mentre si scrive, non nascono avvisi)
  await ok(s.from('allergeni_piatti').update({ creato_il: new Date(Date.now() - 3_600_000).toISOString() }).eq('id', r.id));
  // arriva una marca con la soia
  const [b] = await ok(s.from('articoli').insert({ codice: `AVV-B-${sigla}`, descrizione: `Pasta avviso B ${sigla}`, um_acquisto: 'KG', um_uscita: 'KG', allergeni: 'glutine,soia', allergeni_verificati_il: verificato }).select('id'));
  await ok(s.from('ingredienti_articoli').insert({ ingrediente_id: ing.id, articolo_id: b.id }));

  // stagione di BETA 2025 già finita e ricettario 2025 aperto, mai rimandato
  const stagione = await ok(s.from('stagioni').select('id').eq('struttura_id', beta.id).eq('anno', 2025));
  if (!stagione.length) await ok(s.from('stagioni').insert({ struttura_id: beta.id, anno: 2025, apertura: '2025-05-01', chiusura: '2025-10-31' }));
  const rb = await ok(s.from('ricettari').select('id').eq('struttura_id', beta.id).eq('anno', 2025));
  if (rb.length) await ok(s.from('ricettari').update({ stato: 'aperto', rimanda_chiusura_al: null }).eq('id', rb[0].id));
  else await ok(s.from('ricettari').insert({ struttura_id: beta.id, anno: 2025 }));
});

test.afterAll(async () => {
  const s = servizio();
  await s.from('ricette').update({ attivo: false }).like('nome', `%${sigla}%`);
  await s.from('ingredienti').update({ attivo: false }).like('nome', `%${sigla}%`);
});

test('il server crea l\'avviso; lo chef lo vede e lo segna come visto (solo per sé)', async ({ page }) => {
  const s = servizio();
  await expect.poll(async () => (await s.from('avvisi_allergeni').select('aggiunti, motivo').eq('ricetta_id', ricettaId)).data?.[0], { timeout: 30_000 })
    .toMatchObject({ aggiunti: 'soia' });
  await accedi(page, 'chefAlfa');
  // dal 06/12/2026 «Oggi» ha una riga generica che porta al Libro allergeni, dove stanno gli avvisi
  await page.getByTestId('avviso-allergeni-piatti').getByRole('link', { name: 'Controlla' }).click({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/libro-allergeni$/);
  const avviso = page.getByTestId('avviso-allergeni').filter({ hasText: piatto });
  await expect(avviso).toBeVisible({ timeout: 30_000 });
  await expect(avviso).toContainText('+ Soia');
  await expect(avviso).toContainText(`prodotti cambiati: Pasta avviso prova ${sigla}`);
  await avviso.getByRole('button', { name: 'Visto' }).click();
  await expect(avviso).toHaveCount(0);
  // il «visto» deve essere salvato prima di ricaricare la pagina
  await page.waitForTimeout(500);
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  await expect(page.getByTestId('avviso-allergeni').filter({ hasText: piatto })).toHaveCount(0);
});

test('l\'economo vede lo stesso avviso (il «visto» dello chef non vale per lui)', async ({ page }) => {
  await accedi(page, 'economoAlfa');
  const riga = page.getByTestId('avviso-allergeni-piatti');
  await expect(riga).toBeVisible({ timeout: 30_000 });
  await expect(riga.getByTestId('pallino')).toHaveAttribute('data-livello', 'rosso');
  await riga.getByRole('link', { name: 'Controlla' }).click();
  await expect(page.getByTestId('avviso-allergeni').filter({ hasText: piatto })).toBeVisible({ timeout: 30_000 });
});

test('fine stagione: l\'economo può tenere aperto il ricettario, poi chiuderlo e riaprirlo', async ({ page }) => {
  await accedi(page, 'economoBeta');
  const domanda = page.getByTestId('domanda-chiusura').filter({ hasText: '2025' });
  await expect(domanda).toBeVisible({ timeout: 30_000 });
  await domanda.getByRole('button', { name: 'Tienilo aperto' }).click();
  await expect(domanda).toHaveCount(0);
  const s = servizio();
  const [beta] = await ok(s.from('strutture').select('id').eq('codice', 'BETA'));
  await expect.poll(async () => (await s.from('ricettari').select('rimanda_chiusura_al').eq('struttura_id', beta.id).eq('anno', 2025)).data?.[0]?.rimanda_chiusura_al, { timeout: 60_000 })
    .not.toBeNull();

  await page.goto('/ricette?anno=2025');
  await page.getByRole('button', { name: 'Chiudi il ricettario' }).click();
  await expect(page.getByText('chiuso: sola lettura', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '＋ Nuova ricetta' })).toHaveCount(0);
  await expect.poll(async () => (await s.from('ricettari').select('stato, chiuso_il').eq('struttura_id', beta.id).eq('anno', 2025)).data?.[0]?.stato, { timeout: 60_000 }).toBe('chiuso');
  await page.getByRole('button', { name: 'Riapri il ricettario' }).click();
  await expect(page.getByRole('link', { name: '＋ Nuova ricetta' })).toBeVisible();
  await expect.poll(async () => (await s.from('ricettari').select('stato').eq('struttura_id', beta.id).eq('anno', 2025)).data?.[0]?.stato, { timeout: 60_000 }).toBe('aperto');
});
