// Aiuti comuni per muoversi nel menu in aree (scelta dell'utente del 06/12/2026): il menu ha una voce per area; le
// pagine si aprono dalla pagina d'area («Da consultare»).
import { expect, type Page } from '@playwright/test';

/** In quale area sta ogni pagina (stesso ordine di src/lib/aree.ts). */
const AREA_DI: Record<string, string> = {
  Fatture: 'Merce in entrata',
  Listini: 'Merce in entrata',
  'Documenti di magazzino': 'Magazzino e reparti',
  Giacenze: 'Magazzino e reparti',
  'Storia articolo': 'Magazzino e reparti',
  'Report budget': 'Costi e budget',
  'Consumo dei reparti': 'Costi e budget',
  Presenze: 'Costi e budget',
  'Budget e stagione': 'Costi e budget',
  Ricettario: 'Cucina e allergeni',
  'Libro allergeni': 'Cucina e allergeni',
  Ingredienti: 'Cucina e allergeni',
  'Allergeni dei prodotti': 'Cucina e allergeni',
  Articoli: 'Impostazioni',
  Categorie: 'Impostazioni',
  Reparti: 'Impostazioni',
  Strutture: 'Impostazioni',
  Utenti: 'Impostazioni',
  'Modelli dei cartellini': 'Impostazioni',
  'Registro modifiche': 'Impostazioni',
  'Operazioni respinte': 'Impostazioni',
};

export const vociMenu = (pagina: Page) => pagina.getByTestId('menu-voci');
const navbar = (pagina: Page) => pagina.locator('.mantine-AppShell-navbar');

async function menuAperto(pagina: Page) {
  return ((await navbar(pagina).boundingBox())?.x ?? -1) >= 0;
}

/** Sugli schermi stretti il menu sta chiuso a lato: si apre con «Menu» (e si chiude da solo scegliendo una voce). */
export async function apriMenu(pagina: Page) {
  if (!(await menuAperto(pagina))) {
    await pagina.getByRole('button', { name: 'Menu' }).click();
    await expect.poll(() => menuAperto(pagina)).toBe(true);
  }
}

export async function chiudiMenu(pagina: Page) {
  const tasto = pagina.getByRole('button', { name: 'Menu' });
  if ((await tasto.isVisible()) && (await menuAperto(pagina))) {
    await tasto.click();
    await expect.poll(() => menuAperto(pagina)).toBe(false);
  }
}

/** Apre la pagina d'area dal menu. */
export async function apriArea(pagina: Page, area: string) {
  await apriMenu(pagina);
  await vociMenu(pagina).getByRole('link', { name: new RegExp(area) }).click();
  await expect(pagina).toHaveURL(/\/area\//);
}

/** La scheda di una pagina nella pagina d'area aperta. */
export const schedaPagina = (pagina: Page, nome: string) =>
  pagina.getByTestId('pagine-area').getByRole('link').filter({ has: pagina.getByText(nome, { exact: true }) });

/** Apre una pagina come farebbe l'utente: menu → area → pagina. */
export async function apriPagina(pagina: Page, nome: string) {
  const area = AREA_DI[nome];
  if (!area) throw new Error(`Pagina senza area: ${nome}`);
  await apriArea(pagina, area);
  await schedaPagina(pagina, nome).click();
  await expect(pagina).not.toHaveURL(/\/area\//);
}

/** Nomi di tutte le pagine che il ruolo trova nel menu (aree → «Da consultare»). */
export async function pagineDelMenu(pagina: Page): Promise<string[]> {
  await apriMenu(pagina);
  const indirizzi = await vociMenu(pagina).locator('a[href^="/area/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')!));
  const nomi: string[] = [];
  for (const indirizzo of indirizzi) {
    await apriMenu(pagina);
    const voce = vociMenu(pagina).locator(`a[href="${indirizzo}"]`);
    const titolo = (await voce.locator('.mantine-NavLink-label').innerText()).trim();
    await voce.click();
    await expect(pagina).toHaveURL(new RegExp(`${indirizzo}$`));
    // aspetta che la pagina mostri l'area nuova (passando da un'area all'altra il contenuto cambia dopo l'indirizzo)
    await expect(pagina.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(titolo);
    const schede = pagina.getByTestId('pagine-area').getByRole('link');
    for (let i = 0; i < (await schede.count()); i++) nomi.push((await schede.nth(i).locator('p').first().innerText()).trim());
  }
  return nomi;
}
