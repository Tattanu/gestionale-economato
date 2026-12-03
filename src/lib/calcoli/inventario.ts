import { Big, daDatabase } from '../decimale';

// Inventario del magazzino centrale (Fase 4b, decisioni del 03/12/2026).
// La giacenza teorica è quella all'ora di riferimento dell'inventario. Finché l'inventario è aperto la stima il
// dispositivo: giacenza del server, più i movimenti non ancora inviati fatti prima dell'ora, meno quelli inviati fatti
// dopo. Chiuso, fa fede il server: la rettifica (valorizzazione con effetto «rettifica») dice quanto è uscito
// (ammanco, quantità positiva) o entrato (eccedenza, negativa) e il suo valore sulle perdite.

/** Ambito dell'inventario: tutto il magazzino, alcune categorie o alcuni articoli. */
export type Ambito = { tipo: 'tutto' } | { tipo: 'categorie'; ids: string[] } | { tipo: 'articoli'; ids: string[] };

export function leggiAmbito(testo: string | null | undefined): Ambito {
  try {
    const a = JSON.parse(testo ?? '') as Ambito;
    if (a?.tipo === 'categorie' || a?.tipo === 'articoli') return { tipo: a.tipo, ids: Array.isArray(a.ids) ? a.ids : [] };
  } catch {
    // vuoto o non valido: tutto il magazzino
  }
  return { tipo: 'tutto' };
}

export interface ConteggioDb {
  id: string;
  quantita: string;
  annullata: number;
  /** quantità della rettifica calcolata dal server (positiva = ammanco), solo sulla prima riga dell'articolo */
  vq: string | null;
  /** valore della rettifica sulle perdite (positivo = ammanco) */
  vimp: string | null;
}

export interface RigaInventario {
  /** giacenza del server oggi (null = mai movimentato) */
  giacenza: string | null;
  /** correzione per tornare all'ora di riferimento (movimenti dopo l'ora e non ancora inviati) */
  correzione: string | null;
  ultimo_costo: string | null;
  /** righe del documento per questo articolo, nell'ordine di registrazione */
  conteggi: ConteggioDb[];
}

export interface Calcolo {
  /** quantità contata (somma delle righe valide), null se non ancora contato */
  contata: Big | null;
  teorica: Big;
  /** contata − teorica: negativa = ammanco, positiva = eccedenza */
  differenza: Big | null;
  /** valore della differenza, con lo stesso segno (ammanco negativo) */
  valore: Big | null;
  /** true se il valore è una stima del dispositivo (inventario aperto o rettifica non ancora calcolata) */
  stima: boolean;
}

export function calcolaRiga(r: RigaInventario, chiuso: boolean): Calcolo {
  const valide = r.conteggi.filter((c) => !c.annullata);
  const contata = valide.length ? valide.reduce((t, c) => t.plus(daDatabase(c.quantita) ?? 0), new Big(0)) : null;
  const rettifica = chiuso ? valide.find((c) => c.vq !== null) : undefined;
  if (contata && rettifica) {
    const vq = daDatabase(rettifica.vq) ?? new Big(0);
    return {
      contata,
      teorica: contata.plus(vq),
      differenza: vq.times(-1),
      valore: (daDatabase(rettifica.vimp) ?? new Big(0)).times(-1),
      stima: false,
    };
  }
  const teorica = (daDatabase(r.giacenza) ?? new Big(0)).plus(daDatabase(r.correzione) ?? 0);
  if (!contata) return { contata: null, teorica, differenza: null, valore: null, stima: true };
  const differenza = contata.minus(teorica);
  const costo = daDatabase(r.ultimo_costo);
  return { contata, teorica, differenza, valore: costo ? differenza.times(costo).round(2, Big.roundHalfUp) : null, stima: true };
}

export interface Riepilogo {
  articoli: number;
  contati: number;
  daContare: number;
  /** valore degli ammanchi (positivo) */
  ammanchi: Big;
  /** valore delle eccedenze (positivo) */
  eccedenze: Big;
  /** perdita netta = ammanchi − eccedenze */
  netto: Big;
  stima: boolean;
}

export function riepiloga(calcoli: Calcolo[]): Riepilogo {
  let ammanchi = new Big(0);
  let eccedenze = new Big(0);
  let contati = 0;
  let stima = false;
  for (const c of calcoli) {
    if (!c.contata) continue;
    contati++;
    if (c.stima) stima = true;
    if (c.valore?.lt(0)) ammanchi = ammanchi.plus(c.valore.abs());
    if (c.valore?.gt(0)) eccedenze = eccedenze.plus(c.valore);
  }
  return { articoli: calcoli.length, contati, daContare: calcoli.length - contati, ammanchi, eccedenze, netto: ammanchi.minus(eccedenze), stima };
}

/** Testo dell'ora di riferimento per il campo «data e ora» del browser (ora locale del dispositivo). */
export function perCampoDataOra(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
