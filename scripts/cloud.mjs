// Operazioni sul cloud di PROVA fatte da script (al posto dei passaggi a mano nei pannelli).
// Usa i token personali scritti SOLO in .env.prova (mai mostrati):
//   SUPABASE_ACCESS_TOKEN  → API di gestione Supabase (esegue SQL sul database)
//   PS_ADMIN_TOKEN         → CLI di PowerSync (pubblica i Sync Streams)
// Uso:
//   node scripts/cloud.mjs sql "select 1"                 interrogazione (stampa il risultato)
//   node scripts/cloud.mjs migrazione supabase/migrations/<file>.sql
//   node scripts/cloud.mjs stream --verifica              valida powersync/sync-streams.yaml SENZA pubblicare
//   node scripts/cloud.mjs stream                         valida e pubblica (solo le regole: non tocca collegamento e autenticazione)
//   node scripts/cloud.mjs powersync <comando>            comando della CLI di PowerSync (es. fetch instances)
// Attenzione: «deploy sync-config» della CLI 0.9.0 ignora --dry-run e pubblica davvero (provato il 15/10/2026):
// per controllare senza pubblicare si usa «stream --verifica» (comando validate).
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { leggiEnvProva, richiedi } from './env-prova.mjs';

const env = leggiEnvProva();
if (env?.AMBIENTE !== 'prova') {
  console.error('Solo sull\'ambiente di prova (AMBIENTE=prova in .env.prova).');
  process.exit(1);
}
const ref = new URL(richiedi(env, 'SUPABASE_URL')).hostname.split('.')[0];

async function sql(query) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${richiedi(env, 'SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const testo = await r.text();
  if (!r.ok) throw new Error(`Supabase ha risposto ${r.status}: ${testo.slice(0, 800)}`);
  return testo ? JSON.parse(testo) : null;
}

/** L'id dell'istanza PowerSync è la prima parte dell'indirizzo dell'istanza (VITE_POWERSYNC_URL in .env.local). */
function idIstanzaPowerSync() {
  const locale = readFileSync(resolve('.env.local'), 'utf8');
  const url = /^\s*VITE_POWERSYNC_URL\s*=\s*["']?([^"'\s]+)/m.exec(locale)?.[1];
  if (!url) throw new Error('Manca VITE_POWERSYNC_URL in .env.local (o POWERSYNC_INSTANCE_ID in .env.prova).');
  return new URL(url).hostname.split('.')[0];
}

/** Progetto e organizzazione dell'istanza, chiesti alla CLI di PowerSync (sola lettura). */
function progettoDellIstanza(istanza) {
  const r = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--yes', 'powersync@0.9.0', 'fetch', 'instances', '--output=json'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    env: { ...process.env, PS_ADMIN_TOKEN: richiedi(env, 'PS_ADMIN_TOKEN') },
  });
  const json = JSON.parse(r.stdout.slice(r.stdout.indexOf('{')));
  for (const org of Object.values(json.cloudInstances ?? {})) {
    for (const prog of Object.values(org.projects ?? {})) {
      if (prog.instances?.some((i) => i.id === istanza)) return { progetto: prog.id, organizzazione: org.id };
    }
  }
  throw new Error(`Istanza PowerSync ${istanza} non trovata con questo token.`);
}

const [comando, argomento, ...altri] = process.argv.slice(2);
if (comando === 'sql') {
  console.log(JSON.stringify(await sql(argomento), null, 1));
} else if (comando === 'migrazione') {
  const file = resolve(argomento);
  const testo = readFileSync(file, 'utf8');
  // tutta la migrazione in una transazione: o passa tutta o non cambia nulla
  await sql(`begin;\n${testo}\ncommit;`);
  console.log(`Migrazione applicata: ${argomento}`);
} else if (comando === 'powersync') {
  // qualsiasi comando della CLI di PowerSync con il token di .env.prova (es. «powersync fetch instances»)
  const r = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--yes', 'powersync@0.9.0', argomento, ...altri], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, PS_ADMIN_TOKEN: richiedi(env, 'PS_ADMIN_TOKEN') },
  });
  process.exitCode = r.status ?? 1;
} else if (comando === 'stream') {
  // la CLI di PowerSync vuole una cartella (relativa al progetto) con sync-config.yaml: copia temporanea, poi si cancella
  const dir = mkdtempSync('.powersync-tmp-');
  try {
    writeFileSync(join(dir, 'sync-config.yaml'), readFileSync(resolve('powersync/sync-streams.yaml'), 'utf8'));
    const istanza = env.POWERSYNC_INSTANCE_ID ?? idIstanzaPowerSync();
    const { progetto, organizzazione } = progettoDellIstanza(istanza);
    if (argomento && argomento !== '--verifica') throw new Error(`Opzione sconosciuta: ${argomento} (usa --verifica per controllare senza pubblicare)`);
    const id = [`--instance-id=${istanza}`, `--project-id=${progetto}`, `--org-id=${organizzazione}`, `--directory=${dir}`];
    const cli = (args) => spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--yes', 'powersync@0.9.0', ...args], {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, PS_ADMIN_TOKEN: richiedi(env, 'PS_ADMIN_TOKEN') },
    });
    let r;
    if (argomento === '--verifica') {
      // validate vuole anche service.yaml: si scarica la configurazione dell'istanza (sola lettura) e si sostituiscono le regole
      r = cli(['pull', 'instance', ...id]);
      if (r.status === 0) {
        writeFileSync(join(dir, 'sync-config.yaml'), readFileSync(resolve('powersync/sync-streams.yaml'), 'utf8'));
        r = cli(['validate', `--directory=${dir}`]);
      }
    } else {
      r = cli(['deploy', 'sync-config', ...id]);
    }
    process.exitCode = r.status ?? 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} else {
  console.error('Comandi: sql "<query>" · migrazione <file.sql> · stream [--dry-run]');
  process.exit(1);
}
