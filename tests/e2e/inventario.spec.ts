// Fase 4b — inventario del magazzino centrale (decisioni del 03/12/2026):
// 1. il magazziniere apre un inventario parziale (un articolo), vede la giacenza teorica, conta 1 in meno: la
//    differenza compare in rosso; non può chiuderlo;
// 2. l'economo lo chiude: il server porta la giacenza alla contata e valorizza l'ammanco sulle perdite.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function entra(browser: Browser, chi: string): Promise<Page> {
  const pagina = await (await browser.newContext()).newPage();
  await pagina.goto('/');
  await pagina.getByLabel('Email').fill(email(chi));
  await pagina.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
  await pagina.getByRole('button', { name: 'Accedi' }).click();
  await expect(pagina.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });
  return pagina;
}

test('inventario parziale: conta il magazziniere, chiude l\'economo, ammanco sulle perdite', async ({ browser }) => {
  const s = servizio();
  if ((await s.from('documenti').select('stato').limit(1)).error) test.skip(true, 'Migrazione 18 non applicata');
  const { data: alfa } = await s.from('strutture').select('id').eq('codice', 'ALFA').single();
  // un articolo con almeno 2 unità in giacenza (giacenze non ha il collegamento agli articoli: due letture)
  const { data: giacenze } = await s.from('giacenze').select('articolo_id, quantita').eq('struttura_id', alfa!.id).gte('quantita', 2);
  const { data: buoni } = await s.from('articoli').select('id, codice').eq('attivo', true).eq('materiale_consumo', false)
    .in('id', (giacenze ?? []).map((g) => g.articolo_id)).order('codice').limit(1);
  test.skip(!buoni?.length, 'Serve un articolo con giacenza in ALFA');
  const codice = buoni![0].codice as string;
  const giac = giacenze!.find((g) => g.articolo_id === buoni![0].id)!;
  const teorica = Number(giac.quantita);
  const nota = `Prova automatica inventario ${Date.now()}`;

  // 1. il magazziniere apre e conta
  const m = await entra(browser, 'magazziniereAlfa');
  await m.goto('/magazzino/nuovo/inventario');
  await expect(m.getByRole('heading', { name: 'Inventario del magazzino' })).toBeVisible();
  await m.getByText('Alcuni articoli').click();
  await m.getByRole('combobox', { name: 'Articoli' }).fill(codice);
  await m.getByRole('option', { name: new RegExp(`^${codice} ·`) }).click();
  await m.getByRole('textbox', { name: 'Note' }).fill(nota);
  await m.getByRole('button', { name: 'Apri inventario' }).click();
  await expect(m.getByTestId('stato-inventario')).toHaveText('Aperto');
  await expect(m.getByTestId(`teorica-${codice}`)).toContainText(String(teorica).replace('.', ','));
  await m.getByTestId(`conta-${codice}`).fill(String(teorica - 1).replace('.', ','));
  await m.getByTestId(`conta-${codice}`).press('Enter');
  await expect(m.getByTestId(`differenza-${codice}`)).toContainText('−1');
  await expect(m.getByTestId('riepilogo-inventario')).toContainText('1 di 1');
  await expect(m.getByRole('button', { name: 'Chiudi inventario' })).toHaveCount(0);
  await expect.poll(async () => (await s.from('documenti').select('id').eq('note', nota)).data?.length, { timeout: 60_000 }).toBe(1);
  const { data: inv } = await s.from('documenti').select('id, stato').eq('note', nota).single();
  expect(inv!.stato).toBe('aperto');
  await expect.poll(async () => (await s.from('righe_documento').select('id').eq('documento_id', inv!.id)).data?.length, { timeout: 60_000 }).toBe(1);

  // 2. l'economo chiude
  const e = await entra(browser, 'economoAlfa');
  await e.goto(`/magazzino/${inv!.id}`);
  await e.getByRole('button', { name: 'Chiudi inventario' }).click();
  await expect(e.getByRole('dialog')).toContainText('Contati 1 articoli su 1');
  await e.getByRole('button', { name: 'Sì, chiudi' }).click();
  await expect(e.getByTestId('stato-inventario')).toHaveText('Chiuso');
  const { data: riga } = await s.from('righe_documento').select('id').eq('documento_id', inv!.id).single();
  await expect.poll(async () => (await s.from('valorizzazioni').select('effetto, destinazione, quantita_uscita').eq('id', riga!.id)).data, { timeout: 60_000 })
    .toEqual([{ effetto: 'rettifica', destinazione: 'perdite', quantita_uscita: 1 }]);
  await expect.poll(async () => Number((await s.from('giacenze').select('quantita').eq('id', `${alfa!.id}:${giac.articolo_id}`).single()).data!.quantita), { timeout: 60_000 })
    .toBe(teorica - 1);
  // la pagina mostra il valore calcolato dal server (non più la stima)
  await expect(e.getByTestId(`differenza-${codice}`)).not.toContainText('stima', { timeout: 60_000 });
});
