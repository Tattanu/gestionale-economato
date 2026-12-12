import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { report, statoForfait, type StatoForfait, type TipoBudget } from '../calcoli/budget';
import { altrePresenzeMancanti, presenzeMancanti, stagioneAttuale, statoFattura, type BudgetSuTipo, type StatoFattura } from '../calcoli/promemoria';
import type { ArticoloBase, Corrispondenza, RigaPerCarico } from '../fatture/carico';
import { ddtInRitardo } from '../fatture/ddt';
import { Big } from '../decimale';
import {
  SQL_DA_STIMARE, SQL_IMPORTI, SQL_PRESENZE, SQL_PRESENZE_ALTRE, SQL_SPESO, SQL_STAGIONI, SQL_TIPI, aggiungiGiorni, giorni, giorniReport,
  movimentiSpeso, stagioneConForfait, type RigaDaStimare, type RigaImporto, type RigaPresenze, type RigaPresenzeAltre, type RigaSpeso, type RigaStagione,
} from './report';

// Dati della pagina principale guidata (16/10/2026), per una o più strutture: promemoria,
// fatture da caricare, passi dell'avvio stagione, costo pasto di ieri e della stagione.
// Tutto dal database del dispositivo: funziona anche senza rete.

export interface FatturaDaCaricare {
  id: string;
  struttura_id: string;
  numero: string;
  data: string;
  fornitore: string;
  stato: StatoFattura;
}

export interface CostoPasto {
  speso: Big;
  budget: Big;
}

export interface QuadroStruttura {
  strutturaId: string;
  stagione: RigaStagione | null;
  /** periodo dei promemoria: stagione fino a ieri (o dal 1° gennaio) */
  dal: string;
  al: string;
  presenzeMancanti: string[];
  /** tipi di presenza nuovi con giorni mancanti, secondo l'avviso scelto sul budget (19/10/2026) */
  altreMancanti: { tipo_presenza_id: string; nome: string; giorni: string[] }[];
  fatture: FatturaDaCaricare[];
  /** Fase 3d: DDT senza fattura oltre la fine del mese successivo */
  ddtInRitardo: { id: string; numero_ddt: string; data: string; fornitore: string }[];
  /** Fase 3f: resi senza nota di credito oltre la fine del mese successivo, e note per merce resa da abbinare */
  resiInRitardo: { id: string; numero: number | null; anno: number | null; data: string; fornitore: string }[];
  noteResoDaAbbinare: { id: string; numero: string; data: string; fornitore: string }[];
  nonAttribuite: number;
  nonAttribuitoValore: Big;
  provvisori: number;
  importiBudget: number;
  reparti: number;
  giacenzeIniziali: number;
  /** carichi con data degli anni passati: il magazzino prosegue dalla stagione precedente */
  merceAnniPassati: boolean;
  spostamenti: number;
  ieri: CostoPasto | null;
  stagioneFinoAIeri: CostoPasto | null;
  /** Fase 4d: forfait di pre-apertura a oggi (null se la stagione non ce l'ha) */
  forfait: StatoForfait | null;
  // percorsi per momento della stagione (06/12/2026)
  /** tutti i DDT senza fattura e i resi senza nota, anche non ancora in ritardo */
  ddtAperti: { id: string; data: string }[];
  resiAperti: { id: string; data: string }[];
  /** date delle righe di speso senza destinazione e di quelle a valore provvisorio */
  dateSenzaDestinazione: string[];
  dateProvvisori: string[];
  spostamentiOggi: number;
  /** data dell'ultimo inventario chiuso, del magazzino e di reparto */
  ultimoInventario: string | null;
  ultimoInventarioReparto: string | null;
  /** ricettario dell'anno della stagione: aperto sì/no, null se non c'è */
  ricettarioAperto: boolean | null;
}

type RigaFatturaQ = Pick<RigaPerCarico, 'codice' | 'descrizione' | 'unita_misura' | 'tipo_cessione' | 'prezzo_totale'> & { fattura_id: string };

