import { useQuery } from '@powersync/react';
import type { Transaction } from '@powersync/web';
import { useMemo } from 'react';
import { uuidV5 } from '../fatture/fornitori';
import type { RigaListino } from '../listini/importa';
import type { ListinoValido, PrezzoListino } from '../listini/riferimento';
import { db } from '../powersync/db';

// Fase 3c — letture e scritture dei listini sul dispositivo (poi nel cloud).
// Nessuna cancellazione: un prezzo si cambia con una versione nuova («valido dal»), un listino si disattiva.

type Valore = string | number | null;

export interface ListinoRiga {
  id: string;
  fornitore_id: string;
  fornitore: string;
  sigla: string;
  nome: string;
  anno: number;
  tutte_le_strutture: number;
  note: string | null;
  attivo: number;
  /** id delle strutture (se non vale per tutte), separati da virgola */
  strutture: string | null;
  articoli: number;
  aggiornato: string | null;
  creato_il: string;
}

const SQL_LISTINI = `
  SELECT l.id, l.fornitore_id, f.ragione_sociale AS fornitore, f.sigla, l.nome, l.anno, l.tutte_le_strutture, l.note,
         l.attivo, l.creato_il,
         (SELECT group_concat(ls.struttura_id) FROM listini_strutture ls WHERE ls.listino_id = l.id AND ls.attivo = 1) AS strutture,
         (SELECT count(DISTINCT p.codice) FROM prezzi_listino p WHERE p.listino_id = l.id AND p.attivo = 1) AS articoli,
         (SELECT max(p.modificato_il) FROM prezzi_listino p WHERE p.listino_id = l.id) AS aggiornato
    FROM listini l JOIN fornitori f ON f.id = l.fornitore_id`;

export function useListini() {
  return useQuery<ListinoRiga>(`${SQL_LISTINI} ORDER BY l.anno DESC, f.ragione_sociale, l.nome`);
}

export function useListino(id: string) {
  const { data, isLoading } = useQuery<ListinoRiga>(`${SQL_LISTINI} WHERE l.id = ?`, [id]);
  return { listino: data[0] ?? null, isLoading };
}

/** Strutture del listino (vuoto = tutte). */
export const struttureDi = (l: Pick<ListinoRiga, 'strutture'>) => (l.strutture ? l.strutture.split(',') : []);

/**
 * Chi importa e corregge il listino (stessa regola del database): l'amministratore sempre; l'economo se il
 * listino non vale per tutte le strutture e tutte le sue strutture sono tra quelle dell'economo.
 */
export function scrivoListino(l: Pick<ListinoRiga, 'tutte_le_strutture' | 'strutture'>, ruolo: string | null, mie: string[]): boolean {
  if (ruolo === 'amministratore') return true;
  if (ruolo !== 'economo' || l.tutte_le_strutture) return false;
  return struttureDi(l).every((s) => mie.includes(s));
}

export interface PrezzoAttualeRiga {
  id: string;
  codice: string;
  descrizione: string | null;
  unita: string | null;
  prezzo: string;
  valido_dal: string;
  origine: string;
  prima: string | null;
  prima_dal: string | null;
  versioni: number;
  articolo_id: string | null;
  articolo: string | null;
  modificato_il: string;
}

/** Prezzo attuale di ogni codice del listino (la versione con «valido dal» più recente) e quello di prima. */
export function usePrezziAttuali(listinoId: string) {
  return useQuery<PrezzoAttualeRiga>(
    `WITH v AS (
       SELECT p.*, row_number() OVER (PARTITION BY p.codice ORDER BY p.valido_dal DESC) AS n,
              count(*) OVER (PARTITION BY p.codice) AS versioni
         FROM prezzi_listino p WHERE p.listino_id = ? AND p.attivo = 1)
     SELECT a.id, a.codice, a.descrizione, a.unita, a.prezzo, a.valido_dal, a.origine, a.versioni, a.modificato_il,
            b.prezzo AS prima, b.valido_dal AS prima_dal,
            cf.articolo_id, ar.codice || ' · ' || ar.descrizione AS articolo
       FROM v a
       LEFT JOIN v b ON b.codice = a.codice AND b.n = 2
       LEFT JOIN codici_fornitore cf ON cf.fornitore_id = a.fornitore_id AND cf.chiave = 'C:' || a.codice AND cf.attivo = 1
       LEFT JOIN articoli ar ON ar.id = cf.articolo_id
      WHERE a.n = 1
      ORDER BY a.codice`,
    [listinoId],
  );
}

