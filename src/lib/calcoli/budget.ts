import { Big } from '../decimale';

// Regole di budget (CLAUDE.md, "Budget"). Funzioni pure, senza database:
// le usano il report e i test T1–T4, T7, T10.

/** 'presenza' = un tipo di presenza nuovo (es. Infant), indicato da tipo_presenza_id (19/10/2026). */
export type Base = 'colazione' | 'pranzo' | 'cena' | 'ai' | 'totali' | 'forfait' | 'presenza';

export interface Presenze {
  colazione: number;
  pranzo: number;
  cena: number;
  ai: number;
  /** tipi di presenza nuovi: numero del giorno per id del tipo (mancante = 0). Non entrano nelle presenze totali. */
  altre?: Record<string, number>;
}

export interface TipoBudget {
  codice: string;
  nome: string;
  base: Base;
  nel_costo_pasto: boolean | number;
  tipo_presenza_id?: string | null;
}

/** Presenze per pasto dagli arrangiamenti (inserimento a mano). */
export function presenzeDaArrangiamenti(a: { bb: number; hb: number; fb: number; ai: number }): Presenze {
  return {
    colazione: a.bb + a.hb + a.fb + a.ai, // la colazione spetta a tutti
    pranzo: a.fb + a.ai,
    cena: a.hb + a.fb + a.ai,
    ai: a.ai,
  };
}

/** Presenze di riferimento per una base di calcolo. Totali = presenze a colazione. */
export function presenzeBase(p: Presenze, base: Base, tipoPresenza?: string | null): number {
  switch (base) {
    case 'colazione':
    case 'totali':
      return p.colazione;
    case 'pranzo':
      return p.pranzo;
    case 'cena':
      return p.cena;
    case 'ai':
      return p.ai;
    case 'presenza':
      return (tipoPresenza && p.altre?.[tipoPresenza]) || 0;
    case 'forfait':
      return 0;
  }
}

/** Presenze di riferimento di un tipo di budget. */
export function presenzeTipo(p: Presenze, tipo: TipoBudget): number {
  return presenzeBase(p, tipo.base, tipo.tipo_presenza_id);
}

/** Nel costo pasto: mai i budget sui tipi di presenza nuovi (decisione 19/10/2026). */
export function nelCostoPasto(tipo: TipoBudget): boolean {
  return Boolean(tipo.nel_costo_pasto) && tipo.base !== 'presenza';
}

/** Budget del giorno di un tipo: presenze della sua base × importo unitario. Il forfait non va a presenza. */
export function budgetTipo(p: Presenze, tipo: TipoBudget, importoUnitario: string | Big | null | undefined): Big {
  if (tipo.base === 'forfait' || importoUnitario === null || importoUnitario === undefined) return new Big(0);
  return new Big(importoUnitario).times(presenzeTipo(p, tipo)).round(2, Big.roundHalfUp);
}

export interface RigaReport {
  codice: string;
  nome: string;
  nelCostoPasto: boolean;
  presenze: number;
  budget: Big;
  speso: Big;
  /** € effettivi per presenza (null se 0 presenze) */
  perPresenza: Big | null;
  /** € di budget per presenza (null se 0 presenze) */
  budgetPerPresenza: Big | null;
  scostamento: Big;
  /** scostamento % sul budget (null se budget 0) */
  scostamentoPct: Big | null;
}

export interface GiornoReport {
  /** presenze del giorno */
  presenze: Presenze;
  /** importi unitari validi quel giorno, per codice tipo */
  importi: Record<string, string | null | undefined>;
  /** speso del giorno per destinazione (codice tipo) */
  speso: Record<string, Big | undefined>;
}

function diviso(a: Big, b: number): Big | null {
  return b === 0 ? null : a.div(b);
}

/**
 * Report di uno o più giorni. Per un periodo le presenze e gli importi si
 * SOMMANO e il "per presenza" è totale speso / totale presenze: media
 * sempre ponderata, mai media semplice dei valori giornalieri (T7).
 */
export function report(tipi: TipoBudget[], giorni: GiornoReport[]) {
  const righe: RigaReport[] = tipi
    .filter((t) => t.base !== 'forfait')
    .map((t) => {
      let presenze = 0;
      let budget = new Big(0);
      let speso = new Big(0);
      for (const g of giorni) {
        presenze += presenzeTipo(g.presenze, t);
        budget = budget.plus(budgetTipo(g.presenze, t, g.importi[t.codice]));
        speso = speso.plus(g.speso[t.codice] ?? 0);
      }
      const scostamento = speso.minus(budget);
      return {
        codice: t.codice,
        nome: t.nome,
        nelCostoPasto: nelCostoPasto(t),
        presenze,
        budget,
        speso,
        perPresenza: diviso(speso, presenze),
        budgetPerPresenza: diviso(budget, presenze),
        scostamento,
        scostamentoPct: budget.eq(0) ? null : scostamento.div(budget).times(100),
      };
    });

  // Costo pasto = colazione + pranzo + cena (somma dei budget, mai presenze × somma importi)
  const pasto = righe.filter((r) => r.nelCostoPasto);
  const budget = pasto.reduce((s, r) => s.plus(r.budget), new Big(0));
  const speso = pasto.reduce((s, r) => s.plus(r.speso), new Big(0));
  const presenzeTotali = giorni.reduce((s, g) => s + g.presenze.colazione, 0);
  const costoPasto = {
    budget,
    speso,
    scostamento: speso.minus(budget),
    scostamentoPct: budget.eq(0) ? null : speso.minus(budget).div(budget).times(100),
    /** per giornata di presenza (presenze totali) */
    perPresenza: diviso(speso, presenzeTotali),
    budgetPerPresenza: diviso(budget, presenzeTotali),
  };
  return { righe, costoPasto };
}

