// Dati di PROVA per la Fase 2: 30 giorni inventati per ALFA e BETA.
// Stagione, importi di budget, presenze, giacenza iniziale, carichi manuali,
// spostamenti ai reparti (con e senza destinazione, mensa, vendita diretta)
// e scarichi di materiale di consumo. Gli importi sono inventati e vicini
// al budget (tra −12% e +12%), così il report ha sia giorni sopra sia sotto.
// Si salta una struttura che ha già documenti. Uso: npm run prova-movimenti
import { createClient } from '@supabase/supabase-js';
import { leggiEnvProva, richiedi } from './env-prova.mjs';

const env = leggiEnvProva();
if (env?.AMBIENTE !== 'prova') {
  console.error('Solo sull\'ambiente di prova (AMBIENTE=prova in .env.prova).');
  process.exit(1);
}
const db = createClient(richiedi(env, 'SUPABASE_URL'), richiedi(env, 'SUPABASE_SECRET_KEY'), {
  auth: { persistSession: false },
});
async function ok(p, cosa) {
  const { data, error } = await p;
  if (error) throw new Error(`${cosa}: ${error.message}`);
  return data;
}

// generatore pseudo-casuale riproducibile
let seme = 20261013;
const caso = () => ((seme = (seme * 1103515245 + 12345) % 2147483648) / 2147483648);
const tra = (a, b) => a + (b - a) * caso();
const scegli = (arr) => arr[Math.floor(caso() * arr.length)];

const oggi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
const piu = (d, n) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const APERTURA = piu(oggi, -29);
const GIORNI = Array.from({ length: 30 }, (_, i) => piu(APERTURA, i));

const IMPORTI = {
  ALFA: { colazione: 2.6, pranzo: 4.3, cena: 5.2, ai_bar: 3.1, frigobar: 0.15, animazione: 0.06, materiale_consumo: 0.12 },
  BETA: { colazione: 2.4, pranzo: 4.0, cena: 4.9, ai_bar: 2.8, frigobar: 0.12, animazione: 0.05, materiale_consumo: 0.1 },
};
const OSPITI = { ALFA: [300, 420], BETA: [160, 250] };

// categorie (prefisso codice) per destinazione, e reparto che riceve
const PIANO = [
  { dest: 'colazione', reparto: 'Sala', pref: ['LAT', 'COL', 'PAN'], righe: 4 },
  { dest: 'colazione', reparto: 'Cucina', pref: ['LAT', 'ORT'], righe: 2, quota: 0.3 },
  { dest: 'pranzo', reparto: 'Cucina', pref: ['PAS', 'CAR', 'PES', 'ORT', 'DIS', 'SUR'], righe: 6 },
  { dest: 'cena', reparto: 'Cucina', pref: ['CAR', 'PES', 'PAS', 'ORT', 'DIS'], righe: 6 },
  { dest: 'cena', reparto: 'Pasticceria', pref: ['PST', 'LAT'], righe: 3, quota: 0.15 },
  { dest: 'pranzo', reparto: 'Mensa del personale', pref: ['PAS', 'CAR', 'ORT', 'PAN'], righe: 3, quota: 0.12 },
  { dest: 'ai_bar', reparto: 'Bar centrale', pref: ['BEV', 'ALC'], righe: 4, quota: 0.7 },
  { dest: 'ai_bar', reparto: 'Bar piscina', pref: ['BEV'], righe: 2, quota: 0.3 },
  { dest: 'frigobar', reparto: 'Frigobar', pref: ['BEV', 'ALC'], righe: 2 },
  { dest: 'animazione', reparto: 'Animazione', pref: ['COL', 'BEV'], righe: 1 },
];
const INTERI = new Set(['PZ', 'BT', 'LAT', 'CF', 'CT', 'ROT', 'PAC', 'SACCO', 'VASC', 'FUS']);

const strutture = await ok(db.from('strutture').select('id, codice, scarico_materiale_consumo').in('codice', ['ALFA', 'BETA']), 'strutture');
const articoli = await ok(db.from('articoli').select('id, codice, um_uscita, materiale_consumo').eq('attivo', true).not('codice', 'like', 'T%'), 'articoli');
const tipi = await ok(db.from('tipi_budget').select('id, codice'), 'tipi');
const admin = (await ok(db.from('utenti').select('id').eq('ruolo', 'amministratore').limit(1), 'admin'))[0]?.id ?? null;

