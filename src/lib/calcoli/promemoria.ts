import { abbina, propostaTipoRiga, type ArticoloBase, type Corrispondenza, type RigaPerCarico } from '../fatture/carico';
import { aggiungiGiorni, giorni, type RigaStagione } from '../dati/report';

// Pagina principale guidata (16/10/2026): promemoria e passi dei percorsi, calcolati sul dispositivo
// con i dati sincronizzati. Funzioni pure, provate con i test unitari.

/** Stagione in corso o, se chiusa, l'ultima di quest'anno (null se non c'è). */
export function stagioneAttuale(stagioni: RigaStagione[], struttura: string, oggi: string): RigaStagione | null {
  const anno = Number(oggi.slice(0, 4));
  const mie = stagioni.filter((s) => s.struttura_id === struttura && s.anno === anno);
  return mie.find((s) => s.apertura <= oggi && s.chiusura >= oggi) ?? mie.find((s) => s.apertura <= oggi) ?? null;
}

/** Giorni di stagione fino a ieri (o alla chiusura) senza presenze inserite. */
export function presenzeMancanti(stagione: RigaStagione | null, dateInserite: Iterable<string>, oggi: string): string[] {
  if (!stagione) return [];
  const ieri = aggiungiGiorni(oggi, -1);
  const fine = stagione.chiusura < ieri ? stagione.chiusura : ieri;
  if (fine < stagione.apertura) return [];
  const fatte = new Set(dateInserite);
  return giorni(stagione.apertura, fine).filter((g) => !fatte.has(g));
}

export type AvvisoPresenze = 'ogni_giorno' | 'se_speso' | 'nessuno';

/** Budget attivo su un tipo di presenza nuovo, con l'avviso scelto dall'amministratore. */
export interface BudgetSuTipo {
  codice: string;
  tipo_presenza_id: string;
  avviso_presenze: AvvisoPresenze | string | null;
}

export interface MancantiTipo {
  tipo_presenza_id: string;
  giorni: string[];
}

const FORZA: Record<string, number> = { nessuno: 0, se_speso: 1, ogni_giorno: 2 };

/**
 * Giorni senza presenze dei tipi nuovi (decisione 19/10/2026), fino a ieri nella stagione:
 * «ogni_giorno» = nessun numero inserito quel giorno (zero inserito va bene);
 * «se_speso» = speso sul budget quel giorno ma numero mancante o zero; «nessuno» = mai.
 * Con più budget sullo stesso tipo vale l'avviso più severo; per «se_speso» conta lo speso di ognuno.
 */
export function altrePresenzeMancanti(
  stagione: RigaStagione | null,
  budget: BudgetSuTipo[],
  inserite: { tipo_presenza_id: string; data: string; numero: number }[],
  spesoGiorni: { destinazione: string | null; data: string }[],
  oggi: string,
): MancantiTipo[] {
  if (!stagione) return [];
  const ieri = aggiungiGiorni(oggi, -1);
  const fine = stagione.chiusura < ieri ? stagione.chiusura : ieri;
  if (fine < stagione.apertura) return [];
  const periodo = giorni(stagione.apertura, fine);
  const tipi = new Map<string, BudgetSuTipo[]>();
  for (const b of budget) tipi.set(b.tipo_presenza_id, [...(tipi.get(b.tipo_presenza_id) ?? []), b]);
  const out: MancantiTipo[] = [];
  for (const [tipo, suoi] of tipi) {
    const avviso = suoi.reduce((m, b) => ((FORZA[b.avviso_presenze ?? ''] ?? 0) > (FORZA[m] ?? 0) ? (b.avviso_presenze as string) : m), 'nessuno');
    if (avviso === 'nessuno') continue;
    const numeri = new Map(inserite.filter((x) => x.tipo_presenza_id === tipo).map((x) => [x.data, Number(x.numero) || 0]));
    let mancano: string[];
    if (avviso === 'ogni_giorno') mancano = periodo.filter((g) => !numeri.has(g));
    else {
      const codici = new Set(suoi.map((b) => b.codice));
      const conSpeso = new Set(spesoGiorni.filter((s) => s.destinazione && codici.has(s.destinazione)).map((s) => s.data));
      mancano = periodo.filter((g) => conSpeso.has(g) && !numeri.get(g));
    }
    if (mancano.length) out.push({ tipo_presenza_id: tipo, giorni: mancano });
  }
  return out;
}

