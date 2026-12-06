// Pagina principale guidata (16/10/2026): dopo l'accesso si apre sempre lei; maxi tasti diversi per ruolo;
// il magazziniere ha quello che serve per lavorare da solo; l'economo ha anche «Da rivedere» e la gestione.
import { expect, test, type Page } from '@playwright/test';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';
import { apriMenu, pagineDelMenu, vociMenu } from './menu';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

async function entraDa(pagina: Page, chi: string, indirizzo: string) {
  await pagina.goto(indirizzo);
  await pagina.getByLabel('Email').fill(email(chi));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test('magazziniere: si apre la pagina principale con i tasti per lavorare da solo', async ({ page }) => {
  await entraDa(page, 'magazziniereAlfa', '/magazzino'); // anche partendo da un'altra pagina
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: /Magazziniere Alfa/ })).toBeVisible();
  for (const t of ['＋ Nuovo spostamento', '＋ Scarico materiale di consumo', '＋ Giacenza iniziale', 'Presenze del giorno', 'Giacenze']) {
    await expect(page.getByRole('link', { name: new RegExp(t.replace('＋', '\\＋')) }).first()).toBeVisible();
  }
  await expect(page.getByRole('link', { name: /Carico manuale/ })).toHaveCount(0);
  await expect(page.getByText('Da rivedere: fatto da magazzinieri e chef')).toHaveCount(0);
  // i percorsi dipendono dal giorno e dai dati (06/12/2026): quello delle fatture c'è sempre
  await expect(page.getByRole('heading', { name: 'Percorso: caricare le fatture' })).toBeVisible();

  // il maxi tasto porta al documento nuovo
  await page.getByRole('link', { name: /Nuovo spostamento/ }).first().click();
  await expect(page).toHaveURL(/\/magazzino\/nuovo\/spostamento$/);
  // «Oggi» nel menu riporta qui
  await apriMenu(page);
  await vociMenu(page).getByRole('link', { name: '☀️ Oggi' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('economo: «Da rivedere», costo pasto e gestione della struttura', async ({ page }) => {
  await entraDa(page, 'economoAlfa', '/');
  await expect(page.getByText('Da rivedere: fatto da magazzinieri e chef')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Costo pasto/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Carico manuale/ }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gestione della struttura' })).toBeVisible();
});

test('controllore: solo consultazione, niente tasti per creare', async ({ page }) => {
  await entraDa(page, 'controlloreAlfa', '/');
  await expect(page.getByRole('link', { name: /Report budget/ }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /＋/ })).toHaveCount(0);
  // revisione dei menu (03/12/2026): solo report, giacenze, ingredienti e allergeni; rivede gli ingredienti dello chef
  await expect(page.getByText('Da rivedere: ingredienti dello chef')).toBeVisible();
  const pagine = await pagineDelMenu(page);
  for (const voce of ['Report budget', 'Consumo dei reparti', 'Giacenze', 'Ingredienti', 'Allergeni dei prodotti']) expect(pagine).toContain(voce);
  for (const voce of ['Documenti di magazzino', 'Fatture', 'Listini', 'Budget e stagione', 'Categorie', 'Reparti', 'Strutture']) expect(pagine).not.toContain(voce);
});

test('magazziniere: nel menu solo il lavoro quotidiano', async ({ page }) => {
  await entraDa(page, 'magazziniereAlfa', '/');
  const pagine = await pagineDelMenu(page);
  for (const voce of ['Documenti di magazzino', 'Fatture', 'Giacenze', 'Presenze', 'Articoli']) expect(pagine).toContain(voce);
  for (const voce of ['Report budget', 'Listini', 'Budget e stagione', 'Categorie', 'Reparti', 'Strutture', 'Ingredienti']) expect(pagine).not.toContain(voce);
});

test('elemento indicato dal collegamento evidenziato; «Indietro» fisso nella barra in alto', async ({ page }) => {
  await entraDa(page, 'economoAlfa', '/');
  const giorno = new Date().toISOString().slice(0, 8) + '01';
  await page.goto(`/presenze?mese=${giorno.slice(0, 7)}&evidenzia=${giorno}`);
  const riga = page.getByTestId('riga-lampo');
  await expect(riga).toBeVisible({ timeout: 30_000 });
  await expect(riga).toContainText(giorno.slice(8, 10) + '/' + giorno.slice(5, 7));
  await expect(riga).toHaveCount(0, { timeout: 10_000 }); // dopo qualche secondo torna normale
  // «Indietro» sta nella barra in alto (non scorre con la pagina)
  await expect(page.getByRole('banner').getByRole('button', { name: 'Indietro' })).toBeVisible();
  await page.mouse.wheel(0, 2000);
  await expect(page.getByRole('banner').getByRole('button', { name: 'Indietro' })).toBeInViewport();
  // le voci «da rivedere» si toccano per intero e portano al dato
  await page.getByRole('banner').getByRole('button', { name: 'Indietro' }).click();
  await expect(page).toHaveURL(/\/$/);
  // dal 06/12/2026 l'elenco è chiuso: si apre con «Mostra l'elenco»
  if (await page.getByTestId('apri-rivedere').isVisible()) await page.getByTestId('apri-rivedere').click();
  const voci = page.getByTestId('voce-rivedere');
  if ((await voci.count()) > 0) await expect(voci.first()).toHaveAttribute('href', /evidenzia=|\/magazzino\/|\/fatture\//);
});

test('economo: una voce di «da rivedere» si segna come vista da sola', async ({ page }) => {
  await entraDa(page, 'economoAlfa', '/');
  const apri = page.getByTestId('apri-rivedere');
  await apri.waitFor({ timeout: 15_000 }).catch(() => undefined);
  if (await apri.isVisible()) await apri.click();
  const voci = page.getByRole('button', { name: /^Segna come visto:/ });
  await expect(voci.nth(1)).toBeVisible({ timeout: 15_000 }).catch(() => undefined); // voci lette
  test.skip((await voci.count()) < 2, 'Servono almeno due voci da rivedere');
  // la voce segnata sparisce (l'elenco ne mostra al massimo 30: il conteggio può restare uguale)
  const voce = page.getByTestId('voce-rivedere').first();
  const testo = await voce.innerText();
  await voce.locator('..').getByRole('button', { name: /^Segna come visto:/ }).click();
  await expect(page.getByTestId('voce-rivedere').filter({ hasText: testo })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Segna tutto come visto/ })).toBeVisible(); // le altre restano
});
