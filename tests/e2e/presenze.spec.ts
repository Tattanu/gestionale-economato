// Presenze inserite a mano (16/10/2026): la finestra si apre sia da «Inserisci un giorno» sia toccando un
// giorno della tabella (prima la pagina restava bianca: separatore delle migliaia uguale a quello dei decimali).
// Si apre e si chiude senza salvare: nessun dato cambia.
import { expect, test } from '@playwright/test';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

test('magazziniere: la finestra delle presenze si apre da «Inserisci un giorno» e da un giorno della tabella', async ({ page }) => {
  const errori: string[] = [];
  page.on('pageerror', (e) => errori.push(e.message));
  await page.goto('/');
  await page.getByLabel('Email').fill(email('magazziniereAlfa'));
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  await page.goto('/presenze');

  await page.getByRole('button', { name: /Inserisci un giorno/ }).click();
  const finestra = page.getByRole('dialog', { name: 'Inserisci presenze' });
  await expect(finestra.getByRole('textbox', { name: 'Colazione' })).toBeVisible();
  await finestra.getByRole('textbox', { name: 'Colazione' }).fill('1234');
  await expect(finestra.getByRole('textbox', { name: 'Colazione' })).toHaveValue('1.234');
  await expect(finestra.getByRole('button', { name: 'Salva' })).toBeVisible();
  await finestra.getByRole('button', { name: 'Annulla' }).click();
  await expect(finestra).toBeHidden();

  // un giorno qualsiasi della tabella
  await page.locator('tbody tr').first().click();
  await expect(page.getByRole('dialog', { name: /presenze/ })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla' }).click();
  expect(errori).toEqual([]);
});

test('giorni senza presenze: dall\'avviso della pagina principale all\'elenco evidenziato e alla finestra del giorno', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill(email('magazziniereAlfa'));
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  const avviso = page.getByTestId('avviso-presenze');
  // la pagina principale calcola gli avvisi mentre arrivano i dati: si aspetta l'avviso, se c'è
  const presente = await avviso.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false);
  test.skip(!presente, 'Nessun giorno senza presenze nei dati di prova');
  await avviso.getByRole('link', { name: 'Inserisci le presenze' }).click();
  await expect(page).toHaveURL(/\/presenze\?mese=\d{4}-\d{2}$/);
  const elenco = page.getByTestId('presenze-mancanti');
  await expect(elenco).toBeVisible();
  // il mese aperto è quello del primo giorno mancante: la sua riga è evidenziata
  await expect(page.locator('tbody tr[data-evidenziata="true"]').first()).toBeVisible();
  await expect(page.locator('tbody tr[data-evidenziata="true"]').first()).toContainText('da inserire');
  // un tocco sul giorno apre la finestra già su quella data
  const primo = elenco.getByRole('button').first();
  const testo = (await primo.innerText()).trim(); // es. «mer 15/10/2026»
  await primo.click();
  const finestra = page.getByRole('dialog', { name: 'Inserisci presenze' });
  const [g, m, a] = testo.split(' ')[1].split('/');
  await expect(finestra.getByLabel('Giorno')).toHaveValue(`${a}-${m}-${g}`);
  await finestra.getByRole('button', { name: 'Annulla' }).click();
});
