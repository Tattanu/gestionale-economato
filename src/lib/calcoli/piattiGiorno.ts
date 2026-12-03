import { normaNome } from './comune';

// Fase 5c-2 — piatti del giorno per servizio (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-ter).
// Si spuntano i piatti del ricettario; togliere la spunta disattiva la riga (mai cancellare). «Copia da…» aggiunge i
// piatti di un altro giorno o servizio a quelli già scelti.

export interface RigaPiattoGiorno {
  id: string;
  ricetta_id: string;
  attivo: number | boolean | null;
}

export interface CambiScelta {
  /** righe da riattivare (il piatto era stato tolto) */
  daRiattivare: string[];
  /** ricette da aggiungere con una riga nuova */
  daInserire: string[];
  /** righe da disattivare (spunta tolta) */
  daDisattivare: string[];
}

/** Cosa scrivere per passare dalle righe salvate alle ricette spuntate ora. */
export function cambiScelta(righe: RigaPiattoGiorno[], scelte: Iterable<string>): CambiScelta {
  const voglio = new Set(scelte);
  const attive = righe.filter((r) => !!r.attivo);
  const giaAttive = new Set(attive.map((r) => r.ricetta_id));
  const daRiattivare: string[] = [];
  const daInserire: string[] = [];
  for (const id of voglio) {
    if (giaAttive.has(id)) continue;
    const spenta = righe.find((r) => r.ricetta_id === id && !r.attivo);
    if (spenta) daRiattivare.push(spenta.id);
    else daInserire.push(id);
  }
  return { daRiattivare, daInserire, daDisattivare: attive.filter((r) => !voglio.has(r.ricetta_id)).map((r) => r.id) };
}

/** Ricette spuntate (una volta sola anche se due dispositivi hanno scritto la stessa riga). */
export function ricetteScelte(righe: RigaPiattoGiorno[]): Set<string> {
  return new Set(righe.filter((r) => !!r.attivo).map((r) => r.ricetta_id));
}

export interface PianoCopia {
  /** ricette del ricettario di destinazione da aggiungere */
  aggiungi: string[];
  /** già scelte per questo giorno e servizio */
  giaPresenti: number;
  /** piatti dell'origine che nel ricettario di destinazione non ci sono (né per id né per nome) */
  mancanti: string[];
}

/**
 * Piatti da copiare da un altro giorno o servizio. Se l'origine è di un altro ricettario (es. un altro anno), il piatto
 * si cerca per nome nel ricettario di destinazione.
 */
export function pianoCopia(
  origine: { ricetta_id: string; nome: string }[],
  destinazione: { id: string; nome: string }[],
  giaScelte: Set<string>,
): PianoCopia {
  const perId = new Set(destinazione.map((r) => r.id));
  const perNome = new Map(destinazione.map((r) => [normaNome(r.nome), r.id]));
  const aggiungi: string[] = [];
  const mancanti: string[] = [];
  let giaPresenti = 0;
  for (const o of origine) {
    const id = perId.has(o.ricetta_id) ? o.ricetta_id : perNome.get(normaNome(o.nome));
    if (!id) {
      if (!mancanti.includes(o.nome)) mancanti.push(o.nome);
    } else if (giaScelte.has(id)) giaPresenti++;
    else if (!aggiungi.includes(id)) aggiungi.push(id);
  }
  return { aggiungi, giaPresenti, mancanti };
}

const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

/** «sabato» per «2027-06-05». */
export function giornoSettimana(data: string): string {
  return GIORNI[new Date(`${data}T12:00:00Z`).getUTCDay()];
}