/** Quadro per struttura; pronto = false finché le letture non sono finite (niente avvisi sbagliati all'apertura). */
export function useQuadro(ids: string[], oggi: string): { quadri: QuadroStruttura[]; pronto: boolean } {
  const ieri = aggiungiGiorni(oggi, -1);
  const anno = oggi.slice(0, 4);
  const { data: stagioni, isLoading: c1 } = useQuery<RigaStagione>(SQL_STAGIONI);
  const { data: importi, isLoading: c2 } = useQuery<RigaImporto>(SQL_IMPORTI);
  const { data: tipiRighe, isLoading: c3 } = useQuery<TipoBudget & Partial<BudgetSuTipo> & { id: string }>(SQL_TIPI);
  // si legge dall'apertura più vecchia di quest'anno (o dal 1° gennaio)
  // Fase 4d: anche dall'inizio della pre-apertura, che viene prima dell'apertura (forfait)
  const dal = stagioni.filter((s) => String(s.anno) === anno).flatMap((s) => [s.apertura, s.preapertura_inizio ?? s.apertura]).sort()[0] ?? `${anno}-01-01`;
  const { data: presenze, isLoading: c4 } = useQuery<RigaPresenze>(SQL_PRESENZE, [dal, ieri]);
  const { data: presenzeAltre, isLoading: c12 } = useQuery<RigaPresenzeAltre>(SQL_PRESENZE_ALTRE, [dal, ieri]);
  const { data: tipiPresenza, isLoading: c13 } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM tipi_presenza WHERE attivo = 1');
  const { data: valorizzati, isLoading: c5 } = useQuery<RigaSpeso>(SQL_SPESO, [dal, oggi]);
  const { data: daStimare, isLoading: c6 } = useQuery<RigaDaStimare>(SQL_DA_STIMARE, [dal, oggi]);
  const { data: fatture, isLoading: c7 } = useQuery<Omit<FatturaDaCaricare, 'stato'> & { fornitore_id: string; sigla: string }>(
    `SELECT f.id, f.struttura_id, f.numero, f.data, f.fornitore_id, fo.ragione_sociale AS fornitore, fo.sigla
       FROM fatture f JOIN fornitori fo ON fo.id = f.fornitore_id
      WHERE f.stato = 'da_caricare' AND coalesce(f.tipo_nota, '') <> 'merce_resa' ORDER BY f.data, f.creato_il`,
  );
  const { data: righeFatture, isLoading: c8 } = useQuery<RigaFatturaQ>(
    `SELECT r.fattura_id, r.codice, r.descrizione, r.unita_misura, r.tipo_cessione, r.prezzo_totale
       FROM righe_fattura r JOIN fatture f ON f.id = r.fattura_id WHERE f.stato = 'da_caricare'`,
  );
  const { data: corr, isLoading: c9 } = useQuery<Corrispondenza & { fornitore_id: string; chiave: string }>(
    `SELECT c.fornitore_id, c.chiave, c.articolo_id, c.unita_fornitore, c.fattore FROM codici_fornitore c
      WHERE c.attivo = 1 AND c.fornitore_id IN (SELECT fornitore_id FROM fatture WHERE stato = 'da_caricare')`,
  );
  const { data: articoli, isLoading: c10 } = useQuery<ArticoloBase>(
    'SELECT id, codice, descrizione, um_acquisto, um_uscita, fattore_conversione FROM articoli',
  );
  const { data: conteggi, isLoading: c11 } = useQuery<{ struttura_id: string; cosa: string; n: number }>(
    `SELECT struttura_id, 'reparti' AS cosa, count(*) AS n FROM reparti WHERE attivo = 1 GROUP BY struttura_id
     UNION ALL
     SELECT struttura_id, tipo AS cosa, count(*) AS n FROM documenti
      WHERE annullato = 0 AND tipo IN ('giacenza_iniziale', 'spostamento') AND data >= ? GROUP BY struttura_id, tipo
     UNION ALL
     SELECT struttura_id, 'anni_passati' AS cosa, count(*) AS n FROM documenti
      WHERE annullato = 0 AND tipo IN ('giacenza_iniziale', 'carico_manuale', 'carico_fattura', 'carico_ddt') AND data < ? GROUP BY struttura_id`,
    [dal, `${anno}-01-01`],
  );

  const { data: ddtAperti, isLoading: c14 } = useQuery<{ id: string; struttura_id: string; numero_ddt: string; data: string; fornitore: string }>(
    `SELECT d.id, d.struttura_id, d.numero_ddt, d.data, fo.ragione_sociale AS fornitore
       FROM documenti d JOIN fornitori fo ON fo.id = d.fornitore_id
      WHERE d.tipo = 'carico_ddt' AND d.fattura_id IS NULL AND d.annullato = 0 ORDER BY d.data`,
  );

  const { data: resiAperti, isLoading: c15 } = useQuery<{ id: string; struttura_id: string; numero: number | null; anno: number | null; data: string; fornitore: string }>(
    `SELECT d.id, d.struttura_id, d.numero, d.anno, d.data, fo.ragione_sociale AS fornitore
       FROM documenti d JOIN fornitori fo ON fo.id = d.fornitore_id
      WHERE d.tipo = 'reso_fornitore' AND d.nota_id IS NULL AND d.annullato = 0 ORDER BY d.data`,
  );
  const { data: noteReso, isLoading: c16 } = useQuery<{ id: string; struttura_id: string; numero: string; data: string; fornitore: string }>(
    `SELECT f.id, f.struttura_id, f.numero, f.data, fo.ragione_sociale AS fornitore
       FROM fatture f JOIN fornitori fo ON fo.id = f.fornitore_id
      WHERE f.stato = 'da_caricare' AND f.tipo_nota = 'merce_resa' ORDER BY f.data`,
  );

  // percorsi per momento della stagione (06/12/2026)
  const { data: altri, isLoading: c17 } = useQuery<{ struttura_id: string; cosa: string; n: number; ultima: string | null }>(
    `SELECT struttura_id, 'oggi' AS cosa, count(*) AS n, NULL AS ultima FROM documenti
      WHERE annullato = 0 AND tipo = 'spostamento' AND data = ? GROUP BY struttura_id
     UNION ALL
     SELECT struttura_id, tipo AS cosa, count(*) AS n, max(data) AS ultima FROM documenti
      WHERE annullato = 0 AND stato = 'chiuso' AND tipo IN ('inventario', 'inventario_reparto') GROUP BY struttura_id, tipo`,
    [oggi],
  );
  const { data: ricettari, isLoading: c18 } = useQuery<{ struttura_id: string; anno: number; stato: string }>(
    'SELECT struttura_id, anno, stato FROM ricettari',
  );

  const pronto = ![c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14, c15, c16, c17, c18].some(Boolean);
  const chiaveIds = ids.join(',');
  const quadri = useMemo(() => {
    const tipi = tipiRighe as TipoBudget[];
    const speso = movimentiSpeso(valorizzati, daStimare);
    const perCodice = new Map(articoli.map((a) => [a.codice, a]));
    const nomiTipi = new Map(tipiPresenza.map((t) => [t.id, t.nome]));
    // budget attivi sui tipi nuovi (solo tipi attivi)
    const suTipi = tipiRighe.filter((t): t is typeof t & BudgetSuTipo => t.base === 'presenza' && !!t.tipo_presenza_id && nomiTipi.has(t.tipo_presenza_id));
    const conta = (s: string, cosa: string) => conteggi.find((c) => c.struttura_id === s && c.cosa === cosa)?.n ?? 0;
    return ids.map((id) => {
      const st = stagioneAttuale(stagioni, id, oggi);
      const inizio = st?.apertura ?? `${anno}-01-01`;
      const fine = st && st.chiusura < ieri ? st.chiusura : ieri;
      const spesoPeriodo = speso.filter((s) => s.struttura_id === id && s.data >= inizio && s.data <= oggi);
      const senzaDest = spesoPeriodo.filter((s) => !s.destinazione);
      const costo = (da: string, a: string): CostoPasto | null => {
        if (!st || a < da) return null;
        const cp = report(tipi, giorniReport(id, giorni(da, a), presenze, stagioni, importi, speso)).costoPasto;
        return { speso: cp.speso, budget: cp.budget };
      };
      const mieFatture = fatture
        .filter((f) => f.struttura_id === id)
        .map((f) => {
          const ricordati = new Map(corr.filter((c) => c.fornitore_id === f.fornitore_id).map((c) => [c.chiave, c]));
          const righe = righeFatture.filter((r) => r.fattura_id === f.id);
          return { id: f.id, struttura_id: f.struttura_id, numero: f.numero, data: f.data, fornitore: f.fornitore, stato: statoFattura(righe, f.sigla, ricordati, perCodice) };
        });
      return {
        strutturaId: id,
        stagione: st,
        dal: inizio,
        al: fine,
        presenzeMancanti: presenzeMancanti(st, presenze.filter((p) => p.struttura_id === id).map((p) => p.data), oggi),
        altreMancanti: altrePresenzeMancanti(
          st, suTipi, presenzeAltre.filter((p) => p.struttura_id === id), spesoPeriodo.filter((s) => !new Big(s.importo).eq(0)), oggi,
        ).map((m) => ({ ...m, nome: nomiTipi.get(m.tipo_presenza_id) ?? '' })),
        fatture: mieFatture,
        ddtInRitardo: ddtInRitardo(ddtAperti.filter((d) => d.struttura_id === id), oggi),
        // stesso termine dei DDT: la nota del reso entro la fine del mese successivo (27/10/2026)
        resiInRitardo: ddtInRitardo(resiAperti.filter((d) => d.struttura_id === id), oggi),
        noteResoDaAbbinare: noteReso.filter((n) => n.struttura_id === id),
        nonAttribuite: senzaDest.length,
        nonAttribuitoValore: senzaDest.reduce((t, s) => t.plus(s.importo), new Big(0)),
        provvisori: spesoPeriodo.filter((s) => s.provvisorio).length,
        importiBudget: st ? importi.filter((i) => i.stagione_id === st.id).length : 0,
        reparti: conta(id, 'reparti'),
        giacenzeIniziali: conta(id, 'giacenza_iniziale'),
        merceAnniPassati: conta(id, 'anni_passati') > 0,
        spostamenti: conta(id, 'spostamento'),
        ieri: st && st.apertura <= ieri && st.chiusura >= ieri ? costo(ieri, ieri) : null,
        stagioneFinoAIeri: st ? costo(st.apertura, fine) : null,
        forfait: (() => {
          const sf = stagioneConForfait(stagioni, id, oggi);
          return sf ? statoForfait(sf, speso.filter((s) => s.struttura_id === id), oggi) : null;
        })(),
        ddtAperti: ddtAperti.filter((d) => d.struttura_id === id),
        resiAperti: resiAperti.filter((d) => d.struttura_id === id),
        dateSenzaDestinazione: senzaDest.map((s) => s.data),
        dateProvvisori: spesoPeriodo.filter((s) => s.provvisorio).map((s) => s.data),
        spostamentiOggi: altri.find((a) => a.struttura_id === id && a.cosa === 'oggi')?.n ?? 0,
        ultimoInventario: altri.find((a) => a.struttura_id === id && a.cosa === 'inventario')?.ultima ?? null,
        ultimoInventarioReparto: altri.find((a) => a.struttura_id === id && a.cosa === 'inventario_reparto')?.ultima ?? null,
        ricettarioAperto: (() => {
          const r = st ? ricettari.find((x) => x.struttura_id === id && x.anno === st.anno) : undefined;
          return r ? r.stato === 'aperto' : null;
        })(),
      };
    });
  }, [chiaveIds, oggi, stagioni, importi, tipiRighe, presenze, presenzeAltre, tipiPresenza, ddtAperti, valorizzati, daStimare, fatture, righeFatture, corr, articoli, conteggi, resiAperti, noteReso, altri, ricettari]); // eslint-disable-line react-hooks/exhaustive-deps
  return { quadri, pronto };
}
