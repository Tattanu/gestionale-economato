import { Big } from '../decimale';

// Fase 3b — carico in magazzino di una fattura (decisioni del 14 e 15/10/2026). Funzioni pure:
// proposta merce / non di magazzino, abbinamento agli articoli, data di carico, importi al centesimo.

export type TipoRiga = 'merce' | 'non_magazzino';

export interface RigaPerCarico {
  id: string;
  numero_linea: number;
  tipo_cessione: string | null;
  codice: string | null;
  descrizione: string;
  quantita: string | null;
  unita_misura: string | null;
  prezzo_totale: string;
  ddt_data: string | null;
}

const CESSIONI_NON_MERCE = new Set(['SC', 'PR', 'AB', 'AC']); // sconto, premio, abbuono, spesa accessoria

/** Proposta: non di magazzino le righe senza codice prodotto, di sconto/premio/abbuono/spesa accessoria o negative. */
export function propostaTipoRiga(r: Pick<RigaPerCarico, 'codice' | 'tipo_cessione' | 'prezzo_totale'>): TipoRiga {
  if (!r.codice?.trim()) return 'non_magazzino';
  if (r.tipo_cessione && CESSIONI_NON_MERCE.has(r.tipo_cessione)) return 'non_magazzino';
  if (new Big(r.prezzo_totale).lt(0)) return 'non_magazzino';
  return 'merce';
}

const normalizza = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/** Chiave dell'abbinamento: il codice del fornitore, oppure la descrizione per le righe senza codice. */
export function chiaveRiga(r: Pick<RigaPerCarico, 'codice' | 'descrizione'>): string {
  return r.codice?.trim() ? `C:${r.codice.trim().toUpperCase()}` : `D:${normalizza(r.descrizione)}`;
}

/** Codice dell'articolo nuovo: codice prodotto del fornitore + «-» + sigla (es. 633028-MAR). */
export function codiceArticoloNuovo(codiceProdotto: string, sigla: string): string {
  return `${codiceProdotto.trim().toUpperCase()}-${sigla.trim().toUpperCase()}`;
}

export interface ArticoloBase {
  id: string;
  codice: string;
  descrizione: string;
  um_acquisto: string;
  um_uscita: string;
  fattore_conversione: string;
}

export interface Corrispondenza {
  articolo_id: string;
  unita_fornitore: string | null;
  fattore: string;
}

/** Quante unità di uscita vale 1 unità scritta in fattura, se l'unità è una di quelle dell'articolo. */
export function fattoreDaUnita(a: ArticoloBase, unitaFattura: string | null): string | null {
  const u = unitaFattura?.trim().toUpperCase();
  if (!u) return null;
  if (u === a.um_uscita.toUpperCase()) return '1';
  if (u === a.um_acquisto.toUpperCase()) return a.fattore_conversione;
  return null;
}

export type Abbinamento =
  | { stato: 'abbinata'; articoloId: string; fattore: string; origine: 'ricordato' | 'codice' }
  | { stato: 'da_approvare'; motivo: string };

/**
 * Abbinamento automatico di una riga di merce: prima l'abbinamento ricordato per quel fornitore,
 * poi l'articolo con codice «codice-sigla» già in anagrafica. Altrimenti va approvata dall'operatore.
 */
export function abbina(
  r: Pick<RigaPerCarico, 'codice' | 'descrizione' | 'unita_misura'>,
  sigla: string,
  ricordati: Map<string, Corrispondenza>,
  articoliPerCodice: Map<string, ArticoloBase>,
): Abbinamento {
  const c = ricordati.get(chiaveRiga(r));
  if (c) {
    const prima = c.unita_fornitore?.toUpperCase() ?? null;
    const ora = r.unita_misura?.toUpperCase() ?? null;
    if (prima && ora && prima !== ora) {
      return { stato: 'da_approvare', motivo: `unità diversa dall'ultima volta (era ${prima}, ora ${ora}): conferma la conversione` };
    }
    return { stato: 'abbinata', articoloId: c.articolo_id, fattore: c.fattore, origine: 'ricordato' };
  }
  if (r.codice?.trim()) {
    const a = articoliPerCodice.get(codiceArticoloNuovo(r.codice, sigla));
    if (a) {
      const f = fattoreDaUnita(a, r.unita_misura);
      if (f) return { stato: 'abbinata', articoloId: a.id, fattore: f, origine: 'codice' };
      return { stato: 'da_approvare', motivo: `l'articolo ${a.codice} esiste ma l'unità ${r.unita_misura ?? '(mancante)'} non è la sua: indica la conversione` };
    }
    return { stato: 'da_approvare', motivo: 'articolo nuovo' };
  }
  return { stato: 'da_approvare', motivo: 'riga senza codice del fornitore: scrivi il codice o abbinala a un articolo' };
}

