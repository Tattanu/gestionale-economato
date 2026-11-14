import { Big, daDatabase } from '../decimale';

// Giacenza mostrata sulle righe di un documento di magazzino (decisione 14/10/2026):
// «attuale» = giacenza di oggi del magazzino centrale senza questo documento;
// «dopo» = dopo le righe del documento fino a questa (più righe dello stesso articolo si sommano).
// Un valore negativo è consentito (D1): la pagina lo mostra in rosso.

export interface RigaPerGiacenza {
  id: string;
  articolo_id: string;
  /** quantità in unità di uscita digitata ora */
  quantitaUscita: Big | null;
  annullata: boolean;
  /** quantità in unità di uscita già salvata (inclusa nella giacenza del server se il documento è sincronizzato) */
  qSalvata?: string | null;
}

export interface GiacenzaRiga {
  attuale: Big;
  dopo: Big;
}

/**
 * @param giacenzaServer giacenza per articolo calcolata dal server
 * @param carico true per carichi e giacenza iniziale (la merce entra), false per le uscite
 * @param incluso true se il server ha già contato questo documento nella giacenza
 */
export function giacenzePerRiga(
  righe: RigaPerGiacenza[],
  giacenzaServer: Map<string, Big>,
  carico: boolean,
  incluso: boolean,
): Map<string, GiacenzaRiga> {
  const segno = carico ? 1 : -1;
  const attuale = new Map<string, Big>();
  for (const r of righe) {
    if (!attuale.has(r.articolo_id)) attuale.set(r.articolo_id, giacenzaServer.get(r.articolo_id) ?? new Big(0));
    const salvata = incluso ? daDatabase(r.qSalvata ?? null) : null;
    if (salvata) attuale.set(r.articolo_id, attuale.get(r.articolo_id)!.minus(salvata.times(segno)));
  }
  const movimento = new Map<string, Big>();
  const esito = new Map<string, GiacenzaRiga>();
  for (const r of righe) {
    const prima = attuale.get(r.articolo_id)!;
    const somma = (movimento.get(r.articolo_id) ?? new Big(0)).plus(r.annullata ? 0 : (r.quantitaUscita ?? 0));
    movimento.set(r.articolo_id, somma);
    esito.set(r.id, { attuale: prima, dopo: prima.plus(somma.times(segno)) });
  }
  return esito;
}
