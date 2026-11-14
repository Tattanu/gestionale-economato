// Fase 3f — dati di trasporto del DDT di reso (decisione del 27/10/2026): completi ma mai obbligatori.

export interface Trasporto {
  indirizzo_destinatario: string;
  causale_trasporto: string;
  trasportatore: string;
  /** giorno e ora del ritiro, come nel campo «datetime-local» (ora italiana) */
  ritiro_il: string;
  colli: string;
  peso: string;
  aspetto_beni: string;
  porto: string;
}

export const TRASPORTO_VUOTO: Trasporto = {
  indirizzo_destinatario: '', causale_trasporto: 'Reso merce', trasportatore: '', ritiro_il: '', colli: '', peso: '', aspetto_beni: '', porto: '',
};

/** Dal database (ora con fuso) al campo del modulo (ora locale senza fuso). */
export function ritiroPerCampo(v: string | null): string {
  if (!v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  const due = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}T${due(d.getHours())}:${due(d.getMinutes())}`;
}

/** Colonne del documento da salvare (vuoto = non indicato). */
export function trasportoPerDatabase(t: Trasporto): Record<string, string | number | null> {
  const testo = (s: string) => s.trim() || null;
  const colli = Number.parseInt(t.colli, 10);
  return {
    indirizzo_destinatario: testo(t.indirizzo_destinatario),
    causale_trasporto: testo(t.causale_trasporto),
    trasportatore: testo(t.trasportatore),
    ritiro_il: t.ritiro_il ? new Date(t.ritiro_il).toISOString() : null,
    colli: Number.isFinite(colli) && colli >= 0 ? colli : null,
    peso: testo(t.peso),
    aspetto_beni: testo(t.aspetto_beni),
    porto: testo(t.porto),
  };
}
