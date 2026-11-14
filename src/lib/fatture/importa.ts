import type { Transaction } from '@powersync/web';
import { db } from '../powersync/db';
import { base64, improntaFattura, leggiFile, type FileFattura, type FileScartato } from './file';
import type { FatturaLetta } from './fatturapa';
import { idFornitore, motivoDoppione, proponiSigla, type FatturaEsistente } from './fornitori';

// Import delle fatture: preparazione (lettura, doppioni, fornitori nuovi) e
// salvataggio nel database locale. Come ogni scrittura, parte dal dispositivo
// e sale nel cloud appena c'è rete.

export interface ElementoImport {
  chiave: string;
  file: FileFattura;
  fattura: FatturaLetta;
  impronta: string;
  fornitoreId: string;
  /** il fornitore non è ancora in anagrafica: va creato con la sua sigla */
  fornitoreNuovo: boolean;
  /** motivo per cui la fattura è bloccata (null = si può importare) */
  doppione: string | null;
}

export interface FornitoreNuovo {
  id: string;
  idFiscale: string;
  codiceFiscale: string | null;
  ragioneSociale: string;
  siglaProposta: string;
  /** la sigla naturale (prime 3 lettere) era già di un altro fornitore */
  siglaBaseUsata: string | null;
}

export interface Preparazione {
  elementi: ElementoImport[];
  scartati: FileScartato[];
  fornitoriNuovi: FornitoreNuovo[];
  /** sigle già usate in anagrafica (per controllare quelle scritte a mano) */
  sigleUsate: string[];
}

export async function preparaImport(files: { nome: string; contenuto: Uint8Array }[]): Promise<Preparazione> {
  const letti: FileFattura[] = [];
  const scartati: FileScartato[] = [];
  for (const f of files) {
    const r = await leggiFile(f.nome, f.contenuto);
    letti.push(...r.letti);
    scartati.push(...r.scartati);
  }

  const fornitoriNoti = await db.getAll<{ id: string; sigla: string }>('SELECT id, sigla FROM fornitori');
  const noti = new Set(fornitoriNoti.map((f) => f.id));
  const sigleUsate = fornitoriNoti.map((f) => f.sigla);

  const elementi: ElementoImport[] = [];
  for (const file of letti) {
    for (const fattura of file.fatture) {
      const fornitoreId = await idFornitore(fattura.fornitore.idFiscale);
      elementi.push({
        chiave: `${file.nome}#${fattura.indice}`,
        file,
        fattura,
        impronta: improntaFattura(file, fattura.indice),
        fornitoreId,
        fornitoreNuovo: !noti.has(fornitoreId),
        doppione: null,
      });
    }
  }

  // doppioni: con le fatture già sul dispositivo e tra quelle scelte insieme
  const esistenti = elementi.length
    ? await db.getAll<FatturaEsistente & { nome: string | null }>(
        `SELECT f.impronta, f.fornitore_id, f.numero, f.data, f.totale, f.stato, s.nome AS nome
           FROM fatture f LEFT JOIN strutture s ON s.id = f.struttura_id
          WHERE f.impronta IN (${elementi.map(() => '?').join(',')}) OR f.fornitore_id IN (${elementi.map(() => '?').join(',')})`,
        [...elementi.map((e) => e.impronta), ...elementi.map((e) => e.fornitoreId)],
      )
    : [];
  const accettati: (FatturaEsistente & { nomeFile: string })[] = [];
  for (const e of elementi) {
    const dati = { impronta: e.impronta, fornitore_id: e.fornitoreId, numero: e.fattura.numero, data: e.fattura.data, totale: e.fattura.totale };
    const giaPresente = esistenti.filter((x) => motivoDoppione(dati, [x]));
    if (giaPresente.length) {
      const dove = giaPresente[0].nome ? ` (struttura ${giaPresente[0].nome})` : '';
      e.doppione = `Già importata: ${motivoDoppione(dati, giaPresente)}${dove}.`;
      continue;
    }
    const tra = accettati.find((x) => motivoDoppione(dati, [x]));
    if (tra) {
      e.doppione = `Doppione di «${tra.nomeFile}», scelto insieme: ${motivoDoppione(dati, [tra])}.`;
      continue;
    }
    accettati.push({ ...dati, stato: 'da_caricare', nomeFile: e.file.nome });
  }

  // fornitori nuovi (una volta sola ciascuno), con la sigla proposta libera
  const fornitoriNuovi: FornitoreNuovo[] = [];
  const occupate = [...sigleUsate];
  for (const e of elementi) {
    if (!e.fornitoreNuovo || e.doppione || fornitoriNuovi.some((f) => f.id === e.fornitoreId)) continue;
    const p = proponiSigla(e.fattura.fornitore.ragioneSociale, occupate);
    occupate.push(p.proposta);
    fornitoriNuovi.push({
      id: e.fornitoreId,
      idFiscale: e.fattura.fornitore.idFiscale,
      codiceFiscale: e.fattura.fornitore.codiceFiscale,
      ragioneSociale: e.fattura.fornitore.ragioneSociale,
      siglaProposta: p.proposta,
      siglaBaseUsata: p.giaUsata ? p.base : null,
    });
  }
  return { elementi, scartati, fornitoriNuovi, sigleUsate };
}