/** Listini del fornitore validi per la struttura (attivi), per il prezzo di riferimento. */
export function useListiniValidi(strutturaId: string | null, fornitoreId: string | null): ListinoValido[] {
  const { data } = useQuery<{ id: string; nome: string; anno: number; tutte: number; n: number }>(
    `SELECT l.id, l.nome, l.anno, l.tutte_le_strutture AS tutte,
            (SELECT count(*) FROM listini_strutture x WHERE x.listino_id = l.id AND x.attivo = 1) AS n
       FROM listini l
      WHERE l.fornitore_id = ? AND l.attivo = 1
        AND (l.tutte_le_strutture = 1 OR EXISTS (
             SELECT 1 FROM listini_strutture ls WHERE ls.listino_id = l.id AND ls.attivo = 1 AND ls.struttura_id = ?))`,
    [fornitoreId ?? '', strutturaId ?? ''],
  );
  return useMemo(() => data.map((l) => ({ id: l.id, nome: l.nome, anno: l.anno, nStrutture: l.tutte ? null : l.n })), [data]);
}

export function usePrezziFornitore(fornitoreId: string | null): PrezzoListino[] {
  const { data } = useQuery<PrezzoListino>(
    'SELECT listino_id, codice, descrizione, unita, prezzo, valido_dal FROM prezzi_listino WHERE fornitore_id = ? AND attivo = 1',
    [fornitoreId ?? ''],
  );
  return data;
}

// --- scritture ---

const idStrutturaListino = (listinoId: string, strutturaId: string) => uuidV5(`listino-struttura:${listinoId}:${strutturaId}`);
export const idPrezzo = (listinoId: string, codice: string, validoDal: string) => uuidV5(`prezzo:${listinoId}:${codice}:${validoDal}`);

