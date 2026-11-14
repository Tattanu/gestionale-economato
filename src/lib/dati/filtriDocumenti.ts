// Filtri sul contenuto dei documenti di magazzino, usati dall'elenco Magazzino e dai
// collegamenti del Report («vedi i documenti che hanno prodotto questo dato»).
// Viaggiano nell'indirizzo della pagina: ?dest=colazione,pranzo&reparto=…&categoria=…&articolo=…&provv=1

export const NESSUNA = 'nessuna'; // destinazione vuota = speso non attribuito
export const SCARICO_DIRETTO = 'diretto'; // «reparto» degli scarichi di materiale di consumo

export interface CriteriRiga {
  articolo: string | null;
  destinazioni: string[] | null;
  categoria: string | null;
  provvisorio: boolean;
}

export interface RigaFiltrabile {
  tipo: string;
  articolo_id: string;
  categoria_id: string | null;
  destinazione: string | null;
  importo: string | null;
  vimporto: string | null;
  provvisorio: number | null;
  /** reso al fornitore (Fase 3f): costo uscito − valore riconosciuto, che va sulle perdite */
  perdita?: string | null;
}

/** Destinazione che conta per il report: il reso va sulle perdite solo per la sua differenza. */
export function destinazioneRiga(r: RigaFiltrabile): string | null {
  if (r.tipo === 'reso_fornitore') return r.perdita && Number(r.perdita) !== 0 ? 'perdite' : null;
  return r.destinazione;
}

/** Valore della riga per il report (il reso: solo la differenza sulle perdite). */
export function valoreReport(r: RigaFiltrabile): string | null {
  if (r.tipo === 'reso_fornitore') return r.perdita ?? null;
  return r.importo ?? r.vimporto;
}

export function criteriDaParametri(p: URLSearchParams): CriteriRiga {
  const dest = p.get('dest');
  return {
    articolo: p.get('articolo'),
    destinazioni: dest ? dest.split(',').filter(Boolean) : null,
    categoria: p.get('categoria'),
    provvisorio: p.get('provv') === '1',
  };
}

export function criteriAttivi(c: CriteriRiga): boolean {
  return Boolean(c.articolo || c.destinazioni?.length || c.categoria || c.provvisorio);
}

const CARICHI = new Set(['carico_manuale', 'giacenza_iniziale', 'carico_fattura', 'carico_ddt']);

export function rigaCorrisponde(r: RigaFiltrabile, c: CriteriRiga): boolean {
  if (c.articolo && r.articolo_id !== c.articolo) return false;
  if (c.categoria && r.categoria_id !== c.categoria) return false;
  if (c.destinazioni?.length) {
    const nessuna = c.destinazioni.includes(NESSUNA) && r.tipo === 'spostamento' && !r.destinazione;
    const dest = destinazioneRiga(r);
    if (!nessuna && !(dest && c.destinazioni.includes(dest))) return false;
  }
  // valore provvisorio: uscite non ancora valorizzate dal server, o valorizzate a stima (oltre la giacenza)
  if (c.provvisorio && (CARICHI.has(r.tipo) || (r.vimporto && !r.provvisorio))) return false;
  return true;
}

/** Il «reparto» di un documento per il filtro: il reparto dello spostamento o lo scarico diretto. */
export function repartoCorrisponde(doc: { tipo: string; reparto_id: string | null }, reparto: string | null): boolean {
  if (!reparto) return true;
  return reparto === SCARICO_DIRETTO ? doc.tipo === 'scarico_consumo' : doc.reparto_id === reparto;
}

/** Indirizzo dell'elenco Magazzino con i filtri indicati. */
export function linkDocumenti(f: { dal: string; al: string; tipo?: string; dest?: string[]; reparto?: string; categoria?: string; articolo?: string; provv?: boolean }): string {
  const p = new URLSearchParams({ dal: f.dal, al: f.al });
  if (f.tipo) p.set('tipo', f.tipo);
  if (f.dest?.length) p.set('dest', f.dest.join(','));
  if (f.reparto) p.set('reparto', f.reparto);
  if (f.categoria) p.set('categoria', f.categoria);
  if (f.articolo) p.set('articolo', f.articolo);
  if (f.provv) p.set('provv', '1');
  return `/magazzino?${p.toString()}`;
}
