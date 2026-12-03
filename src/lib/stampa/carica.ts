import { db } from '../powersync/db';
import { daDatabase } from '../decimale';
import { TIPI_DOCUMENTO, type TipoDocumento } from '../dominio';
import type { DdtLetto, RiepilogoIva, Sconto } from '../fatture/fatturapa';
import { modelloFattura, modelloMagazzino, type DatiStruttura, type ModelloStampa } from './modello';

// Legge dal database del dispositivo ciò che serve per stampare (la versione salvata del documento).

const json = <T>(t: string | null | undefined, vuoto: T): T => {
  try {
    return (JSON.parse(t ?? '') as T) ?? vuoto;
  } catch {
    return vuoto;
  }
};

export async function datiStruttura(id: string): Promise<DatiStruttura> {
  const s = await db.getOptional<DatiStruttura>(
    `SELECT codice, nome, societa_ragione_sociale, societa_sede, societa_partita_iva, societa_codice_fiscale,
            telefono, email, pec, codice_sdi, indirizzo FROM strutture WHERE id = ?`,
    [id],
  );
  if (!s) throw new Error('Struttura del documento non trovata su questo dispositivo.');
  return s;
}

export async function modelloDocumentoMagazzino(id: string, opzioni: { conValori: boolean }): Promise<ModelloStampa> {
  const d = await db.getOptional<{
    struttura_id: string; tipo: TipoDocumento; numero: number | null; anno: number | null; data: string; reparto: string | null;
    consegnato_da: string | null; ricevuto_da: string | null; note: string | null; annullato: number; motivo_annullo: string | null;
    fattura_numero: string | null; fattura_data: string | null; fattura_fornitore: string | null;
    numero_ddt: string | null; ddt_fornitore: string | null;
    nota_numero: string | null; nota_data: string | null; motivo: string | null; indirizzo_destinatario: string | null;
    causale_trasporto: string | null; trasportatore: string | null; ritiro_il: string | null; colli: number | null;
    peso: string | null; aspetto_beni: string | null; porto: string | null;
  }>(
    `SELECT d.struttura_id, d.tipo, d.numero, d.anno, d.data, r.nome AS reparto, u.nome AS consegnato_da, d.ricevuto_da, d.note,
            d.annullato, d.motivo_annullo,
            f.numero AS fattura_numero, f.data AS fattura_data, fo.ragione_sociale AS fattura_fornitore,
            d.numero_ddt, fd.ragione_sociale AS ddt_fornitore,
            nc.numero AS nota_numero, nc.data AS nota_data, m.nome AS motivo, d.indirizzo_destinatario, d.causale_trasporto,
            d.trasportatore, d.ritiro_il, d.colli, d.peso, d.aspetto_beni, d.porto
       FROM documenti d LEFT JOIN reparti r ON r.id = d.reparto_id LEFT JOIN utenti u ON u.id = d.consegnato_da
            LEFT JOIN fatture f ON f.id = d.fattura_id LEFT JOIN fornitori fo ON fo.id = f.fornitore_id
            LEFT JOIN fornitori fd ON fd.id = d.fornitore_id
            LEFT JOIN fatture nc ON nc.id = d.nota_id LEFT JOIN motivi_distruzione m ON m.id = d.motivo_id
      WHERE d.id = ?`,
    [id],
  );
  if (!d) throw new Error('Documento non trovato su questo dispositivo.');
  const righe = await db.getAll<{
    codice: string; descrizione: string; quantita: string; unita: string; quantita_uscita: string | null; um_uscita: string;
    destinazione: string | null; importo: string | null; vimporto: string | null; vprovv: number | null; scadenza: string | null;
    lotto: string | null; annullata: number; valore_nota: string | null;
  }>(
    `SELECT a.codice, a.descrizione, rd.quantita, rd.unita, rd.quantita_uscita, a.um_uscita, rd.destinazione, rd.importo, rd.valore_nota,
            v.importo AS vimporto, v.provvisorio AS vprovv, rd.scadenza, rd.lotto, rd.annullata
       FROM righe_documento rd JOIN articoli a ON a.id = rd.articolo_id LEFT JOIN valorizzazioni v ON v.id = rd.id
      WHERE rd.documento_id = ? ORDER BY rd.creato_il, rd.id`,
    [id],
  );
  const carico = TIPI_DOCUMENTO[d.tipo]?.carico ?? false;
  return modelloMagazzino(
    {
      ...d,
      annullato: Boolean(d.annullato),
      fattura: d.fattura_numero ? { numero: d.fattura_numero, data: d.fattura_data ?? '', fornitore: d.fattura_fornitore ?? '' } : null,
      ddt: d.numero_ddt ? { numero: d.numero_ddt, fornitore: d.ddt_fornitore ?? '' } : null,
      reso: d.tipo === 'reso_fornitore'
        ? {
            fornitore: d.ddt_fornitore ?? '', indirizzo: d.indirizzo_destinatario,
            nota: d.nota_numero ? { numero: d.nota_numero, data: d.nota_data ?? '' } : null,
            causale: d.causale_trasporto, trasportatore: d.trasportatore, ritiro_il: d.ritiro_il, colli: d.colli, peso: d.peso,
            aspetto_beni: d.aspetto_beni, porto: d.porto,
          }
        : null,
      motivo: d.motivo,
    },
    righe.map((r) => ({
      ...r,
      // carichi: il valore scritto nel documento; scarichi: quello calcolato dal server;
      // reso: il valore della nota, altrimenti quello scritto, altrimenti il costo (Fase 3f)
      valore: carico ? r.importo : d.tipo === 'reso_fornitore' ? (r.valore_nota ?? r.importo ?? r.vimporto)
        // reso dal reparto (Fase 4a): il valore che rientra (per il server è speso negativo)
        : d.tipo === 'reso_reparto' ? (daDatabase(r.vimporto)?.abs().toFixed(2) ?? null) : r.vimporto,
      provvisorio: !carico && Boolean(r.vprovv),
      annullata: Boolean(r.annullata),
    })),
    await datiStruttura(d.struttura_id),
    {
      ...opzioni,
      nomiDestinazioni: Object.fromEntries(
        (await db.getAll<{ codice: string; nome: string }>('SELECT codice, nome FROM tipi_budget')).map((t) => [t.codice, t.nome]),
      ),
    },
  );
}