export interface StatoFattura {
  /** righe proposte come merce */
  merce: number;
  /** righe di merce senza articolo abbinato (da abbinare o da creare) */
  daAbbinare: number;
}

/** Quante righe di una fattura da caricare sono ancora da abbinare (con le proposte automatiche, come nella pagina della fattura). */
export function statoFattura(
  righe: Pick<RigaPerCarico, 'codice' | 'descrizione' | 'unita_misura' | 'tipo_cessione' | 'prezzo_totale'>[],
  sigla: string,
  ricordati: Map<string, Corrispondenza>,
  articoliPerCodice: Map<string, ArticoloBase>,
): StatoFattura {
  let merce = 0;
  let daAbbinare = 0;
  for (const r of righe) {
    if (propostaTipoRiga(r) !== 'merce') continue;
    merce++;
    if (abbina(r, sigla, ricordati, articoliPerCodice).stato !== 'abbinata') daAbbinare++;
  }
  return { merce, daAbbinare };
}

export interface Passo {
  chiave: string;
  titolo: string;
  fatto: boolean;
  /** spiegazione breve (cosa manca o cosa è stato fatto) */
  dettaglio: string;
  /** dove si fa */
  link?: string;
  /** chi può farlo, se non chiunque lavori nella struttura */
  chi?: string;
}

export interface DatiAvvio {
  stagione: RigaStagione | null;
  importiBudget: number;
  reparti: number;
  giacenzeIniziali: number;
  presenzeMancanti: number;
  spostamenti: number;
}

/** Percorso «Avvio della stagione»: ogni passo si spunta da solo quando i dati ci sono. */
export function passiAvvioStagione(d: DatiAvvio): Passo[] {
  return [
    {
      chiave: 'stagione', titolo: 'Date di stagione e budget', chi: 'amministratore',
      fatto: Boolean(d.stagione) && d.importiBudget > 0,
      dettaglio: !d.stagione ? 'Manca la stagione di quest\'anno: la inserisce l\'amministratore.'
        : d.importiBudget === 0 ? 'Mancano gli importi unitari del budget: li inserisce l\'amministratore.'
        : 'Stagione e importi del budget inseriti.',
      link: '/budget',
    },
    {
      chiave: 'reparti', titolo: 'Reparti della struttura', chi: 'economo',
      fatto: d.reparti > 0,
      dettaglio: d.reparti > 0 ? `${d.reparti} ${d.reparti === 1 ? 'reparto' : 'reparti'}.` : 'Nessun reparto: crea i reparti che ricevono la merce.',
      link: '/reparti',
    },
    {
      chiave: 'giacenza', titolo: 'Giacenza iniziale',
      fatto: d.giacenzeIniziali > 0,
      dettaglio: d.giacenzeIniziali > 0 ? 'Rimanenze di inizio stagione caricate.' : 'Carica le rimanenze di inizio stagione, con il loro costo.',
      link: '/magazzino/nuovo/giacenza_iniziale',
    },
    {
      chiave: 'presenze', titolo: 'Presenze dal primo giorno',
      fatto: Boolean(d.stagione) && d.presenzeMancanti === 0,
      dettaglio: !d.stagione ? 'Servono le date di stagione.' : d.presenzeMancanti === 0 ? 'Tutti i giorni fino a ieri hanno le presenze.'
        : `${d.presenzeMancanti} ${d.presenzeMancanti === 1 ? 'giorno' : 'giorni'} senza presenze.`,
      link: '/presenze',
    },
    {
      chiave: 'spostamenti', titolo: 'Prime uscite verso i reparti',
      fatto: d.spostamenti > 0,
      dettaglio: d.spostamenti > 0 ? 'Uscite registrate.' : 'Registra la merce che esce verso i reparti con un documento di spostamento.',
      link: '/magazzino/nuovo/spostamento',
    },
  ];
}

/** Il primo passo non fatto (quello da cui ripartire), o null se è tutto fatto. */
export function prossimoPasso(passi: Passo[]): Passo | null {
  return passi.find((p) => !p.fatto) ?? null;
}