// prezzo di riferimento per unità di uscita, inventato ma stabile
const prezzo = new Map();
for (const a of articoli) {
  const p = a.um_uscita === 'KG' ? tra(1.5, 14) : a.um_uscita === 'LT' ? tra(0.6, 6) : a.um_uscita === 'BT' ? tra(4, 18) : a.um_uscita === 'G' ? tra(0.01, 0.06) : tra(0.05, 2.5);
  prezzo.set(a.id, Math.round(p * 10000) / 10000);
}
const perPrefisso = (pref) => articoli.filter((a) => !a.materiale_consumo && pref.includes(a.codice.slice(0, 3)));
const consumo = articoli.filter((a) => a.materiale_consumo);

function quantita(a, valore) {
  let q = valore / prezzo.get(a.id);
  q = INTERI.has(a.um_uscita) ? Math.max(1, Math.round(q)) : Math.max(0.1, Math.round(q * 1000) / 1000);
  return q;
}

for (const s of strutture) {
  const { count } = await db.from('documenti').select('*', { count: 'exact', head: true }).eq('struttura_id', s.id);
  if (count > 0) {
    console.log(`${s.codice}: ha già ${count} documenti, salto.`);
    continue;
  }
  console.log(`${s.codice}: stagione, importi, presenze…`);
  const traccia = { creato_da: admin, modificato_da: admin };
  const [st] = await ok(
    db.from('stagioni').upsert(
      { struttura_id: s.id, anno: Number(APERTURA.slice(0, 4)), apertura: APERTURA, chiusura: piu(oggi, 60), ...traccia },
      { onConflict: 'struttura_id,anno' },
    ).select('id'),
    'stagione',
  );
  await ok(
    db.from('importi_budget').upsert(
      Object.entries(IMPORTI[s.codice]).map(([codice, v]) => ({
        struttura_id: s.id, stagione_id: st.id, tipo_budget_id: tipi.find((t) => t.codice === codice).id, importo_unitario: v, ...traccia,
      })),
      { onConflict: 'stagione_id,tipo_budget_id' },
    ),
    'importi',
  );

  const presenze = GIORNI.map((data, i) => {
    const [min, max] = OSPITI[s.codice];
    const colazione = Math.round(min + (max - min) * (0.5 + 0.35 * Math.sin(i / 4)) + tra(-15, 15));
    const ai = Math.round(colazione * tra(0.25, 0.32));
    return {
      id: `${s.id}:${data}`, struttura_id: s.id, data, colazione, ai,
      pranzo: Math.round(colazione * tra(0.5, 0.58)), cena: Math.round(colazione * tra(0.82, 0.9)), origine: 'import', ...traccia,
    };
  });
  await ok(db.from('presenze').upsert(presenze), 'presenze');

  const reparti = await ok(db.from('reparti').select('id, nome').eq('struttura_id', s.id), 'reparti');
  const idReparto = (n) => reparti.find((r) => r.nome === n)?.id;

  // 1) pianifica tutte le uscite, per sapere quanta merce caricare
  const uscite = []; // { data, reparto, righe: [{a, q, dest}] }
  const uso = new Map();
  GIORNI.forEach((data, i) => {
    const p = presenze[i];
    const base = { colazione: p.colazione, pranzo: p.pranzo, cena: p.cena, ai_bar: p.ai, frigobar: p.colazione, animazione: p.colazione };
    const imp = IMPORTI[s.codice];
    const fattore = tra(0.88, 1.12);
    const perReparto = new Map();
    for (const v of PIANO) {
      // quota del budget di quella destinazione che passa da questo reparto
      const altri = PIANO.filter((x) => x.dest === v.dest && x !== v).reduce((t, x) => t + (x.quota ?? 0), 0);
      const quota = v.quota ?? 1 - altri;
      const obiettivo = base[v.dest] * imp[v.dest] * quota * fattore;
      const pool = perPrefisso(v.pref);
      const righe = [];
      for (let k = 0; k < v.righe; k++) {
        const a = scegli(pool);
        const qa = quantita(a, obiettivo / v.righe);
        righe.push({ a, q: qa, dest: v.dest });
        uso.set(a.id, (uso.get(a.id) ?? 0) + qa);
      }
      const r = perReparto.get(v.reparto) ?? [];
      perReparto.set(v.reparto, r.concat(righe));
    }
    // una riga senza destinazione e una di vendita diretta, ogni tanto
    if (caso() < 0.6) {
      const a = scegli(perPrefisso(['DIS', 'ORT']));
      const r = { a, q: quantita(a, tra(10, 40)), dest: null };
      perReparto.get('Cucina').push(r);
      uso.set(a.id, (uso.get(a.id) ?? 0) + r.q);
    }
    for (let k = 0; k < 2; k++) {
      const a = scegli(perPrefisso(['ALC', 'BEV']));
      const r = { a, q: quantita(a, tra(20, 60)), dest: 'vendita_diretta_bar' };
      perReparto.get('Bar centrale').push(r);
      uso.set(a.id, (uso.get(a.id) ?? 0) + r.q);
    }
    for (const [rep, righe] of perReparto) uscite.push({ data, reparto: rep, righe });
  });

  // materiale di consumo: budget presenze × importo, scaricato ogni 2 giorni
  const scarichiConsumo = [];
  for (let i = 0; i < GIORNI.length; i += 2) {
    const valore = (presenze[i].colazione + (presenze[i + 1]?.colazione ?? 0)) * IMPORTI[s.codice].materiale_consumo * tra(0.85, 1.1);
    const righe = [0, 1, 2].map(() => {
      const a = scegli(consumo);
      return { a, q: quantita(a, valore / 3) };
    });
    righe.forEach((r) => uso.set(r.a.id, (uso.get(r.a.id) ?? 0) + r.q));
    scarichiConsumo.push({ data: GIORNI[i], righe });
  }

  // 2) carichi: giacenza iniziale (70%) il giorno prima dell'apertura + carichi settimanali (40%)
  const riga = (a, q, fatt) => {
    const qq = INTERI.has(a.um_uscita) ? Math.max(1, Math.ceil(q)) : Math.ceil(q * 1000) / 1000;
    return { articolo_id: a.id, quantita: qq, unita: a.um_uscita, importo: Math.round(qq * prezzo.get(a.id) * fatt * 100) / 100, ...traccia };
  };
  const usati = articoli.filter((a) => uso.has(a.id));
  const alCarico = s.scarico_materiale_consumo === 'al_carico';
  console.log(`${s.codice}: giacenza iniziale e carichi (${usati.length} articoli)…`);
  await documento(s, 'giacenza_iniziale', piu(APERTURA, -1), null, usati.map((a) => riga(a, uso.get(a.id) * 0.7, 0.97)), traccia);
  for (let w = 0; w < 4; w++) {
    const data = GIORNI[w * 7 + 3];
    const fatt = 1 + w * 0.02;
    await documento(s, 'carico_manuale', data, null, usati.map((a) => riga(a, (uso.get(a.id) * 0.4) / 4, fatt)), traccia);
  }

  // 3) uscite
  console.log(`${s.codice}: ${uscite.length} spostamenti e ${alCarico ? 0 : scarichiConsumo.length} scarichi di consumo…`);
  for (const u of uscite) {
    await documento(
      s, 'spostamento', u.data, idReparto(u.reparto),
      u.righe.map((r) => ({ articolo_id: r.a.id, quantita: r.q, unita: r.a.um_uscita, destinazione: r.dest, ...traccia })),
      { ...traccia, ricevuto_da: scegli(['Mario Rossi', 'Anna Bianchi', 'Luca Serra', 'Giulia Pinna']) },
    );
  }
  if (!alCarico) {
    for (const u of scarichiConsumo) {
      await documento(s, 'scarico_consumo', u.data, null, u.righe.map((r) => ({ articolo_id: r.a.id, quantita: r.q, unita: r.a.um_uscita, ...traccia })), traccia);
    }
  }
  console.log(`${s.codice}: fatto.`);
}

async function documento(s, tipo, data, repartoId, righe, extra) {
  const [d] = await ok(
    db.from('documenti').insert({ struttura_id: s.id, tipo, data, reparto_id: repartoId, consegnato_da: extra.creato_da, ...extra }).select('id'),
    `documento ${tipo} ${data}`,
  );
  await ok(db.from('righe_documento').insert(righe.map((r) => ({ ...r, documento_id: d.id, struttura_id: s.id }))), `righe ${tipo} ${data}`);
}
