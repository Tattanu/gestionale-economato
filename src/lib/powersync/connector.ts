import {
  type AbstractPowerSyncDatabase,
  type CrudEntry,
  type PowerSyncBackendConnector,
  type PowerSyncCredentials,
  UpdateType,
} from '@powersync/web';
import { config } from '../config';
import { supabase } from '../supabase';
import { versoSupabase } from './conversioni';

// Errori Postgres che non si risolvono riprovando:
// classe 22 (dato non valido), classe 23 (vincolo violato), 42501 (permesso negato).
const ERRORI_DEFINITIVI = [/^22...$/, /^23...$/, /^42501$/];

export class SupabaseConnector implements PowerSyncBackendConnector {
  async fetchCredentials(): Promise<PowerSyncCredentials> {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();
    if (!session || error) {
      // PowerSync riproverà da solo più tardi (es. quando torna la rete).
      throw new Error(`Credenziali non disponibili: ${error?.message ?? 'nessuna sessione'}`);
    }
    return { endpoint: config.powersyncUrl, token: session.access_token };
  }

  // Invia al cloud le operazioni in coda, una transazione alla volta.
  // Ogni operazione è un upsert o un aggiornamento per id: ripeterla è innocuo. Per questo,
  // se il server ne respinge una in modo definitivo, la si registra e si continua con le altre
  // (es. un documento con 10 righe e una riga respinta: le altre 9 arrivano comunque).
  async uploadData(database: AbstractPowerSyncDatabase): Promise<void> {
    const transazione = await database.getNextCrudTransaction();
    if (!transazione) return;

    const respinte: { op: CrudEntry; errore: string }[] = [];
    for (const op of transazione.crud) {
      const errore = await invia(op);
      if (!errore) continue;
      if (typeof errore.code === 'string' && ERRORI_DEFINITIVI.some((r) => r.test(errore.code!))) {
        respinte.push({ op, errore: `${errore.code}: ${errore.message}` });
      } else {
        // Errore temporaneo (rete, server): PowerSync riprova l'intera transazione dopo qualche secondo.
        throw errore;
      }
    }
    // Non blocchiamo la coda, ma non perdiamo nulla: le operazioni respinte restano
    // registrate sul dispositivo e si vedono in «Operazioni respinte».
    for (const { op, errore } of respinte) {
      await database.execute(
        `INSERT INTO invii_respinti (id, tabella, record_id, operazione, dati, errore, avvenuto_il, visto)
         VALUES (uuid(), ?, ?, ?, ?, ?, ?, 0)`,
        [op.table, op.id, op.op, JSON.stringify(op.opData ?? {}), errore, new Date().toISOString()],
      );
    }
    await transazione.complete();
  }
}

async function invia(op: CrudEntry): Promise<{ code?: string; message: string } | null> {
  const tabella = supabase.from(op.table);
  switch (op.op) {
    case UpdateType.PUT:
      // upsert: se l'invio si ripete dopo un'interruzione, la riga
      // con lo stesso id viene riconosciuta e non si duplica.
      return (await tabella.upsert(versoSupabase(op.table, { ...op.opData, id: op.id }))).error;
    case UpdateType.PATCH:
      return (await tabella.update(versoSupabase(op.table, op.opData ?? {})).eq('id', op.id)).error;
    case UpdateType.DELETE:
      // L'app non cancella mai: se capita è un errore, lo si registra.
      return { code: '42501', message: 'Cancellazione non consentita' };
  }
  return null;
}