type Valore = string | number | null;

async function inserisciTx(tx: Transaction, tabella: string, utenteId: string, dati: Record<string, Valore>) {
  const adesso = new Date().toISOString();
  const riga: Record<string, Valore> = { ...dati, creato_il: adesso, creato_da: utenteId, modificato_il: adesso, modificato_da: utenteId };
  const colonne = Object.keys(riga);
  await tx.execute(
    `INSERT INTO ${tabella} (${colonne.join(', ')}) VALUES (${colonne.map(() => '?').join(', ')})`,
    colonne.map((c) => riga[c]),
  );
}

/**
 * Salva le fatture scelte (non doppie) e i fornitori nuovi con la sigla confermata.
 * Una transazione per file: fornitore, archivio del file, fatture e righe arrivano insieme.
 * Restituisce gli id delle fatture create.
 */
export async function salvaImport(
  strutturaId: string,
  utenteId: string,
  elementi: ElementoImport[],
  fornitoriNuovi: (FornitoreNuovo & { sigla: string })[],
): Promise<string[]> {
  const creati = new Set<string>();
  const ids: string[] = [];
  const perFile = new Map<FileFattura, ElementoImport[]>();
  for (const e of elementi.filter((x) => !x.doppione)) perFile.set(e.file, [...(perFile.get(e.file) ?? []), e]);

  for (const [file, gruppo] of perFile) {
    await db.writeTransaction(async (tx) => {
      for (const e of gruppo) {
        const nuovo = fornitoriNuovi.find((f) => f.id === e.fornitoreId);
        if (nuovo && !creati.has(nuovo.id)) {
          const gia = await tx.getOptional('SELECT id FROM fornitori WHERE id = ?', [nuovo.id]);
          if (!gia) {
            await inserisciTx(tx, 'fornitori', utenteId, {
              id: nuovo.id,
              id_fiscale: nuovo.idFiscale,
              codice_fiscale: nuovo.codiceFiscale,
              ragione_sociale: nuovo.ragioneSociale,
              sigla: nuovo.sigla.trim().toUpperCase(),
              attivo: 1,
            });
          }
          creati.add(nuovo.id);
        }
      }
      const fileId = crypto.randomUUID();
      await inserisciTx(tx, 'fatture_file', utenteId, {
        id: fileId,
        struttura_id: strutturaId,
        nome_file: file.nome,
        formato: file.formato,
        impronta: file.impronta,
        contenuto_base64: base64(file.originale),
      });
      for (const e of gruppo) {
        const f = e.fattura;
        const id = crypto.randomUUID();
        await inserisciTx(tx, 'fatture', utenteId, {
          id,
          struttura_id: strutturaId,
          fornitore_id: e.fornitoreId,
          tipo_documento: f.tipoDocumento,
          numero: f.numero,
          data: f.data,
          divisa: f.divisa,
          imponibile: f.imponibile,
          imposta: f.imposta,
          totale: f.totale,
          riepilogo_iva: JSON.stringify(f.riepiloghi),
          ddt: JSON.stringify(f.ddt),
          fatture_collegate: JSON.stringify(f.collegate),
          causale: f.causale,
          impronta: e.impronta,
          nome_file: file.nome,
          file_id: fileId,
          avvisi: JSON.stringify(f.avvisi),
          stato: 'da_caricare',
        });
        for (const r of f.righe) {
          await inserisciTx(tx, 'righe_fattura', utenteId, {
            id: crypto.randomUUID(),
            fattura_id: id,
            struttura_id: strutturaId,
            numero_linea: r.numeroLinea,
            tipo_cessione: r.tipoCessione,
            codice: r.codice,
            codici: JSON.stringify(r.codici),
            descrizione: r.descrizione,
            quantita: r.quantita,
            unita_misura: r.unitaMisura,
            prezzo_unitario: r.prezzoUnitario,
            sconti: JSON.stringify(r.sconti),
            prezzo_totale: r.prezzoTotale,
            aliquota_iva: r.aliquotaIva,
            natura: r.natura,
            ddt_numero: r.ddt?.numero ?? null,
            ddt_data: r.ddt?.data || null,
          });
        }
        ids.push(id);
      }
    });
  }
  return ids;
}
