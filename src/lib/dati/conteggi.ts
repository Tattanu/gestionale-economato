import { Big, daDatabase } from '../decimale';
import { db } from '../powersync/db';
import { istantePrima, type Riduzione } from '../calcoli/sistemazione';

// Scritture degli inventari fatte in blocco: quantità lette dal modulo Excel e sistemazione delle differenze sugli
// spostamenti (scelte dell'utente del 06/12/2026). Tutto sul database locale, in una transazione: parte da solo quando
// c'è rete. Mai cancellazioni: le righe superate si annullano (annullata = 1, quantità e importi restano).

export interface Conteggio {
  articoloId: string;
  um: string;
  quantita: Big;
}

/**
 * Scrive i conteggi in un inventario: per ogni articolo il totale contato (la prima riga lo prende, le altre si
 * annullano). Restituisce quanti articoli sono cambiati.
 */
export async function registraConteggi(
  doc: { id: string; struttura_id: string; tipo: 'inventario' | 'inventario_reparto' },
  conteggi: Conteggio[],
  utenteId: string | null,
): Promise<number> {
  const adesso = new Date().toISOString();
  let cambiati = 0;
  await db.writeTransaction(async (tx) => {
    const esistenti = await tx.getAll<{ id: string; articolo_id: string; quantita: string }>(
      'SELECT id, articolo_id, quantita FROM righe_documento WHERE documento_id = ? AND annullata = 0 ORDER BY creato_il, id', [doc.id],
    );
    const per = new Map<string, typeof esistenti>();
    for (const r of esistenti) per.set(r.articolo_id, [...(per.get(r.articolo_id) ?? []), r]);
    for (const c of conteggi) {
      const righe = per.get(c.articoloId) ?? [];
      const attuale = righe.length ? righe.reduce((s, r) => s.plus(daDatabase(r.quantita) ?? 0), new Big(0)) : null;
      if (attuale && attuale.eq(c.quantita)) continue;
      cambiati++;
      const q = c.quantita.toFixed();
      for (const [i, r] of righe.entries()) {
        if (i === 0) {
          // inventario di reparto: il valore lo ricalcola il server all'ultimo costo
          await tx.execute(
            `UPDATE righe_documento SET quantita = ?, quantita_uscita = ?, unita = ?${doc.tipo === 'inventario_reparto' ? ', importo = NULL' : ''},
                    modificato_il = ?, modificato_da = ? WHERE id = ?`,
            [q, q, c.um, adesso, utenteId, r.id],
          );
        } else {
          await tx.execute('UPDATE righe_documento SET annullata = 1, modificato_il = ?, modificato_da = ? WHERE id = ?', [adesso, utenteId, r.id]);
        }
      }
      if (righe.length === 0) {
        await tx.execute(
          `INSERT INTO righe_documento (id, documento_id, struttura_id, articolo_id, quantita, unita, quantita_uscita, annullata,
                                        creato_il, creato_da, modificato_il, modificato_da)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
          [crypto.randomUUID(), doc.id, doc.struttura_id, c.articoloId, q, c.um, q, adesso, utenteId, adesso, utenteId],
        );
      }
    }
  });
  return cambiati;
}

/** Apre un inventario (del centrale o di reparto) già compilato con i conteggi. Restituisce il suo id. */
export async function apriInventarioCompilato(
  p: { tipo: 'inventario' | 'inventario_reparto'; strutturaId: string; repartoId?: string | null; ora: string; note: string | null; chi?: string | null },
  conteggi: Conteggio[],
  utenteId: string | null,
): Promise<string> {
  const id = crypto.randomUUID();
  const adesso = new Date().toISOString();
  const data = giornoRoma(p.ora);
  await db.writeTransaction(async (tx) => {
    if (p.tipo === 'inventario') {
      // si conta solo ciò che è nel file: ambito «alcuni articoli»
      await tx.execute(
        `INSERT INTO documenti (id, struttura_id, tipo, data, ora_riferimento, stato, ambito, note, consegnato_da, annullato,
                                creato_il, creato_da, modificato_il, modificato_da)
         VALUES (?, ?, 'inventario', ?, ?, 'aperto', ?, ?, ?, 0, ?, ?, ?, ?)`,
        [id, p.strutturaId, data, p.ora, JSON.stringify({ tipo: 'articoli', ids: conteggi.map((c) => c.articoloId) }), p.note, utenteId, adesso, utenteId, adesso, utenteId],
      );
    } else {
      await tx.execute(
        `INSERT INTO documenti (id, struttura_id, tipo, data, ora_riferimento, stato, reparto_id, ricevuto_da, note, consegnato_da,
                                annullato, creato_il, creato_da, modificato_il, modificato_da)
         VALUES (?, ?, 'inventario_reparto', ?, ?, 'aperto', ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        [id, p.strutturaId, data, p.ora, p.repartoId ?? null, p.chi ?? null, p.note, utenteId, adesso, utenteId, adesso, utenteId],
      );
    }
    for (const c of conteggi) {
      const q = c.quantita.toFixed();
      await tx.execute(
        `INSERT INTO righe_documento (id, documento_id, struttura_id, articolo_id, quantita, unita, quantita_uscita, annullata,
                                      creato_il, creato_da, modificato_il, modificato_da)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        [crypto.randomUUID(), id, p.strutturaId, c.articoloId, q, c.um, q, adesso, utenteId, adesso, utenteId],
      );
    }
  });
  return id;
}

/** Giorno (AAAA-MM-GG) di un istante, nel fuso di Roma. */
export function giornoRoma(iso: string): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

/** Eccedenza: cala le righe degli spostamenti (in unità di uscita); una riga che scende a zero si annulla. */
export async function applicaRiduzioni(riduzioni: Riduzione[], um: string, utenteId: string | null): Promise<void> {
  const adesso = new Date().toISOString();
  await db.writeTransaction(async (tx) => {
    for (const r of riduzioni) {
      if (r.nuova === null) {
        await tx.execute('UPDATE righe_documento SET annullata = 1, modificato_il = ?, modificato_da = ? WHERE id = ?', [adesso, utenteId, r.id]);
      } else {
        // la riga si riscrive in unità di uscita: il server ricalcola la quantità d'uscita dall'unità
        await tx.execute(
          'UPDATE righe_documento SET quantita = ?, unita = ?, quantita_uscita = ?, modificato_il = ?, modificato_da = ? WHERE id = ?',
          [r.nuova.toFixed(), um, r.nuova.toFixed(), adesso, utenteId, r.id],
        );
      }
    }
  });
}

/** Ammanco: aggiunge la quantità a una riga di spostamento già fatta. */
export async function aggiungiARiga(rigaId: string, quantitaUscitaAttuale: Big, aggiunta: Big, um: string, utenteId: string | null): Promise<void> {
  const nuova = quantitaUscitaAttuale.plus(aggiunta).toFixed();
  await db.execute(
    'UPDATE righe_documento SET quantita = ?, unita = ?, quantita_uscita = ?, modificato_il = ?, modificato_da = ? WHERE id = ?',
    [nuova, um, nuova, new Date().toISOString(), utenteId, rigaId],
  );
}

/**
 * Ammanco: aggiunge la quantità allo scarico verso il reparto creato per questo inventario (un attimo prima della sua
 * ora); se non c'è ancora, lo crea.
 */
export async function aggiungiAScaricoNuovo(
  inventario: { id: string; struttura_id: string; ora_riferimento: string; numero: number | null; anno: number | null },
  repartoId: string,
  articolo: { id: string; um: string },
  quantita: Big,
  destinazione: string | null,
  utenteId: string | null,
): Promise<void> {
  const ora = istantePrima(inventario.ora_riferimento);
  const data = giornoRoma(ora);
  const adesso = new Date().toISOString();
  await db.writeTransaction(async (tx) => {
    // stesso reparto e stessa ora (entro 2 millesimi di secondo: il server può riscrivere l'ora in un altro formato)
    const trovati = await tx.getAll<{ id: string }>(
      `SELECT id FROM documenti WHERE struttura_id = ? AND tipo = 'spostamento' AND reparto_id = ? AND annullato = 0
          AND ora_riferimento IS NOT NULL AND abs(julianday(ora_riferimento) - julianday(?)) < 0.000000025
        ORDER BY creato_il LIMIT 1`,
      [inventario.struttura_id, repartoId, ora],
    );
    let docId = trovati[0]?.id;
    if (!docId) {
      docId = crypto.randomUUID();
      const numero = inventario.numero ? `n. ${inventario.anno}/${String(inventario.numero).padStart(4, '0')}` : 'del ' + data.split('-').reverse().join('/');
      await tx.execute(
        `INSERT INTO documenti (id, struttura_id, tipo, data, ora_riferimento, reparto_id, note, consegnato_da, annullato,
                                creato_il, creato_da, modificato_il, modificato_da)
         VALUES (?, ?, 'spostamento', ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        [docId, inventario.struttura_id, data, ora, repartoId, `Ammanchi dell'inventario ${numero}`, utenteId, adesso, utenteId, adesso, utenteId],
      );
    }
    const q = quantita.toFixed();
    await tx.execute(
      `INSERT INTO righe_documento (id, documento_id, struttura_id, articolo_id, quantita, unita, quantita_uscita, destinazione, annullata,
                                    creato_il, creato_da, modificato_il, modificato_da)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [crypto.randomUUID(), docId, inventario.struttura_id, articolo.id, q, articolo.um, q, destinazione, adesso, utenteId, adesso, utenteId],
    );
  });
}
