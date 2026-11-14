import { Big } from '../decimale';

// Regole dei fornitori e dei doppioni (decisioni del 14/10/2026, CLAUDE.md).

// Forme societarie e parole da saltare per la sigla (dopo aver tolto i punti).
const FORME = new Set([
  'SRL', 'SRLS', 'SPA', 'SNC', 'SAS', 'SAPA', 'SCARL', 'SCRL', 'SCPA', 'SCA', 'SS', 'SOC', 'SOCIETA', 'COOP',
  'COOPERATIVA', 'FLLI', 'FRATELLI', 'DITTA', 'UNIPERSONALE', 'SU', 'LTD', 'GMBH', 'SA', 'SL', 'SARL', 'INC', 'BV', 'AG',
]);

function parole(ragioneSociale: string): string[] {
  const t = ragioneSociale
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/&/g, ' & ')
    .split(/[\s,;/()-]+/)
    .map((p) => p.replace(/[^A-Z0-9&]/g, ''))
    .filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < t.length; i++) {
    if (FORME.has(t[i]) || t[i] === '&') continue;
    // «& C.» / «E C.»: la C è parte della forma
    if (t[i] === 'C' && (t[i - 1] === '&' || t[i - 1] === 'E')) continue;
    if (t[i] === 'E' && t[i + 1] === 'C' && i + 2 >= t.length) continue;
    out.push(t[i]);
  }
  return out;
}

/** Candidate sigle, dalla più naturale: prime 3 lettere, poi iniziale + consonanti, poi lettere successive, poi numeri. */
export function candidateSigla(ragioneSociale: string): string[] {
  const lettere = parole(ragioneSociale).join('').replace(/[^A-Z]/g, '');
  const base = (lettere + 'XXX').slice(0, 3);
  const out = [base];
  const iniziale = base[0];
  const consonanti = lettere.slice(1).replace(/[AEIOU]/g, '');
  for (let i = 0; i + 1 < consonanti.length; i++) out.push(iniziale + consonanti[i] + consonanti[i + 1]);
  for (let i = 2; i < lettere.length; i++) out.push(base.slice(0, 2) + lettere[i]);
  for (let n = 2; n <= 9; n++) out.push(base.slice(0, 2) + n);
  return [...new Set(out)];
}

/** Sigla proposta: la prima candidata non ancora usata da un altro fornitore. */
export function proponiSigla(ragioneSociale: string, usate: Iterable<string>): { proposta: string; base: string; giaUsata: boolean } {
  const occupate = new Set([...usate].map((s) => s.toUpperCase()));
  const candidate = candidateSigla(ragioneSociale);
  const proposta = candidate.find((c) => !occupate.has(c)) ?? candidate[0];
  return { proposta, base: candidate[0], giaUsata: occupate.has(candidate[0]) };
}

/** Controllo di una sigla scritta dall'operatore: null se va bene, altrimenti il motivo. */
export function controllaSigla(sigla: string, usate: Iterable<string>): string | null {
  const s = sigla.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(s)) return 'La sigla va da 2 a 6 caratteri, solo lettere e numeri.';
  if (new Set([...usate].map((x) => x.toUpperCase())).has(s)) return `La sigla ${s} è già di un altro fornitore.`;
  return null;
}

// UUID v5 (RFC 4122): lo stesso nome dà sempre lo stesso id, così lo stesso dato creato
// da due dispositivi senza rete (un fornitore, un abbinamento) non si duplica.
const SPAZIO_FORNITORI = '6f3c2a1e-9d4b-5e7a-8c21-4b7f0e9a1d35';

export function idFornitore(idFiscale: string): Promise<string> {
  return uuidV5(`fornitore:${idFiscale.toUpperCase()}`);
}

/** Id di una corrispondenza codice del fornitore → articolo. */
export function idCodiceFornitore(fornitoreId: string, chiave: string): Promise<string> {
  return uuidV5(`codice:${fornitoreId}:${chiave}`);
}

export async function uuidV5(testo: string): Promise<string> {
  const ns = SPAZIO_FORNITORI.replace(/-/g, '').match(/../g)!.map((h) => parseInt(h, 16));
  const nome = new TextEncoder().encode(testo);
  const dati = new Uint8Array(ns.length + nome.length);
  dati.set(ns, 0);
  dati.set(nome, ns.length);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-1', dati));
  h[6] = (h[6] & 0x0f) | 0x50; // versione 5
  h[8] = (h[8] & 0x3f) | 0x80; // variante RFC 4122
  const x = [...h.subarray(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

// --- doppioni ---

export interface DatiDoppione {
  impronta: string;
  fornitore_id: string;
  numero: string;
  data: string;
  totale: string;
}

export interface FatturaEsistente extends DatiDoppione {
  stato: string;
  struttura?: string | null;
}

/**
 * Una fattura è doppia (e si blocca) se esiste già, non annullata, lo stesso file
 * oppure una fattura dello stesso fornitore con stesso numero, data e totale.
 */
export function motivoDoppione(f: DatiDoppione, esistenti: FatturaEsistente[]): string | null {
  for (const e of esistenti) {
    if (e.stato === 'annullata') continue;
    if (e.impronta === f.impronta) return 'file già importato';
    if (e.fornitore_id === f.fornitore_id && e.numero.trim() === f.numero.trim() && e.data.slice(0, 10) === f.data
        && new Big(e.totale).eq(f.totale)) {
      return 'stessa fattura già importata (stesso fornitore, numero, data e totale)';
    }
  }
  return null;
}
