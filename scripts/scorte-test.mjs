// Scorte di PROVA per i test nel browser.
// I test (tests/e2e) fanno uscire merce vera da ALFA: senza ricarichi la giacenza
// va sotto zero e le uscite restano «valore provvisorio» (regola D1).
// Prima di ogni giro di test (globalSetup di Playwright):
//  - in ALFA (dove lavorano i test) gli articoli usati dai test tornano almeno a SOGLIA (unità di uscita);
//  - in ALFA e BETA ogni altra giacenza negativa torna a zero.
// Solo se serve, un «carico manuale» per struttura con nota riconoscibile, al costo
// dell'ultimo carico: il server ricalcola FIFO e salda le uscite scoperte.
// Gli utenti di prova ripartono anche dalla disposizione standard delle colonne
// (i test cliccano sui titoli e l'ordinamento ora si ricorda sull'account).
// Nessuna cancellazione. Uso a mano: npm run scorte-test
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { UTENTI_PROVA, leggiEnvProva } from './env-prova.mjs';

const STRUTTURE = ['ALFA', 'BETA'];
const STRUTTURA_DEI_TEST = 'ALFA';
const SOGLIA = 100;
const NOTA = 'Carico automatico dei test nel browser (merce di prova)';
// articoli usati dai test: per codice o per descrizione
const CODICI_TEST = ['PAS001', 'PAS002'];
const DESCRIZIONI_TEST = ['%balsamico%'];

async function ok(p, cosa) {
  const { data, error } = await p;
  if (error) throw new Error(`${cosa}: ${error.message}`);
  return data;
}

export default async function preparaScorte() {
  const env = leggiEnvProva();
  if (env?.AMBIENTE !== 'prova' || !env.SUPABASE_SECRET_KEY) return; // senza .env.prova i test nel cloud sono saltati
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const oggi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  const admin = (await ok(db.from('utenti').select('id').eq('ruolo', 'amministratore').limit(1), 'amministratore'))[0]?.id ?? null;

  const utentiProva = await ok(db.from('utenti').select('id').in('email', UTENTI_PROVA.map((u) => u.email)), 'utenti di prova');
  if (utentiProva.length) {
    await ok(
      db.from('preferenze_utente').update({ valore: '{}' }).in('utente_id', utentiProva.map((u) => u.id)).neq('valore', '{}'),
      'colonne standard per gli utenti di prova',
    );
  }

  const perCodice = await ok(db.from('articoli').select('id').in('codice', CODICI_TEST), 'articoli dei test');
  const perDescrizione = [];
  for (const d of DESCRIZIONI_TEST) perDescrizione.push(...(await ok(db.from('articoli').select('id').ilike('descrizione', d), 'articoli dei test')));
  const usatiDaiTest = new Set([...perCodice, ...perDescrizione].map((a) => a.id));

  for (const s of await ok(db.from('strutture').select('id, codice').in('codice', STRUTTURE), 'strutture')) {
    const giacenze = await ok(db.from('giacenze').select('articolo_id, quantita, ultimo_costo').eq('struttura_id', s.id), 'giacenze');
    const perArticolo = new Map(giacenze.map((g) => [g.articolo_id, g]));
    const mancanti = new Map(); // articolo -> quantità da caricare
    for (const id of s.codice === STRUTTURA_DEI_TEST ? usatiDaiTest : []) {
      const q = Number(perArticolo.get(id)?.quantita ?? 0);
      if (q < SOGLIA) mancanti.set(id, SOGLIA - q);
    }
    for (const g of giacenze) {
      if (Number(g.quantita) < 0 && !mancanti.has(g.articolo_id)) mancanti.set(g.articolo_id, -Number(g.quantita));
    }
    if (mancanti.size === 0) continue;

    const articoli = await ok(db.from('articoli').select('id, codice, um_uscita').in('id', [...mancanti.keys()]), 'unità');
    const righe = articoli.map((a) => {
      const quantita = Math.round(mancanti.get(a.id) * 1000) / 1000;
      const costo = Number(perArticolo.get(a.id)?.ultimo_costo ?? 1);
      return {
        articolo_id: a.id,
        quantita,
        unita: a.um_uscita,
        importo: Math.round(quantita * costo * 100) / 100,
        creato_da: admin,
        modificato_da: admin,
      };
    });
    const [d] = await ok(
      db.from('documenti')
        .insert({ struttura_id: s.id, tipo: 'carico_manuale', data: oggi, note: NOTA, creato_da: admin, modificato_da: admin })
        .select('id'),
      `carico ${s.codice}`,
    );
    await ok(db.from('righe_documento').insert(righe.map((r) => ({ ...r, documento_id: d.id, struttura_id: s.id }))), `righe ${s.codice}`);
    console.log(`${s.codice}: caricati ${righe.length} articoli per i test (${articoli.map((a) => a.codice).join(', ')}).`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await preparaScorte();
