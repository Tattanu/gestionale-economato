import type { Transaction } from '@powersync/web';
import { db } from '../powersync/db';
import type { PianoCarico, TipoRiga } from './carico';
import type { AbbinamentoDdt } from './ddt';
import { idCodiceFornitore } from './fornitori';

// Scritture della Fase 3b (sul dispositivo, poi nel cloud): approvazione degli articoli
// delle righe di fattura e carico in magazzino.

type Valore = string | number | null;

async function inserisci(tx: Transaction, tabella: string, utenteId: string, dati: Record<string, Valore>) {
  const adesso = new Date().toISOString();
  const riga: Record<string, Valore> = { ...dati, creato_il: adesso, creato_da: utenteId, modificato_il: adesso, modificato_da: utenteId };
  const c = Object.keys(riga);
  await tx.execute(`INSERT INTO ${tabella} (${c.join(', ')}) VALUES (${c.map(() => '?').join(', ')})`, c.map((k) => riga[k]));
}

async function aggiorna(tx: Transaction, tabella: string, id: string, utenteId: string, dati: Record<string, Valore>) {
  const riga: Record<string, Valore> = { ...dati, modificato_il: new Date().toISOString(), modificato_da: utenteId };
  const c = Object.keys(riga);
  await tx.execute(`UPDATE ${tabella} SET ${c.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...c.map((k) => riga[k]), id]);
}

export interface ArticoloNuovo {
  codice: string;
  descrizione: string;
  categoria_id: string;
  um_acquisto: string;
  um_uscita: string;
  fattore_conversione: string;
  materiale_consumo: boolean;
  fefo: boolean;
  /** Fase 3d: creato dal DDT, da completare con i dati della fattura */
  daDdt?: boolean;
}

export interface Approvazione {
  fornitoreId: string;
  chiave: string;
  codice: string | null;
  descrizione: string;
  unitaFornitore: string | null;
  /** articolo esistente scelto, oppure dati dell'articolo nuovo */
  articoloId: string | null;
  nuovo: ArticoloNuovo | null;
  /** 1 unità della fattura = fattore unità di uscita dell'articolo */
  fattore: string;
}

/**
 * Approva la riga: crea l'articolo nuovo (se serve) e ricorda l'abbinamento per questo fornitore,
 * così vale anche per le altre righe e le prossime fatture. Restituisce l'id dell'articolo.
 */
export async function approvaArticolo(a: Approvazione, utenteId: string): Promise<string> {
  const idCorr = await idCodiceFornitore(a.fornitoreId, a.chiave);
  return db.writeTransaction(async (tx) => {
    let articoloId = a.articoloId;
    if (a.nuovo) {
      const doppio = await tx.getOptional<{ id: string }>('SELECT id FROM articoli WHERE codice = ?', [a.nuovo.codice]);
      if (doppio) throw new Error(`Il codice ${a.nuovo.codice} è già di un altro articolo: abbina la riga a quello esistente.`);
      articoloId = crypto.randomUUID();
      await inserisci(tx, 'articoli', utenteId, {
        id: articoloId,
        codice: a.nuovo.codice,
        descrizione: a.nuovo.descrizione,
        categoria_id: a.nuovo.categoria_id,
        um_acquisto: a.nuovo.um_acquisto,
        um_uscita: a.nuovo.um_uscita,
        fattore_conversione: a.nuovo.fattore_conversione,
        materiale_consumo: a.nuovo.materiale_consumo ? 1 : 0,
        fefo: a.nuovo.fefo ? 1 : 0,
        da_ddt: a.nuovo.daDdt ? 1 : 0,
        attivo: 1,
      });
    }
    if (!articoloId) throw new Error('Scegli un articolo o compila i dati dell\'articolo nuovo.');
    const dati = {
      fornitore_id: a.fornitoreId,
      chiave: a.chiave,
      codice: a.codice,
      descrizione: a.descrizione,
      articolo_id: articoloId,
      unita_fornitore: a.unitaFornitore,
      fattore: a.fattore,
      attivo: 1,
    };
    const c = await tx.getOptional('SELECT id FROM codici_fornitore WHERE id = ?', [idCorr]);
    if (c) await aggiorna(tx, 'codici_fornitore', idCorr, utenteId, dati);
    else await inserisci(tx, 'codici_fornitore', utenteId, { id: idCorr, ...dati });
    return articoloId;
  });
}

/** DDT abbinati alla fattura (Fase 3d): i documenti e come cambiano le loro righe. */
export interface DdtDaAbbinare {
  documenti: string[];
  abbinamento: AbbinamentoDdt;
  /** unità di uscita dell'articolo di ogni riga dei DDT (le quantità della fattura sono in unità di uscita) */
  unitaUscita: Map<string, string>;
}

/**
 * Carica la fattura: un documento «carico da fattura» per ogni data di arrivo, con le righe di merce
 * al centesimo; segna il tipo e l'articolo di ogni riga della fattura; la fattura diventa «caricata».
 * Fase 3d: i DDT abbinati si collegano alla fattura e le loro righe prendono quantità e valore della
 * fattura (vale la fattura); il server ricalcola lo speso dei giorni passati.
 */
export async function caricaFattura(
  fattura: { id: string; struttura_id: string; numero: string; data: string; fornitore: string },
  piano: PianoCarico,
  tipi: { rigaId: string; tipo: TipoRiga; articoloId: string | null; confronto?: Record<string, Valore> }[],
  utenteId: string,
  ddt: DdtDaAbbinare | null = null,
): Promise<string[]> {
  if (piano.errori.length) throw new Error(piano.errori.join(' '));
  if (!piano.differenza.eq(0)) throw new Error('Il carico non torna al centesimo con l\'imponibile della fattura.');
  const ids: string[] = [];
  await db.writeTransaction(async (tx) => {
    const stato = await tx.getOptional<{ stato: string }>('SELECT stato FROM fatture WHERE id = ?', [fattura.id]);
    if (stato?.stato !== 'da_caricare') throw new Error('La fattura non è più «da caricare».');
    for (const t of tipi) {
      // Fase 3c: il confronto con il prezzo di riferimento fatto al carico resta sulla riga
      const coperta = t.tipo === 'merce' ? ddt?.abbinamento.coperte.get(t.rigaId) : undefined;
      await aggiorna(tx, 'righe_fattura', t.rigaId, utenteId, {
        tipo_riga: t.tipo, articolo_id: t.tipo === 'merce' ? t.articoloId : null, ...(t.tipo === 'merce' ? t.confronto : {}),
        // Fase 3d: quantità dei DDT e anomalia «quantità diversa» (per l'economo)
        quantita_ddt: coperta ? coperta.quantitaDdt.toFixed() : null,
        anomalia_quantita: coperta?.anomalia ? 1 : 0,
      });
    }
    if (ddt) {
      for (const docId of ddt.documenti) {
        const d = await tx.getOptional<{ fattura_id: string | null }>('SELECT fattura_id FROM documenti WHERE id = ?', [docId]);
        if (d?.fattura_id && d.fattura_id !== fattura.id) throw new Error('Un DDT scelto è già abbinato a un\'altra fattura.');
        await aggiorna(tx, 'documenti', docId, utenteId, { fattura_id: fattura.id });
      }
      for (const c of ddt.abbinamento.coperte.values()) {
        for (const r of c.righe) {
          // vale la fattura: quantità (in unità di uscita) e valore; una consegna tolta del tutto si annulla
          const zero = Number(r.quantita) === 0;
          await aggiorna(tx, 'righe_documento', r.id, utenteId, zero
            ? { annullata: 1, riga_fattura_id: r.rigaFatturaId }
            : { quantita: r.quantita, unita: ddt.unitaUscita.get(r.id) ?? null, importo: r.importo, riga_fattura_id: r.rigaFatturaId });
        }
      }
    }
    for (const d of piano.documenti) {
      const id = crypto.randomUUID();
      await inserisci(tx, 'documenti', utenteId, {
        id,
        struttura_id: fattura.struttura_id,
        tipo: 'carico_fattura',
        data: d.data,
        reparto_id: null,
        consegnato_da: null,
        ricevuto_da: null,
        note: `Fattura ${fattura.numero} del ${fattura.data.split('-').reverse().join('/')} · ${fattura.fornitore}`,
        annullato: 0,
        fattura_id: fattura.id,
      });
      for (const r of d.righe) {
        await inserisci(tx, 'righe_documento', utenteId, {
          id: crypto.randomUUID(),
          documento_id: id,
          struttura_id: fattura.struttura_id,
          articolo_id: r.articoloId,
          quantita: r.quantita,
          unita: r.unita,
          importo: r.importo,
          riga_fattura_id: r.rigaFatturaId, // Fase 3e: le note di credito ritrovano il lotto della riga
          destinazione: null,
          scadenza: null,
          lotto: null,
          annullata: 0,
        });
      }
      ids.push(id);
    }
    await aggiorna(tx, 'fatture', fattura.id, utenteId, { stato: 'caricata', documento_id: ids[0] ?? null });
  });
  return ids;
}