/** Data di carico proposta: quella del DDT della riga, altrimenti quella della fattura. */
export function dataCarico(r: Pick<RigaPerCarico, 'ddt_data'>, dataFattura: string): string {
  return r.ddt_data || dataFattura;
}

/**
 * Importi al centesimo che sommano esattamente al totale arrotondato: ogni riga si arrotonda per
 * difetto e i centesimi mancanti vanno alle righe con la parte decimale più grande (metodo dei resti).
 */
export function ripartisciAlCentesimo(esatti: Big[]): Big[] {
  if (esatti.length === 0) return [];
  const totale = esatti.reduce((s, x) => s.plus(x), new Big(0)).round(2, Big.roundHalfUp);
  const giu = esatti.map((x) => x.round(2, Big.roundDown));
  let mancano = totale.minus(giu.reduce((s, x) => s.plus(x), new Big(0))).times(100).toNumber(); // centesimi interi
  const ordine = esatti
    .map((x, i) => ({ i, resto: x.minus(giu[i]) }))
    .sort((a, b) => (b.resto.cmp(a.resto) || a.i - b.i));
  const out = [...giu];
  const passo = mancano >= 0 ? new Big('0.01') : new Big('-0.01');
  for (let k = 0; mancano !== 0 && k < ordine.length * 2; k++) {
    const j = ordine[k % ordine.length].i;
    out[j] = out[j].plus(passo);
    mancano += mancano > 0 ? -1 : 1;
  }
  return out;
}

export interface RigaDecisa extends RigaPerCarico {
  tipo: TipoRiga;
  /** solo merce: articolo, sua unità di uscita, fattore (1 unità di fattura = fattore unità di uscita), data di carico */
  articoloId: string | null;
  umUscita: string | null;
  fattore: string | null;
  data: string;
}

export interface PianoCarico {
  documenti: { data: string; righe: { rigaFatturaId: string; articoloId: string; quantita: string; unita: string; importo: string }[] }[];
  merce: Big;
  nonMagazzino: Big;
  /** imponibile della fattura − (merce + non di magazzino): zero se il carico torna al centesimo */
  differenza: Big;
  errori: string[];
  /** Fase 3d: per ogni riga di merce, quantità in unità di uscita e importo al centesimo (anche quelle coperte dai DDT) */
  merceRiga: Map<string, { quantita: Big; importo: Big }>;
}

/**
 * Dal tipo e dall'abbinamento di ogni riga ai documenti di carico (uno per data).
 * Fase 3d: le righe in «coperteDaDdt» non creano carichi nuovi (la merce è già entrata con il DDT):
 * contano nella quadratura e il loro importo va sulle righe dei DDT.
 */
export function pianoCarico(righe: RigaDecisa[], imponibile: string, coperteDaDdt: Set<string> = new Set()): PianoCarico {
  const errori: string[] = [];
  const merceRighe = righe.filter((r) => r.tipo === 'merce');
  const importi = ripartisciAlCentesimo(merceRighe.map((r) => new Big(r.prezzo_totale)));
  const merce = importi.reduce((s, x) => s.plus(x), new Big(0));
  const tuttoEsatto = righe.reduce((s, r) => s.plus(r.prezzo_totale), new Big(0)).round(2, Big.roundHalfUp);
  const nonMagazzino = tuttoEsatto.minus(merce);

  const perData = new Map<string, PianoCarico['documenti'][number]['righe']>();
  const merceRiga: PianoCarico['merceRiga'] = new Map();
  merceRighe.forEach((r, i) => {
    const n = `Riga ${r.numero_linea} (${r.descrizione})`;
    if (!r.articoloId || !r.umUscita || !r.fattore) return void errori.push(`${n}: da abbinare a un articolo.`);
    if (importi[i].lt(0)) return void errori.push(`${n}: importo negativo, non può essere merce.`);
    const q = new Big(r.quantita ?? 1).times(r.fattore).round(3, Big.roundHalfUp);
    if (q.lte(0)) return void errori.push(`${n}: quantità zero, non può entrare in magazzino.`);
    merceRiga.set(r.id, { quantita: q, importo: importi[i] });
    if (coperteDaDdt.has(r.id)) return;
    perData.set(r.data, [
      ...(perData.get(r.data) ?? []),
      { rigaFatturaId: r.id, articoloId: r.articoloId, quantita: q.toFixed(), unita: r.umUscita, importo: importi[i].toFixed(2) },
    ]);
  });
  return {
    documenti: [...perData.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([data, rr]) => ({ data, righe: rr })),
    merce,
    nonMagazzino,
    differenza: new Big(imponibile).minus(merce).minus(nonMagazzino),
    errori,
    merceRiga,
  };
}
