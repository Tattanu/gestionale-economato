import { allergeniPiatto, leggiNomi, type DatiPiatti } from './ricette';

// Fase 5c-1 — libro allergeni (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-ter).
// Griglia piatti × 14 allergeni, raggruppata per categoria. Le ricette «solo semilavorato» non entrano. Un piatto
// «da verificare» entra lo stesso, segnalato. «Ultimo cambio» di un piatto: la modifica più recente della ricetta, delle
// sue righe, dei suoi semilavorati e degli avvisi di cambio degli allergeni (non annullati); il libro è «aggiornato
// al» più recente di questi.

export interface RicettaLibro {
  id: string;
  nome: string;
  nomi: string | null;
  categoria: string | null;
  ordine_categoria: number | null;
  solo_semilavorato: number | null;
  modificato_il: string | null;
  /** codice fisso del piatto (dal server) */
  codice?: string | null;
}

export interface PiattoLibro {
  id: string;
  /** codice fisso del piatto, per i cartellini elettronici */
  codice: string;
  nome: string;
  /** nomi nelle altre lingue: {"en": "..."} */
  nomi: Record<string, string>;
  categoria: string;
  allergeni: string[];
  daVerificare: boolean;
  motivi: string[];
  ultimoCambio: string | null;
  /** libro di tutto il giorno: il servizio (lo stesso piatto può comparire in più servizi) */
  servizio?: string;
}

export interface GruppoLibro {
  categoria: string;
  /** libro di tutto il giorno: il servizio della sezione (colazione, pranzo, cena…) */
  sezione?: string;
  piatti: PiattoLibro[];
}

export interface Libro {
  gruppi: GruppoLibro[];
  piatti: PiattoLibro[];
  daVerificare: number;
  aggiornatoAl: string | null;
  /** diviso per servizio (libro di tutto il giorno) */
  perServizio?: boolean;
}

export const SENZA_CATEGORIA = 'Senza categoria';

/** Millisecondi di un'ora scritta dal database o dal server (con o senza «T» e fuso; senza fuso = UTC). */
export function istante(s: string | null | undefined): number | null {
  if (!s) return null;
  let t = s.trim().replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) t += 'T00:00:00Z';
  else if (!/(Z|[+-]\d{2}:?\d{2})$/.test(t)) t += 'Z';
  const n = Date.parse(t);
  return Number.isNaN(n) ? null : n;
}

/** La più recente tra le ore indicate (com'era scritta), null se nessuna. */
export function piuRecente(ore: (string | null | undefined)[]): string | null {
  let meglio: string | null = null;
  let n = -Infinity;
  for (const o of ore) {
    const v = istante(o);
    if (v !== null && v > n) {
      n = v;
      meglio = o!;
    }
  }
  return meglio;
}

/** Come lo calcola il server per una ricetta nuova: vale finché il codice vero non arriva dalla sincronizzazione. */
export function codiceProvvisorio(id: string): string {
  return `P${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

const confronta = (a: string, b: string) => a.localeCompare(b, 'it', { sensitivity: 'base' });

/**
 * @param ricette ricette attive del ricettario (anche i semilavorati: servono per le date)
 * @param cambi per ricetta, le ore delle modifiche delle righe e degli avvisi di cambio
 */
export function libroAllergeni(
  ricette: RicettaLibro[],
  dati: DatiPiatti,
  cambi: Map<string, (string | null)[]>,
  /** libro del giorno: solo questi piatti (anche se segnati «solo semilavorato»: li ha scelti qualcuno) */
  soloQuesti?: Set<string>,
): Libro {
  const perId = new Map(ricette.map((r) => [r.id, r]));
  const date = new Map<string, string | null>();
  const dataDi = (id: string, inCorso: Set<string>): string | null => {
    if (date.has(id)) return date.get(id)!;
    if (inCorso.has(id)) return null;
    inCorso.add(id);
    const sotto = (dati.righe.get(id) ?? []).map((r) => (r.semilavorato_id ? dataDi(r.semilavorato_id, inCorso) : null));
    inCorso.delete(id);
    const d = piuRecente([perId.get(id)?.modificato_il, ...(cambi.get(id) ?? []), ...sotto]);
    date.set(id, d);
    return d;
  };

  const piatti: (PiattoLibro & { ordine: number })[] = ricette
    .filter((r) => (soloQuesti ? soloQuesti.has(r.id) : !r.solo_semilavorato))
    .map((r) => {
      const a = allergeniPiatto(r.id, dati);
      return {
        id: r.id,
        codice: r.codice || codiceProvvisorio(r.id),
        nome: r.nome,
        nomi: leggiNomi(r.nomi),
        categoria: r.categoria?.trim() || SENZA_CATEGORIA,
        ordine: r.categoria?.trim() ? (r.ordine_categoria ?? 100) : Number.MAX_SAFE_INTEGER,
        allergeni: a.allergeni,
        daVerificare: a.daVerificare,
        motivi: a.motivi,
        ultimoCambio: dataDi(r.id, new Set()),
      };
    })
    .sort((x, y) => x.ordine - y.ordine || confronta(x.categoria, y.categoria) || confronta(x.nome, y.nome));

  const gruppi: GruppoLibro[] = [];
  for (const { ordine: _o, ...p } of piatti) {
    const ultimo = gruppi[gruppi.length - 1];
    if (ultimo && ultimo.categoria === p.categoria) ultimo.piatti.push(p);
    else gruppi.push({ categoria: p.categoria, piatti: [p] });
  }
  const tutti = gruppi.flatMap((g) => g.piatti);
  return {
    gruppi,
    piatti: tutti,
    daVerificare: tutti.filter((p) => p.daVerificare).length,
    aggiornatoAl: piuRecente(tutti.map((p) => p.ultimoCambio)),
  };
}

/**
 * Libro di tutto il giorno (decisione del 04/12/2026): diviso per servizio, nell'ordine dei servizi, e dentro ogni
 * servizio per categoria. Un piatto servito a pranzo e a cena compare in tutte e due le sezioni; i «da verificare» si
 * contano una volta sola. I servizi senza piatti non compaiono.
 */
export function unisciPerServizio(sezioni: { servizio: string; libro: Libro }[]): Libro {
  const piene = sezioni.filter((s) => s.libro.piatti.length);
  const gruppi = piene.flatMap((s) => s.libro.gruppi.map((g) => ({
    ...g, sezione: s.servizio, piatti: g.piatti.map((p) => ({ ...p, servizio: s.servizio })),
  })));
  const piatti = gruppi.flatMap((g) => g.piatti);
  return {
    gruppi,
    piatti,
    daVerificare: new Set(piatti.filter((p) => p.daVerificare).map((p) => p.id)).size,
    aggiornatoAl: piuRecente(piatti.map((p) => p.ultimoCambio)),
    perServizio: true,
  };
}
