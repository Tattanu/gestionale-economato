// Fase 4d — forfait di pre-apertura (decisioni del 03/12/2026). La prova dà alla stagione di ALFA una pre-apertura
// di 10 giorni che comincia oggi con un forfait di 100,00 €, sposta 6 kg (30,00 €) di un articolo nuovo con
// destinazione «Pre-apertura» e controlla la scheda della pagina principale e la sezione del Report: speso, residuo,
// disponibile al giorno e avviso arancione (al ritmo di oggi si arriva oltre il forfait). Alla fine la stagione torna
// com'era.
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
// @ts-expect-error modulo JavaScript degli script
import { UTENTI_PROVA, leggiEnvProva } from '../../scripts/env-prova.mjs';

const env = leggiEnvProva() as Record<string, string> | null;
test.skip(!env?.PROVA_PASSWORD || !env?.SUPABASE_SECRET_KEY, 'Serve .env.prova (vedi README)');
const email = (chiave: string) => UTENTI_PROVA.find((u: { chiave: string }) => u.chiave === chiave).email as string;
const servizio = () => createClient(env!.SUPABASE_URL, env!.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
// come formato.ts: segno meno tipografico «−» (residuo negativo quando lo speso supera il forfait)
const euro = (n: number) => `${n.toFixed(2).replace('.', ',').replace('-', '−').replace(/\B(?=(\d{3})+(?!\d))/g, '.')} €`;

async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

test('forfait di pre-apertura: scheda della pagina principale e sezione del Report', async ({ page }) => {
  const s = servizio();
  const oggi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  const tra9 = new Date(`${oggi}T12:00:00Z`);
  tra9.setUTCDate(tra9.getUTCDate() + 9);
  const alfa = (await ok(s.from('strutture').select('id').eq('codice', 'ALFA').single())).id as string;
  const cucina = (await ok(s.from('reparti').select('id').eq('struttura_id', alfa).eq('nome', 'Cucina').single())).id as string;
  const stagione = await ok(s.from('stagioni').select('id, preapertura_inizio, preapertura_fine, forfait_importo')
    .eq('struttura_id', alfa).eq('anno', Number(oggi.slice(0, 4))).single());
  // speso già presente oggi sulla pre-apertura (prove manuali): si somma al nostro
  const prima = (await ok(s.from('valorizzazioni').select('importo').eq('struttura_id', alfa).eq('destinazione', 'pre_apertura').eq('data', oggi)))
    .reduce((t, v) => t + Number(v.importo), 0);

  try {
    await ok(s.from('stagioni').update({ preapertura_inizio: oggi, preapertura_fine: tra9.toISOString().slice(0, 10), forfait_importo: 100 }).eq('id', stagione.id).select('id'));
    const codice = `PRE-${Date.now().toString().slice(-7)}`;
    const [art] = await ok(s.from('articoli').insert({ codice, descrizione: `Prova forfait ${codice}`, um_acquisto: 'KG', um_uscita: 'KG' }).select('id'));
    const documento = async (tipo: string, riga: Record<string, unknown>, testata: Record<string, unknown> = {}) => {
      const [d] = await ok(s.from('documenti').insert({ struttura_id: alfa, tipo, data: oggi, ...testata }).select('id'));
      await ok(s.from('righe_documento').insert({ documento_id: d.id, struttura_id: alfa, articolo_id: art.id, unita: 'KG', ...riga }).select('id'));
      return d.id as string;
    };
    await documento('carico_manuale', { quantita: 10, importo: 50 }, { note: 'Prova automatica forfait' });
    const sp = await documento('spostamento', { quantita: 6, destinazione: 'pre_apertura' }, { reparto_id: cucina, ricevuto_da: 'Prova automatica forfait' });
    await expect.poll(async () => (await s.from('valorizzazioni').select('importo').eq('documento_id', sp)).data?.[0]?.importo, { timeout: 30_000 }).toBe(30);
    const speso = prima + 30;

    await page.goto('/');
    await page.getByLabel('Email').fill(email('economoAlfa'));
    await page.getByRole('textbox', { name: 'Password' }).fill(env!.PROVA_PASSWORD);
    await page.getByRole('button', { name: 'Accedi' }).click();
    await expect(page.getByTestId('stato-sync')).toHaveText('Sincronizzato', { timeout: 60_000 });

    // pagina principale: giorno 1 di 10, disponibile (100 − speso) / 9 al giorno
    const scheda = page.getByTestId('scheda-forfait');
    await expect(scheda).toContainText('giorno 1 di 10', { timeout: 30_000 });
    await expect(page.getByTestId('forfait-speso')).toHaveText(euro(speso));
    await expect(page.getByTestId('forfait-residuo')).toHaveText(euro(100 - speso));
    await expect(page.getByTestId('forfait-disponibile')).toHaveText(euro(Math.round(((100 - speso) / 9) * 100) / 100));
    await expect(page.getByTestId('forfait-proiezione')).toHaveText(euro(speso * 10));
    await expect(page.getByTestId('avviso-forfait')).toContainText('oltre il forfait');

    // Report: stessa scheda, con il collegamento ai documenti della pre-apertura
    await page.goto('/report');
    await expect(page.getByTestId('scheda-forfait')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('forfait-speso')).toHaveText(euro(speso));
    await expect(page.getByRole('link', { name: 'Vedi i documenti della pre-apertura' })).toBeVisible();
  } finally {
    await s.from('stagioni').update({
      preapertura_inizio: stagione.preapertura_inizio, preapertura_fine: stagione.preapertura_fine, forfait_importo: stagione.forfait_importo,
    }).eq('id', stagione.id);
  }
});
