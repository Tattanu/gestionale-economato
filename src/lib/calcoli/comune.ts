import { daDatabase } from '../decimale';
import { leggiAllergeni } from './allergeni';

// Fase 5b-2 — ricettario comune e import (decisioni del 03/12/2026).
// «Stessa ricetta» = stesso nome e stesso contenuto. Il contenuto è: ingredienti e semilavorati (con il loro
// contenuto), quantità e unità, procedimento, allergeni aggiunti a mano. Traduzioni, categoria, porzioni, ordine delle
// righe e motivo degli allergeni aggiunti non cambiano la ricetta.
// Nel comune una ricetta importata e non cambiata compare una volta sola, con le strutture e gli anni in cui è usata;
// una versione cambiata compare come «Nome · Struttura anno» (solo nel comune: nel ricettario resta «Nome»).

export interface RicettaContenuto {
  id: string;
  nome: string;
  ricettario_id: string;
  struttura_id: string;
  struttura: string;
  anno: number;
  categoria: string | null;
  procedimento: string | null;
  allergeni_aggiunti: string | null;
  origine_id: string | null;
  creato_il: string;
}

export interface RigaContenuto {
  ricetta_id: string;
  ingrediente_id: string | null;
  semilavorato_id: string | null;
  quantita: string | null;
  unita: string | null;
}

export function normaNome(nome: string): string {
  return nome.trim().toLowerCase().replace(/\s+/g, ' ');
}

function perRicetta<T extends { ricetta_id: string }>(righe: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of righe) {
    const l = m.get(r.ricetta_id) ?? [];
    l.push(r);
    m.set(r.ricetta_id, l);
  }
  return m;
}

/** Firma del contenuto di ogni ricetta: due ricette con la stessa firma (e lo stesso nome) sono la stessa ricetta. */
export function creaFirme(ricette: RicettaContenuto[], righe: RigaContenuto[]): Map<string, string> {
  const daId = new Map(ricette.map((r) => [r.id, r]));
  const righeDi = perRicetta(righe);
  const memo = new Map<string, string>();
  const firma = (id: string, inCorso: Set<string>): string => {
    const nota = memo.get(id);
    if (nota !== undefined) return nota;
    if (inCorso.has(id)) return 'giro';
    const r = daId.get(id);
    if (!r) return `assente:${id}`;
    inCorso.add(id);
    const parti = (righeDi.get(id) ?? []).map((x) => {
      const q = daDatabase(x.quantita)?.toString() ?? '';
      const u = (x.unita ?? '').trim().toLowerCase();
      const cosa = x.ingrediente_id
        ? `I:${x.ingrediente_id}`
        : `S:${normaNome(daId.get(x.semilavorato_id ?? '')?.nome ?? '')}:${firma(x.semilavorato_id ?? '', inCorso)}`;
      return `${cosa}|${q}|${u}`;
    }).sort();
    inCorso.delete(id);
    const f = JSON.stringify([parti, (r.procedimento ?? '').trim().replace(/\s+/g, ' '), leggiAllergeni(r.allergeni_aggiunti)]);
    memo.set(id, f);
    return f;
  };
  for (const r of ricette) firma(r.id, new Set());
  return memo;
}

export interface VoceComune {
  chiave: string;
  /** nome come compare nel comune («Ragù» oppure «Ragù · Struttura B 2027») */
  nome: string;
  /** nome della ricetta (quello che avrà nel ricettario in cui si importa) */
  nomeRicetta: string;
  /** la ricetta più vecchia del gruppo: si apre e si importa questa */
  rappresentante: RicettaContenuto;
  membri: RicettaContenuto[];
  /** «Struttura anno» in cui la ricetta è usata, senza doppioni */
  usataIn: string[];
  /** versione cambiata di una ricetta con lo stesso nome */
  cambiata: boolean;
}

const etichetta = (r: RicettaContenuto) => `${r.struttura} ${r.anno}`;

/** Una voce per ogni ricetta diversa (nome + contenuto). */
export function raggruppaComune(ricette: RicettaContenuto[], firme: Map<string, string>): VoceComune[] {
  const gruppi = new Map<string, RicettaContenuto[]>();
  for (const r of ricette) {
    const k = `${normaNome(r.nome)}\u0000${firme.get(r.id) ?? r.id}`;
    const l = gruppi.get(k) ?? [];
    l.push(r);
    gruppi.set(k, l);
  }
  const perNome = new Map<string, RicettaContenuto[][]>();
  for (const membri of gruppi.values()) {
    membri.sort((a, b) => a.creato_il.localeCompare(b.creato_il) || a.id.localeCompare(b.id));
    const n = normaNome(membri[0].nome);
    perNome.set(n, [...(perNome.get(n) ?? []), membri]);
  }
  const voci: VoceComune[] = [];
  for (const versioni of perNome.values()) {
    versioni.sort((a, b) => a[0].creato_il.localeCompare(b[0].creato_il) || a[0].id.localeCompare(b[0].id));
    versioni.forEach((membri, i) => {
      const primo = membri[0];
      voci.push({
        chiave: primo.id,
        nome: i === 0 ? primo.nome : `${primo.nome} · ${etichetta(primo)}`,
        nomeRicetta: primo.nome,
        rappresentante: primo,
        membri,
        usataIn: [...new Set(membri.map(etichetta))].sort(),
        cambiata: i > 0,
      });
    });
  }
  return voci.sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
}

export interface PianoImport {
  /** ricette da copiare, nell'ordine giusto (prima i semilavorati) */
  daCopiare: string[];
  /** semilavorati non scelti che arrivano insieme alle ricette scelte: id → nome della ricetta che lo usa */
  aggiunti: Map<string, string>;
  /** semilavorati già presenti nel ricettario (stesso nome): id di partenza → id nel ricettario */
  giaPresenti: Map<string, string>;
  /** scelte saltate perché nel ricettario (o tra le scelte) c'è già una ricetta con lo stesso nome */
  saltate: string[];
}

/**
 * Cosa copiare per importare le ricette scelte in un ricettario. I semilavorati arrivano da soli; se nel ricettario
 * c'è già una ricetta con lo stesso nome si usa quella (niente doppioni).
 */
export function pianoImport(
  scelte: string[],
  ricette: Map<string, { id: string; nome: string }>,
  righe: RigaContenuto[],
  nomiNelRicettario: Map<string, string>,
): PianoImport {
  const righeDi = perRicetta(righe);
  const piano: PianoImport = { daCopiare: [], aggiunti: new Map(), giaPresenti: new Map(), saltate: [] };
  const nomiPrevisti = new Map<string, string>();
  const scelto = new Set(scelte);
  const visita = (id: string, per: string | null) => {
    if (piano.daCopiare.includes(id) || piano.giaPresenti.has(id)) return;
    const r = ricette.get(id);
    if (!r) return;
    const n = normaNome(r.nome);
    const esistente = nomiNelRicettario.get(n);
    if (esistente) {
      if (per) piano.giaPresenti.set(id, esistente);
      else piano.saltate.push(id);
      return;
    }
    const previsto = nomiPrevisti.get(n);
    if (previsto && previsto !== id) {
      if (per) piano.giaPresenti.set(id, previsto);
      else piano.saltate.push(id);
      return;
    }
    nomiPrevisti.set(n, id);
    for (const x of righeDi.get(id) ?? []) if (x.semilavorato_id) visita(x.semilavorato_id, r.nome);
    piano.daCopiare.push(id);
    if (per && !scelto.has(id)) piano.aggiunti.set(id, per);
  };
  for (const id of scelte) visita(id, null);
  return piano;
}
