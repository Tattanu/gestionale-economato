// Prepara l'ambiente di PROVA con dati inventati:
//   - 2 strutture (ALFA, BETA), reparti, categorie, ~200 articoli;
//   - l'amministratore (la tua email) e un utente di prova per ogni ruolo.
// Si può rilanciare: ciò che esiste già non viene duplicato.
// Uso:  npm run prepara-prova
import { createClient } from '@supabase/supabase-js';
import { CATEGORIE } from './dati-prova/articoli.mjs';
import { UTENTI_PROVA, leggiEnvProva, richiedi } from './env-prova.mjs';

const env = leggiEnvProva();
if (!env) {
  console.error('File .env.prova mancante: crealo seguendo il README.');
  process.exit(1);
}
const url = richiedi(env, 'SUPABASE_URL');
if (env.AMBIENTE !== 'prova') {
  // protezione: mai lanciarlo per errore sul database definitivo
  console.error('Questo script si usa solo sull\'ambiente di prova (AMBIENTE=prova in .env.prova).');
  process.exit(1);
}
const admin = createClient(url, richiedi(env, 'SUPABASE_SECRET_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function ok(promessa, cosa) {
  const { data, error } = await promessa;
  if (error) throw new Error(`${cosa}: ${error.message}`);
  return data;
}

async function trovaOCreaUtenza(email, password, nome) {
  // cerca tra le utenze esistenti (poche, in prova)
  for (let pagina = 1; ; pagina++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: pagina, perPage: 200 });
    if (error) throw error;
    const trovato = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (trovato) return trovato.id;
    if (data.users.length < 200) break;
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nome },
  });
  if (error) throw new Error(`Utenza ${email}: ${error.message}`);
  return data.user.id;
}

console.log('1/5 Amministratore…');
const adminEmail = richiedi(env, 'AMMINISTRATORE_EMAIL');
const adminId = await trovaOCreaUtenza(adminEmail, richiedi(env, 'AMMINISTRATORE_PASSWORD'), 'Amministratore');
await ok(
  admin.from('utenti').upsert(
    { id: adminId, nome: 'Amministratore', email: adminEmail, ruolo: 'amministratore', attivo: true, creato_da: adminId, modificato_da: adminId },
    { onConflict: 'id', ignoreDuplicates: true },
  ),
  'profilo amministratore',
);
const traccia = { creato_da: adminId, modificato_da: adminId };

console.log('2/5 Strutture e reparti…');
await ok(
  admin.from('strutture').upsert(
    [
      { codice: 'ALFA', nome: 'Villaggio Alfa (prova)', scarico_materiale_consumo: 'all_uscita', ...traccia },
      { codice: 'BETA', nome: 'Hotel Beta (prova)', scarico_materiale_consumo: 'al_carico', ...traccia },
    ],
    { onConflict: 'codice', ignoreDuplicates: true },
  ),
  'strutture',
);
const strutture = await ok(admin.from('strutture').select('id, codice'), 'lettura strutture');
const idStruttura = Object.fromEntries(strutture.map((s) => [s.codice, s.id]));

const REPARTI = [
  ['Cucina', 'cucina', []],
  ['Pasticceria', 'pasticceria', []],
  ['Sala', 'sala', []],
  ['Mensa del personale', 'mensa', ['colazione', 'pranzo', 'cena']],
  ['Bar centrale', 'bar', []],
  ['Bar piscina', 'bar', []],
  ['Frigobar', 'frigobar', ['frigobar']],
  ['Animazione', 'animazione', ['animazione']],
];
for (const codice of ['ALFA', 'BETA']) {
  await ok(
    admin.from('reparti').upsert(
      REPARTI.map(([nome, tipo, dest]) => ({
        struttura_id: idStruttura[codice],
        nome,
        tipo,
        destinazioni_ammesse: JSON.stringify(dest),
        ...traccia,
      })),
      { onConflict: 'struttura_id,nome', ignoreDuplicates: true },
    ),
    `reparti ${codice}`,
  );
}

console.log('3/5 Categorie…');
await ok(
  admin.from('categorie').upsert(CATEGORIE.map((c) => ({ nome: c.nome, ...traccia })), { onConflict: 'nome', ignoreDuplicates: true }),
  'categorie',
);
const categorie = await ok(admin.from('categorie').select('id, nome'), 'lettura categorie');
const idCategoria = Object.fromEntries(categorie.map((c) => [c.nome, c.id]));

console.log('4/5 Articoli…');
const articoli = CATEGORIE.flatMap((c) =>
  c.articoli.map(([descrizione, umA, umU, fattore, fefo], i) => ({
    codice: `${c.prefisso}${String(i + 1).padStart(3, '0')}`,
    descrizione,
    categoria_id: idCategoria[c.nome],
    um_acquisto: umA,
    um_uscita: umU,
    fattore_conversione: String(fattore),
    materiale_consumo: Boolean(c.consumo),
    fefo,
    ...traccia,
  })),
);
await ok(admin.from('articoli').upsert(articoli, { onConflict: 'codice', ignoreDuplicates: true }), 'articoli');

console.log('5/5 Utenti di prova…');
const password = richiedi(env, 'PROVA_PASSWORD');
for (const u of UTENTI_PROVA) {
  const id = await trovaOCreaUtenza(u.email, password, u.nome);
  await ok(
    admin.from('utenti').upsert(
      { id, nome: u.nome, email: u.email, ruolo: u.ruolo, attivo: true, ...traccia },
      { onConflict: 'id', ignoreDuplicates: true },
    ),
    `profilo ${u.email}`,
  );
  if (u.strutture.length) {
    await ok(
      admin.from('utenti_strutture').upsert(
        u.strutture.map((c) => ({ utente_id: id, struttura_id: idStruttura[c], ...traccia })),
        { onConflict: 'utente_id,struttura_id', ignoreDuplicates: true },
      ),
      `strutture ${u.email}`,
    );
  }
}

const conta = async (t) => (await admin.from(t).select('*', { count: 'exact', head: true })).count;
console.log(
  `Fatto. Strutture ${await conta('strutture')} · reparti ${await conta('reparti')} · categorie ${await conta('categorie')} · ` +
    `articoli ${await conta('articoli')} (attesi ${articoli.length}) · utenti ${await conta('utenti')}`,
);
