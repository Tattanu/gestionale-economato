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
  /** passo consigliato ma non obbligatorio: non blocca il percorso */
  facoltativo?: boolean;
}

export interface DatiAvvio {
  stagione: RigaStagione | null;
  importiBudget: number;
  reparti: number;
  giacenzeIniziali: number;
  /** la struttura ha carichi degli anni passati: la merce rimasta prosegue, non si riscrive (12/12/2026) */
  merceAnniPassati: boolean;
  /** inventario del magazzino chiuso quest'anno */
  inventarioAnno: boolean;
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
    d.merceAnniPassati && d.giacenzeIniziali === 0 ? {
      chiave: 'giacenza', titolo: 'Inventario di apertura', facoltativo: true,
      fatto: d.inventarioAnno,
      dettaglio: d.inventarioAnno ? 'Inventario del magazzino chiuso quest\'anno.'
        : 'La merce rimasta dalla stagione scorsa è già in giacenza, con i suoi costi: conta il magazzino e correggi le differenze.',
      link: '/magazzino/nuovo/inventario',
    } : {
      chiave: 'giacenza', titolo: 'Giacenza iniziale',
      fatto: d.giacenzeIniziali > 0,
      dettaglio: d.giacenzeIniziali > 0 ? 'Merce già in magazzino caricata.' : 'Prima volta con il programma: carica la merce già in magazzino, con il suo costo.',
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
  return passi.find((p) => !p.fatto && !p.facoltativo) ?? null;
}

// Percorsi per momento della stagione (scelta dell'utente del 06/12/2026): ogni giorno, fine mese, chiusura della
// stagione. Come l'avvio: passi che si spuntano da soli quando i dati ci sono.

const quanti = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`;

export interface DatiGiornata {
  /** mancano le presenze di ieri (ieri dentro la stagione) */
  ieriMancante: boolean;
  fatture: number;
  spostamentiOggi: number;
  senzaDestinazione: number;
  linkSenzaDestinazione: string;
}

/** Percorso «Ogni giorno». */
export function passiGiornata(d: DatiGiornata): Passo[] {
  return [
    {
      chiave: 'presenze-ieri', titolo: 'Presenze di ieri', fatto: !d.ieriMancante,
      dettaglio: d.ieriMancante ? 'Inserisci le presenze di ieri: senza, il budget del giorno non si calcola.' : 'Inserite.',
      link: '/presenze',
    },
    {
      chiave: 'fatture', titolo: 'Fatture arrivate caricate in magazzino', fatto: d.fatture === 0,
      dettaglio: d.fatture ? `${quanti(d.fatture, 'fattura', 'fatture')} da caricare.` : 'Nessuna fattura da caricare.',
      link: '/fatture',
    },
    {
      chiave: 'uscite', titolo: 'Uscite di oggi verso i reparti', fatto: d.spostamentiOggi > 0,
      dettaglio: d.spostamentiOggi ? `${quanti(d.spostamentiOggi, 'spostamento registrato', 'spostamenti registrati')} oggi.`
        : 'Registra la merce uscita oggi con un documento di spostamento.',
      link: '/magazzino/nuovo/spostamento',
    },
    {
      chiave: 'destinazioni', titolo: 'Speso con la sua destinazione', fatto: d.senzaDestinazione === 0,
      dettaglio: d.senzaDestinazione ? `${quanti(d.senzaDestinazione, 'riga', 'righe')} senza destinazione: non contano in nessun budget.`
        : 'Tutto lo speso ha la sua destinazione.',
      link: d.linkSenzaDestinazione,
    },
  ];
}

/**
 * Mese da chiudere: dal 25 del mese il mese in corso, fino al 10 il mese prima; negli altri giorni nessuno.
 * Restituisce primo e ultimo giorno del mese.
 */
export function meseDaChiudere(oggi: string): { mese: string; dal: string; al: string } | null {
  const giorno = Number(oggi.slice(8, 10));
  if (giorno > 10 && giorno < 25) return null;
  let anno = Number(oggi.slice(0, 4));
  let mese = Number(oggi.slice(5, 7));
  if (giorno <= 10) {
    mese -= 1;
    if (mese === 0) { mese = 12; anno -= 1; }
  }
  const mm = `${anno}-${String(mese).padStart(2, '0')}`;
  const ultimo = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  return { mese: mm, dal: `${mm}-01`, al: `${mm}-${String(ultimo).padStart(2, '0')}` };
}

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
/** «novembre 2026» da «2026-11». */
export function nomeMese(mese: string): string {
  return `${MESI[Number(mese.slice(5, 7)) - 1]} ${mese.slice(0, 4)}`;
}

export interface DatiMese {
  presenze: number;
  fatture: number;
  ddt: number;
  resi: number;
  senzaDestinazione: number;
  provvisori: number;
  link: { presenze: string; ddt: string; resi: string; senzaDestinazione: string; provvisori: string };
}

/** Percorso «Fine mese»: i conti del mese a posto prima di guardare il Report. */
export function passiFineMese(d: DatiMese): Passo[] {
  return [
    {
      chiave: 'presenze', titolo: 'Presenze di tutti i giorni del mese', fatto: d.presenze === 0,
      dettaglio: d.presenze ? `${quanti(d.presenze, 'giorno', 'giorni')} senza presenze.` : 'Complete.',
      link: d.link.presenze,
    },
    {
      chiave: 'fatture', titolo: 'Fatture del mese caricate', fatto: d.fatture === 0,
      dettaglio: d.fatture ? `${quanti(d.fatture, 'fattura', 'fatture')} del mese da caricare.` : 'Tutte caricate.',
      link: '/fatture',
    },
    {
      chiave: 'ddt', titolo: 'DDT del mese con la loro fattura', fatto: d.ddt === 0,
      dettaglio: d.ddt ? `${quanti(d.ddt, 'DDT', 'DDT')} ancora senza fattura: sollecitala al fornitore (va ricevuta entro la fine del mese successivo).`
        : 'Tutti i DDT hanno la fattura.',
      link: d.link.ddt,
    },
    {
      chiave: 'resi', titolo: 'Resi al fornitore con la nota di credito', fatto: d.resi === 0,
      dettaglio: d.resi ? `${quanti(d.resi, 'reso', 'resi')} ancora senza nota di credito: sollecitala.` : 'Tutti i resi hanno la nota.',
      link: d.link.resi,
    },
    {
      chiave: 'destinazioni', titolo: 'Speso del mese con la sua destinazione', fatto: d.senzaDestinazione === 0,
      dettaglio: d.senzaDestinazione ? `${quanti(d.senzaDestinazione, 'riga', 'righe')} senza destinazione.` : 'Tutto attribuito.',
      link: d.link.senzaDestinazione,
    },
    {
      chiave: 'provvisori', titolo: 'Nessun valore provvisorio', fatto: d.provvisori === 0,
      dettaglio: d.provvisori ? `${quanti(d.provvisori, 'uscita', 'uscite')} con valore provvisorio: carica la merce che manca.` : 'Tutti i valori sono definitivi.',
      link: d.link.provvisori,
    },
  ];
}

/** La chiusura della stagione si mostra da 14 giorni prima a 30 giorni dopo la data di chiusura. */
export function inChiusura(stagione: RigaStagione | null, oggi: string): boolean {
  return !!stagione && oggi >= aggiungiGiorni(stagione.chiusura, -14) && oggi <= aggiungiGiorni(stagione.chiusura, 30);
}

export interface DatiChiusura {
  stagione: RigaStagione;
  fatture: number;
  ddt: number;
  resi: number;
  /** data dell'ultimo inventario chiuso (del magazzino e di reparto) */
  ultimoInventario: string | null;
  ultimoInventarioReparto: string | null;
  /** null = nessun ricettario della stagione */
  ricettarioAperto: boolean | null;
  link: { ddt: string; resi: string };
}

/** Percorso «Chiusura della stagione». Gli inventari valgono se chiusi da 14 giorni prima della chiusura in poi. */
export function passiChiusura(d: DatiChiusura): Passo[] {
  const da = aggiungiGiorni(d.stagione.chiusura, -14);
  const passi: Passo[] = [
    {
      chiave: 'fatture', titolo: 'Tutte le fatture caricate', fatto: d.fatture === 0,
      dettaglio: d.fatture ? `${quanti(d.fatture, 'fattura', 'fatture')} da caricare.` : 'Tutte caricate.',
      link: '/fatture',
    },
    {
      chiave: 'ddt', titolo: 'Nessun DDT senza fattura', fatto: d.ddt === 0,
      dettaglio: d.ddt ? `${quanti(d.ddt, 'DDT', 'DDT')} senza fattura: sollecitala al fornitore.` : 'Tutti i DDT hanno la fattura.',
      link: d.link.ddt,
    },
    {
      chiave: 'resi', titolo: 'Nessun reso senza nota di credito', fatto: d.resi === 0,
      dettaglio: d.resi ? `${quanti(d.resi, 'reso', 'resi')} senza nota di credito: sollecitala.` : 'Tutti i resi hanno la nota.',
      link: d.link.resi,
    },
    {
      chiave: 'inventari-reparto', titolo: 'Inventari di reparto', facoltativo: true,
      fatto: !!d.ultimoInventarioReparto && d.ultimoInventarioReparto >= da,
      dettaglio: 'Facoltativi: la merce rimasta nei reparti, per il consumo reale della stagione.',
      link: '/magazzino/nuovo/inventario_reparto',
    },
    {
      chiave: 'inventario', titolo: 'Inventario finale del magazzino, chiuso', chi: 'economo',
      fatto: !!d.ultimoInventario && d.ultimoInventario >= da,
      dettaglio: d.ultimoInventario && d.ultimoInventario >= da ? 'Chiuso.' : 'Conta la merce rimasta; lo chiude l\'economo.',
      link: '/magazzino/nuovo/inventario',
    },
  ];
  if (d.ricettarioAperto !== null) {
    passi.push({
      chiave: 'ricettario', titolo: 'Ricettario della stagione chiuso', chi: 'economo', fatto: !d.ricettarioAperto,
      dettaglio: d.ricettarioAperto ? 'Da chiudere: chiuso resta in sola lettura (si può riaprire).' : 'Chiuso.',
      link: '/ricette',
    });
  }
  return passi;
}
