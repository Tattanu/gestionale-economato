import { Big, daDatabase } from '../decimale';

// Fase 3c — prezzo di riferimento e anomalia «fuori listino» (decisioni del 13 e 19/10/2026). Funzioni pure.
// - riferimento = prezzo di listino valido alla data della fattura; se il codice non è a listino,
//   l'ultimo prezzo pagato a quel fornitore;
// - con più listini validi per la struttura vale il più specifico (meno strutture), articolo per articolo;
// - a parità di listino vale la versione con «valido dal» più recente (non oltre la data della fattura);
// - si confronta solo a unità uguale; il prezzo della fattura è quello effettivo (totale riga / quantità).

export interface ListinoValido {
  id: string;
  nome: string;
  anno: number;
  /** numero di strutture a cui vale; null = tutte */
  nStrutture: number | null;
}

export interface PrezzoListino {
  listino_id: string;
  codice: string;
  descrizione: string | null;
  unita: string | null;
  prezzo: string;
  valido_dal: string;
}

export interface Riferimento {
  prezzo: Big;
  unita: string | null;
  origine: 'listino' | 'ultimo_prezzo';
  listinoId: string | null;
  /** listino: nome; ultimo prezzo: fattura da cui viene */
  fonte: string;
  dal: string;
}

/** Codice come lo scrive il database: maiuscolo, senza spazi ai lati. */
export const normalizzaCodice = (c: string) => c.trim().toUpperCase();

/** Unità confrontabili: maiuscole, senza punti e spazi («n.» = «N»). */
export const normalizzaUnita = (u: string | null | undefined) => (u ?? '').toUpperCase().replace(/[.\s]/g, '');

/** Più piccolo = più specifico. «Tutte le strutture» viene per ultimo. */
const specificita = (l: ListinoValido) => l.nStrutture ?? Number.MAX_SAFE_INTEGER;

/**
 * Prezzo di listino valido il giorno «data» per il codice, tra i prezzi dei listini validi per la struttura
 * (già filtrati per struttura e attivi). Il listino deve essere dell'anno della data.
 */
export function prezzoDiListino(
  codice: string,
  data: string,
  listini: ListinoValido[],
  prezzi: PrezzoListino[],
): Riferimento | null {
  const c = normalizzaCodice(codice);
  const anno = Number(data.slice(0, 4));
  const perId = new Map(listini.filter((l) => l.anno === anno).map((l) => [l.id, l]));
  let migliore: { p: PrezzoListino; l: ListinoValido } | null = null;
  for (const p of prezzi) {
    const l = perId.get(p.listino_id);
    if (!l || normalizzaCodice(p.codice) !== c || p.valido_dal > data) continue;
    if (
      !migliore ||
      specificita(l) < specificita(migliore.l) ||
      (specificita(l) === specificita(migliore.l) && p.valido_dal > migliore.p.valido_dal)
    ) {
      migliore = { p, l };
    }
  }
  if (!migliore) return null;
  return {
    prezzo: daDatabase(migliore.p.prezzo) ?? new Big(0),
    unita: migliore.p.unita,
    origine: 'listino',
    listinoId: migliore.l.id,
    fonte: migliore.l.nome,
    dal: migliore.p.valido_dal,
  };
}

export interface PrezzoPagato {
  fattura_id: string;
  numero: string;
  data: string;
  creato_il: string;
  codice: string;
  unita_misura: string | null;
  quantita: string | null;
  prezzo_unitario: string;
  prezzo_totale: string;
}

/** Prezzo effettivo di una riga di fattura: totale della riga / quantità (sconti compresi). */
export function prezzoEffettivo(r: Pick<PrezzoPagato, 'quantita' | 'prezzo_unitario' | 'prezzo_totale'>): Big {
  const q = daDatabase(r.quantita);
  if (q && !q.eq(0)) return (daDatabase(r.prezzo_totale) ?? new Big(0)).div(q);
  return daDatabase(r.prezzo_unitario) ?? new Big(0);
}

/** Ultimo prezzo pagato a quel fornitore per il codice, in fatture diverse da questa e non successive. */
export function ultimoPrezzoPagato(codice: string, data: string, fatturaId: string, pagati: PrezzoPagato[]): Riferimento | null {
  const c = normalizzaCodice(codice);
  const prima = pagati
    .filter((p) => p.fattura_id !== fatturaId && normalizzaCodice(p.codice) === c && p.data <= data)
    .sort((a, b) => b.data.localeCompare(a.data) || b.creato_il.localeCompare(a.creato_il))[0];
  if (!prima) return null;
  return {
    prezzo: prezzoEffettivo(prima),
    unita: prima.unita_misura,
    origine: 'ultimo_prezzo',
    listinoId: null,
    fonte: `fattura n. ${prima.numero}`,
    dal: prima.data,
  };
}

export type Confronto =
  | { stato: 'senza_riferimento' }
  | { stato: 'unita_diversa'; riferimento: Riferimento }
  | { stato: 'non_confrontabile'; riferimento: Riferimento } // riferimento a zero (omaggio)
  | { stato: 'confrontato'; riferimento: Riferimento; pagato: Big; scostamento: Big; fuoriSoglia: boolean };

/** Scostamento in % del prezzo pagato dal riferimento, al centesimo di punto; fuori soglia se oltre ±soglia. */
export function confronta(
  riga: Pick<PrezzoPagato, 'quantita' | 'prezzo_unitario' | 'prezzo_totale' | 'unita_misura'>,
  riferimento: Riferimento | null,
  sogliaPercento: string | null,
): Confronto {
  if (!riferimento) return { stato: 'senza_riferimento' };
  if (riferimento.unita && riga.unita_misura && normalizzaUnita(riferimento.unita) !== normalizzaUnita(riga.unita_misura)) {
    return { stato: 'unita_diversa', riferimento };
  }
  if (riferimento.prezzo.eq(0)) return { stato: 'non_confrontabile', riferimento };
  const pagato = prezzoEffettivo(riga);
  const scostamento = pagato.minus(riferimento.prezzo).div(riferimento.prezzo).times(100).round(2, Big.roundHalfUp);
  const soglia = daDatabase(sogliaPercento) ?? new Big(2);
  return { stato: 'confrontato', riferimento, pagato, scostamento, fuoriSoglia: scostamento.abs().gt(soglia) };
}

/** «+7,5%», «−3,25%», «0%» */
export function percentuale(v: Big): string {
  const testo = v.abs().toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  return v.gt(0) ? `+${testo}%` : v.lt(0) ? `−${testo}%` : '0%';
}