export async function modelloFatturaDaId(id: string): Promise<ModelloStampa> {
  const f = await db.getOptional<{
    struttura_id: string; tipo_documento: string; numero: string; data: string; imponibile: string; imposta: string; totale: string;
    riepilogo_iva: string; ddt: string; fatture_collegate: string; causale: string | null; nome_file: string; stato: string;
    motivo_annullo: string | null; avvisi: string; ragione_sociale: string | null; id_fiscale: string | null; codice_fiscale: string | null;
    sigla: string | null;
  }>(
    `SELECT f.*, fo.ragione_sociale, fo.id_fiscale, fo.codice_fiscale, fo.sigla
       FROM fatture f LEFT JOIN fornitori fo ON fo.id = f.fornitore_id WHERE f.id = ?`,
    [id],
  );
  if (!f) throw new Error('Fattura non trovata su questo dispositivo.');
  const righe = await db.getAll<{
    numero_linea: number; codice: string | null; descrizione: string; quantita: string | null; unita_misura: string | null;
    prezzo_unitario: string; sconti: string; prezzo_totale: string; aliquota_iva: string; natura: string | null; ddt_numero: string | null;
  }>('SELECT * FROM righe_fattura WHERE fattura_id = ? ORDER BY numero_linea', [id]);
  return modelloFattura(
    {
      ...f,
      riepilogo_iva: json<RiepilogoIva[]>(f.riepilogo_iva, []),
      ddt: json<DdtLetto[]>(f.ddt, []),
      collegate: json<{ numero: string; data: string | null }[]>(f.fatture_collegate, []),
      avvisi: json<string[]>(f.avvisi, []),
      fornitore: { ragione_sociale: f.ragione_sociale ?? '', id_fiscale: f.id_fiscale ?? '', codice_fiscale: f.codice_fiscale, sigla: f.sigla },
    },
    righe.map((r) => ({ ...r, sconti: json<Sconto[]>(r.sconti, []) })),
    await datiStruttura(f.struttura_id),
  );
}
