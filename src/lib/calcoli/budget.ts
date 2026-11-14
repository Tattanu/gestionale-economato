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
