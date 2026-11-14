import { PowerSyncDatabase } from '@powersync/web';
import { AppSchema } from './schema';

// Un solo database locale per browser. Più schede aperte condividono la
// stessa connessione (worker condiviso), quando il browser lo permette.
export const db = new PowerSyncDatabase({
  schema: AppSchema,
  database: {
    dbFilename: 'economato.db',
    enableMultiTabs: typeof SharedWorker !== 'undefined',
  },
});