async function scrivi(tx: Transaction, tabella: string, id: string, utenteId: string, dati: Record<string, Valore>) {
  const adesso = new Date().toISOString();
  const esiste = await tx.getOptional(`SELECT id FROM ${tabella} WHERE id = ?`, [id]);
  if (esiste) {
    const riga: Record<string, Valore> = { ...dati, modificato_il: adesso, modificato_da: utenteId };
    const c = Object.keys(riga);
    await tx.execute(`UPDATE ${tabella} SET ${c.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...c.map((k) => riga[k]), id]);
    return;
  }
  const riga: Record<string, Valore> = { ...dati, id, creato_il: adesso, creato_da: utenteId, modificato_il: adesso, modificato_da: utenteId };
  const c = Object.keys(riga);
  await tx.execute(`INSERT INTO ${tabella} (${c.join(', ')}) VALUES (${c.map(() => '?').join(', ')})`, c.map((k) => riga[k]));
}

export interface DatiListino {
  fornitoreId: string;
  nome: string;
  anno: number;
  tutte: boolean;
  strutture: string[];
  note: string | null;
}

/** Crea o modifica il listino e le strutture a cui vale (quelle tolte si disattivano). Restituisce l'id. */
export async function salvaListino(id: string | null, d: DatiListino, utenteId: string): Promise<string> {
  const listinoId = id ?? crypto.randomUUID();
  const ids = await Promise.all(d.strutture.map((s) => idStrutturaListino(listinoId, s)));
  await db.writeTransaction(async (tx) => {
    await scrivi(tx, 'listini', listinoId, utenteId, {
      ...(id ? {} : { fornitore_id: d.fornitoreId, attivo: 1 }),
      nome: d.nome.trim(), anno: d.anno, tutte_le_strutture: d.tutte ? 1 : 0, note: d.note?.trim() || null,
    });
    const prima = await tx.getAll<{ id: string; struttura_id: string; attivo: number }>(
      'SELECT id, struttura_id, attivo FROM listini_strutture WHERE listino_id = ?', [listinoId],
    );
    const volute = d.tutte ? [] : d.strutture;
    for (const p of prima) {
      if (p.attivo && !volute.includes(p.struttura_id)) await scrivi(tx, 'listini_strutture', p.id, utenteId, { attivo: 0 });
    }
    for (const [i, s] of volute.entries()) {
      const p = prima.find((x) => x.struttura_id === s);
      if (!p || !p.attivo) await scrivi(tx, 'listini_strutture', ids[i], utenteId, { listino_id: listinoId, struttura_id: s, attivo: 1 });
    }
  });
  return listinoId;
}

export async function attivaListino(id: string, attivo: boolean, utenteId: string) {
  await db.writeTransaction((tx) => scrivi(tx, 'listini', id, utenteId, { attivo: attivo ? 1 : 0 }));
}

/**
 * Prezzi nuovi o cambiati del listino, validi dalla data indicata (aggiornamento anche parziale).
 * Lo stesso codice con la stessa data aggiorna la versione già scritta (registro delle modifiche).
 */
export async function scriviPrezzi(
  listino: { id: string; fornitore_id: string },
  righe: RigaListino[],
  validoDal: string,
  origine: 'import' | 'mano',
  utenteId: string,
): Promise<void> {
  const ids = await Promise.all(righe.map((r) => idPrezzo(listino.id, r.codice, validoDal)));
  await db.writeTransaction(async (tx) => {
    for (const [i, r] of righe.entries()) {
      await scrivi(tx, 'prezzi_listino', ids[i], utenteId, {
        listino_id: listino.id, fornitore_id: listino.fornitore_id, codice: r.codice, descrizione: r.descrizione,
        unita: r.unita, prezzo: r.prezzo, valido_dal: validoDal, origine, attivo: 1,
      });
    }
  });
}

/** Toglie un codice dal listino: disattiva tutte le sue versioni (restano nello storico). */
export async function togliCodice(listinoId: string, codice: string, utenteId: string) {
  await db.writeTransaction(async (tx) => {
    const v = await tx.getAll<{ id: string }>('SELECT id FROM prezzi_listino WHERE listino_id = ? AND codice = ? AND attivo = 1', [listinoId, codice]);
    for (const x of v) await scrivi(tx, 'prezzi_listino', x.id, utenteId, { attivo: 0 });
  });
}

/** Articolo arrivato in fattura e non a listino: si aggiunge con il prezzo della fattura («Non a listino»). */
export async function aggiungiDaFattura(
  listino: { id: string; fornitore_id: string },
  r: { rigaFatturaId: string; codice: string; descrizione: string; unita: string | null; prezzo: string; validoDal: string },
  utenteId: string,
): Promise<void> {
  const id = await idPrezzo(listino.id, r.codice, r.validoDal);
  await db.writeTransaction((tx) =>
    scrivi(tx, 'prezzi_listino', id, utenteId, {
      listino_id: listino.id, fornitore_id: listino.fornitore_id, codice: r.codice, descrizione: r.descrizione,
      unita: r.unita, prezzo: r.prezzo, valido_dal: r.validoDal, origine: 'fattura', riga_fattura_id: r.rigaFatturaId, attivo: 1,
    }),
  );
}

export async function salvaMappaturaListino(fornitoreId: string, mappatura: string, utenteId: string) {
  await db.writeTransaction((tx) => scrivi(tx, 'fornitori', fornitoreId, utenteId, { mappatura_listino: mappatura }));
}