/** Media ponderata di periodo: totale speso / totale presenze (T7). */
export function mediaPonderata(giorni: { presenze: number; speso: string | Big }[]): Big | null {
  const presenze = giorni.reduce((s, g) => s + g.presenze, 0);
  const speso = giorni.reduce((s, g) => s.plus(g.speso), new Big(0));
  return presenze === 0 ? null : speso.div(presenze);
}

/**
 * Forfait di pre-apertura (T6): speso progressivo, residuo, disponibilità
 * giornaliera per i giorni restanti, proiezione a fine periodo al ritmo attuale.
 */
export function forfait(importo: string | Big, giorniTotali: number, speso: string | Big, giorniTrascorsi: number) {
  const tot = new Big(importo);
  const sp = new Big(speso);
  const restanti = Math.max(giorniTotali - giorniTrascorsi, 0);
  const media = giorniTrascorsi > 0 ? sp.div(giorniTrascorsi) : new Big(0);
  const proiezione = media.times(giorniTotali);
  return {
    mediaGiornaliera: media,
    residuo: tot.minus(sp),
    giorniRestanti: restanti,
    disponibileAlGiorno: restanti > 0 ? tot.minus(sp).div(restanti) : null,
    proiezione,
    scostamentoProiezione: proiezione.minus(tot),
  };
}

/** Stagione con il forfait di pre-apertura e le sue date (Fase 4d). */
export interface StagioneForfait {
  preapertura_inizio: string | null;
  preapertura_fine: string | null;
  forfait_importo: string | null;
}

export interface StatoForfait {
  /** prima dell'inizio, durante la pre-apertura, dopo la fine (all'apertura il forfait si chiude) */
  fase: 'prima' | 'in_corso' | 'chiusa';
  inizio: string;
  fine: string;
  importo: Big;
  giorniTotali: number;
  /** giorni di pre-apertura fino alla data di riferimento compresa */
  giorniTrascorsi: number;
  giorniRestanti: number;
  speso: Big;
  residuo: Big;
  /** residuo diviso i giorni che restano dopo la data di riferimento; null se non ne restano */
  disponibileAlGiorno: Big | null;
  mediaGiornaliera: Big;
  /** speso previsto a fine pre-apertura al ritmo attuale (a pre-apertura chiusa: lo speso) */
  proiezione: Big;
  /** la proiezione (o lo speso, a periodo chiuso) supera il forfait */
  oltre: boolean;
  /** speso sulla destinazione pre-apertura con data fuori dal periodo (fino alla data di riferimento): da controllare */
  fuoriPeriodo: Big;
}

const giorniTra = (dal: string, al: string) =>
  Math.round((Date.parse(`${al}T12:00:00Z`) - Date.parse(`${dal}T12:00:00Z`)) / 86_400_000) + 1;

/**
 * Forfait di pre-apertura a una data (Fase 4d): speso progressivo sulla destinazione «pre_apertura» dall'inizio
 * della pre-apertura alla data (o alla fine del periodo), residuo, disponibile al giorno, proiezione (T6).
 * null se la stagione non ha forfait o date di pre-apertura.
 */
export function statoForfait(
  st: StagioneForfait,
  speso: { data: string; destinazione: string | null; importo: string | Big }[],
  riferimento: string,
): StatoForfait | null {
  if (!st.forfait_importo || !st.preapertura_inizio || !st.preapertura_fine || st.preapertura_fine < st.preapertura_inizio) return null;
  const inizio = st.preapertura_inizio;
  const fine = st.preapertura_fine;
  const fase = riferimento < inizio ? 'prima' : riferimento > fine ? 'chiusa' : 'in_corso';
  const fino = fase === 'chiusa' ? fine : riferimento;
  let nel = new Big(0);
  let fuori = new Big(0);
  for (const s of speso) {
    if (s.destinazione !== 'pre_apertura' || s.data > riferimento) continue;
    if (s.data >= inizio && s.data <= fino) nel = nel.plus(s.importo);
    else fuori = fuori.plus(s.importo);
  }
  const totali = giorniTra(inizio, fine);
  const trascorsi = fase === 'prima' ? 0 : giorniTra(inizio, fino);
  const f = forfait(st.forfait_importo, totali, nel, trascorsi);
  const proiezione = fase === 'chiusa' ? nel : f.proiezione;
  const importo = new Big(st.forfait_importo);
  return {
    fase, inizio, fine, importo,
    giorniTotali: totali,
    giorniTrascorsi: trascorsi,
    giorniRestanti: f.giorniRestanti,
    speso: nel,
    residuo: f.residuo,
    disponibileAlGiorno: fase === 'chiusa' ? null : f.disponibileAlGiorno,
    mediaGiornaliera: f.mediaGiornaliera,
    proiezione,
    oltre: proiezione.gt(importo) || nel.gt(importo),
    fuoriPeriodo: fuori,
  };
}
