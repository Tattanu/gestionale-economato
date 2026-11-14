import { db } from './powersync/db';

// Tutte le scritture passano dal database locale: funzionano anche senza
// rete e salgono nel cloud appena possibile. Nessuna funzione di
// cancellazione: si disattiva (attivo = 0).

type Valore = string | number | null;

export async function inserisci(
  tabella: string,
  utenteId: string,
  dati: Record<string, Valore>,
): Promise<string> {
  const id = crypto.randomUUID();
  const adesso = new Date().toISOString();
  const riga: Record<string, Valore> = {
    ...dati,
    id,
    creato_il: adesso,
    creato_da: utenteId,
    modificato_il: adesso,
    modificato_da: utenteId,
  };
  const colonne = Object.keys(riga);
  await db.execute(
    `INSERT INTO ${tabella} (${colonne.join(', ')}) VALUES (${colonne.map(() => '?').join(', ')})`,
    colonne.map((c) => riga[c]),
  );
  return id;
}

/**
 * Inserisce con un id deciso dal programma (es. presenze "struttura:data")
 * oppure aggiorna la riga se esiste già.
 */
export async function salvaConId(
  tabella: string,
  id: string,
  utenteId: string,
  dati: Record<string, Valore>,
): Promise<void> {
  const esiste = await db.getOptional(`SELECT id FROM ${tabella} WHERE id = ?`, [id]);
  if (esiste) {
    await aggiorna(tabella, id, utenteId, dati);
    return;
  }
  const adesso = new Date().toISOString();
  const riga: Record<string, Valore> = {
    ...dati,
    id,
    creato_il: adesso,
    creato_da: utenteId,
    modificato_il: adesso,
    modificato_da: utenteId,
  };
  const colonne = Object.keys(riga);
  await db.execute(
    `INSERT INTO ${tabella} (${colonne.join(', ')}) VALUES (${colonne.map(() => '?').join(', ')})`,
    colonne.map((c) => riga[c]),
  );
}

export async function aggiorna(
  tabella: string,
  id: string,
  utenteId: string,
  dati: Record<string, Valore>,
): Promise<void> {
  const riga: Record<string, Valore> = {
    ...dati,
    modificato_il: new Date().toISOString(),
    modificato_da: utenteId,
  };
  const colonne = Object.keys(riga);
  await db.execute(
    `UPDATE ${tabella} SET ${colonne.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
    [...colonne.map((c) => riga[c]), id],
  );
}
