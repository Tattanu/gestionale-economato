// Fase 4c — inventario di reparto e consumo reale (decisioni del 03/12/2026). Con un articolo nuovo (2 €/kg):
// inventario della cucina chiuso 10 secondi fa con 2 kg (più recente di quelli lasciati dalle prove precedenti), poi uno spostamento di 5 kg in cucina. Il magazziniere
// scrive il nuovo inventario della cucina: contati 3 kg → consumo reale 2 + 5 − 3 = 4 kg, 4 + 10 − 6 = 8 €; lo chiude
// da solo. Il report «Consumo dei reparti» (ultimi 30 giorni, nessun inventario prima) mostra 0 + 5 − 3 = 2 kg, 4 €.
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
// data di oggi in Italia (dopo mezzanotte la data UTC è ancora quella di ieri: lo spostamento finiva prima dell'inventario)
const oggiRoma = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

test('inventario di reparto: consumo reale dal precedente, chiude il magazziniere, report del periodo', async ({ page }) => {
  const s = servizio();
  if ((await s.from('documenti').insert({ struttura_id: '00000000-0000-0000-0000-000000000000', tipo: 'inventario_reparto', data: '2026-01-01' })).error?.message.includes('documenti_tipo_check')) {
    test.skip(true, 'Migrazione 20 non applicata');
  }
  const alfa = (await ok(s.from('strutture').select('id').eq('codice', 'ALFA').single())).id as string;
  const cucina = (await ok(s.from('reparti').select('id').eq('struttura_id', alfa).eq('nome', 'Cucina').single())).id as string;
  const codice = `INVR-${Date.now().toString().slice(-7)}`;
  const [art] = await ok(s.from('articoli').insert({ codice, descrizione: `Prova inventario reparto ${codice}`, um_acquisto: 'KG', um_uscita: 'KG' }).select('id'));
  const documento = async (tipo: string, righe: Record<string, unknown>[], testata: Record<string, unknown> = {}) => {
    const [d] = await ok(s.from('documenti').insert({ struttura_id: alfa, tipo, data: oggiRoma, ...testata }).select('id'));
    for (const r of righe) await ok(s.from('righe_documento').insert({ documento_id: d.id, struttura_id: alfa, articolo_id: art.id, unita: 'KG', ...r }).select('id'));
    return d.id as string;
  };
  await documento('carico_manuale', [{ quantita: 10, importo: 20 }], { note: 'Prova automatica inventario di reparto' });
  await documento('inventario_reparto', [{ quantita: 2 }], {
    reparto_id: cucina, stato: 'chiuso', ora_riferimento: new Date(Date.now() - 10_000).toISOString(), note: 'Prova automatica inventario di reparto',
  });
  const sp = await documento('spostamento', [{ quantita: 5 }], { reparto_id: cucina, ricevuto_da: 'Prova automatica' });
  await expect.poll(async () => (await s.from('valorizzazioni').select('importo').eq('documento_id', sp)).data?.[0]?.importo, { timeout: 30_000 }).toBe(10);

  await page.goto('/');
  await page.getByLabel('Email').fill(email('magazziniereAlfa'));
  await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

  await page.goto('/magazzino/nuovo/inventario_reparto');
  await expect(page.getByRole('heading', { name: 'Inventario di reparto' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Reparto' }).click();
  await page.getByRole('option', { name: 'Cucina', exact: true }).click();
  await page.getByRole('textbox', { name: 'Chi ha contato' }).fill('Capo cuoco di prova');
  await page.getByRole('button', { name: 'Apri inventario di reparto' }).click();
  await expect(page.getByTestId('stato-inventario')).toHaveText('Aperto');
  const campo = page.getByTestId(`conta-${codice}`);
  await expect(campo).toBeVisible({ timeout: 30_000 });
  // sul telefono le righe sono schede: il campo dove scrivere deve esserci anche prima di contare (03/12/2026)
  const schermo = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('tabella-schede')).toBeVisible();
  await expect(campo).toBeVisible();
  await page.setViewportSize(schermo);
  await expect(campo).toBeVisible();
  await campo.fill('3');
  await campo.press('Enter');
  // solo l'articolo contato entra nel consumo finché l'inventario è aperto
  await expect(page.getByTestId('consumo-totale')).toHaveText(/8,00/, { timeout: 30_000 });
  await expect(page.getByRole('row', { name: new RegExp(codice) })).toContainText('4');

  await page.getByRole('button', { name: 'Chiudi inventario' }).click();
  await page.getByRole('button', { name: 'Sì, chiudi' }).click();
  await expect(page.getByTestId('stato-inventario')).toHaveText('Chiuso');
  // sul server: chiuso, riga valorizzata all'ultimo costo, nessun effetto sulla giacenza del centrale (10 − 5 = 5)
  await expect.poll(async () => (await s.from('documenti').select('stato').eq('ricevuto_da', 'Capo cuoco di prova').eq('reparto_id', cucina)
    .order('creato_il', { ascending: false }).limit(1)).data?.[0]?.stato, { timeout: 60_000 }).toBe('chiuso');
  await expect.poll(async () => (await s.from('righe_documento').select('importo, documenti!inner(tipo)').eq('articolo_id', art.id)
    .eq('documenti.tipo', 'inventario_reparto').eq('quantita', 3)).data?.[0]?.importo, { timeout: 60_000 }).toBe(6);
  expect((await ok(s.from('giacenze').select('quantita').eq('id', `${alfa}:${art.id}`).single())).quantita).toBe(5);

  // report del periodo (ultimi 30 giorni): nessun inventario prima → 0 + 5 − 3 = 2 kg, 10 − 6 = 4 €
  await page.goto('/consumo-reparti');
  await expect(page.getByTestId('consumo-Cucina')).toBeVisible();
  const riga = page.getByRole('row', { name: new RegExp(codice) });
  await expect(riga).toContainText('4,00');
  await expect(riga).toContainText('10,00');
});
