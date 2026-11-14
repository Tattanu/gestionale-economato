// Voci nuove dei menu a tendina create al volo (16/10/2026): «＋ Crea …» nel menu, finestra con
// blocco dei doppioni e «Forse cercavi…», solo per i ruoli ammessi. Non crea dati: si sceglie la
// voce esistente proposta o si annulla.
import { expect, test, type Page } from '@playwright/test';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;

async function entra(pagina: Page, chi: string) {
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email(chi));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
}

test('economo: reparto nuovo dallo spostamento, con «Forse cercavi…» e blocco del doppione', async ({ page }) => {
  await entra(page, 'economoAlfa');
  await page.goto('/magazzino/nuovo/spostamento');
  const reparto = page.getByRole('combobox', { name: 'Reparto che riceve' });
  await expect(reparto).toBeFocused();
  await page.keyboard.type('Cucina centrale');
  await expect(page.getByRole('option', { name: '＋ Crea «Cucina centrale»' })).toBeVisible();
  await page.keyboard.press('ArrowDown'); // «＋ Crea» non è mai evidenziata da sola
  await page.keyboard.press('Enter');

  const finestra = page.getByRole('dialog', { name: 'Nuovo reparto' });
  await expect(finestra).toBeVisible();
  await expect(finestra.getByRole('textbox', { name: 'Nome' })).toHaveValue('Cucina centrale');
  await expect(finestra.getByRole('combobox', { name: 'Tipo di reparto' })).toBeVisible();
  await expect(finestra.getByText('Forse cercavi…')).toBeVisible();

  // stesso nome con maiuscole diverse: bloccato
  await finestra.getByRole('textbox', { name: 'Nome' }).fill('  CUCINA ');
  await expect(finestra.getByText('Esiste già «Cucina»')).toBeVisible();
  await expect(finestra.getByRole('button', { name: '＋ Crea' })).toBeDisabled();

  // «Usa «Cucina»» sceglie la voce esistente e chiude la finestra
  await finestra.getByRole('button', { name: 'Usa «Cucina»' }).click();
  await expect(finestra).toBeHidden();
  await expect(reparto).toHaveValue('Cucina');
});

test('magazziniere: il reparto non si crea al volo', async ({ page }) => {
  await entra(page, 'magazziniereAlfa');
  await page.goto('/magazzino/nuovo/spostamento');
  const reparto = page.getByRole('combobox', { name: 'Reparto che riceve' });
  await reparto.click();
  await page.keyboard.type('Reparto inesistente');
  await expect(page.getByRole('option', { name: /Crea/ })).toHaveCount(0);
});
